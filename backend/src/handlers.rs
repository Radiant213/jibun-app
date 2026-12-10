use std::collections::HashSet;
use std::path::{Path as FsPath, PathBuf};

use argon2::password_hash::rand_core::{OsRng, RngCore};
use axum::{
    extract::{Multipart, Path, Query, State},
    http::{header, StatusCode},
    response::IntoResponse,
    Json,
};
use chrono::{Duration, FixedOffset, NaiveDate, NaiveTime, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use uuid::Uuid;

use crate::{
    auth::{self, AuthUser},
    db::AppState,
    email, gamification,
    models::{
        AuthResponse, CalendarEvent, CalendarEventsResponse, CalendarRangeQuery,
        CalendarTodayResponse, ChangePasswordPayload, CheckinPayload, CheckinResponse,
        CreateHabitPayload, ForgotPasswordPayload, GoogleAuthPayload, GoogleMobileCallbackQuery,
        Habit, HabitLog, LoginPayload, PushTokenPayload, RegisterPayload, ResetPasswordPayload,
        ScheduleItem, UnifiedCalendarEvent, UpdateProfilePayload, User, UserRow,
    },
};

pub type ApiError = (StatusCode, Json<Value>);

pub fn internal_error(err: impl std::fmt::Display) -> ApiError {
    (
        StatusCode::INTERNAL_SERVER_ERROR,
        Json(json!({ "error": err.to_string() })),
    )
}

#[derive(Debug, Deserialize)]
struct GoogleTokenResponse {
    access_token: String,
    refresh_token: Option<String>,
}

#[derive(Debug, Deserialize)]
struct GoogleUserInfo {
    sub: String,
    email: String,
    name: Option<String>,
    picture: Option<String>,
}

#[derive(Debug, Deserialize)]
struct GoogleCalendarList {
    #[serde(default)]
    items: Vec<GoogleCalendarItem>,
}

#[derive(Debug, Deserialize)]
struct GoogleCalendarItem {
    id: Option<String>,
    summary: Option<String>,
    location: Option<String>,
    #[serde(rename = "htmlLink")]
    html_link: Option<String>,
    start: Option<GoogleEventTime>,
    end: Option<GoogleEventTime>,
}

#[derive(Debug, Deserialize)]
struct GoogleEventTime {
    #[serde(rename = "dateTime")]
    date_time: Option<String>,
    date: Option<String>,
}

fn generate_default_username(email: &str) -> String {
    let prefix: String = email
        .split('@')
        .next()
        .unwrap_or("user")
        .to_lowercase()
        .chars()
        .filter(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || *c == '_')
        .take(19)
        .collect();
    let base = if prefix.is_empty() { "user" } else { &prefix };
    let suffix = format!("{:04x}", OsRng.next_u32() & 0xffff);
    format!("{}_{}", base, suffix)
}

fn is_valid_username(username: &str) -> bool {
    let len = username.len();
    (3..=24).contains(&len)
        && username
            .chars()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '_')
}

async fn exchange_google_code(
    state: &AppState,
    code: &str,
) -> Result<(GoogleTokenResponse, GoogleUserInfo), ApiError> {
    exchange_google_code_with_redirect(state, code, "postmessage").await
}

async fn exchange_google_code_with_redirect(
    state: &AppState,
    code: &str,
    redirect_uri: &str,
) -> Result<(GoogleTokenResponse, GoogleUserInfo), ApiError> {
    if state.google_client_id.is_empty() || state.google_client_secret.is_empty() {
        return Err((
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": "Google OAuth belum dikonfigurasi di backend .env" })),
        ));
    }

    let code = code.trim();
    if code.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Authorization code Google tidak boleh kosong" })),
        ));
    }

    let token_res = state
        .http
        .post("https://oauth2.googleapis.com/token")
        .form(&[
            ("code", code),
            ("client_id", state.google_client_id.as_str()),
            ("client_secret", state.google_client_secret.as_str()),
            ("redirect_uri", redirect_uri),
            ("grant_type", "authorization_code"),
        ])
        .send()
        .await
        .map_err(internal_error)?;

    if !token_res.status().is_success() {
        let body = token_res.text().await.unwrap_or_default();
        return Err((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "error": format!("Gagal menukar kode Google: {}", body) })),
        ));
    }

    let google_tokens: GoogleTokenResponse = token_res.json().await.map_err(internal_error)?;

    let userinfo_res = state
        .http
        .get("https://www.googleapis.com/oauth2/v3/userinfo")
        .bearer_auth(&google_tokens.access_token)
        .send()
        .await
        .map_err(internal_error)?;

    if !userinfo_res.status().is_success() {
        return Err((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "error": "Gagal mengambil profil Google" })),
        ));
    }

    let info: GoogleUserInfo = userinfo_res.json().await.map_err(internal_error)?;
    Ok((google_tokens, info))
}

pub async fn get_google_access_token(
    state: &AppState,
    user_id: Uuid,
) -> Result<Option<String>, ApiError> {
    let refresh_token: Option<String> =
        sqlx::query_scalar("SELECT google_refresh_token FROM users WHERE id = $1")
            .bind(user_id)
            .fetch_optional(&state.db)
            .await
            .map_err(internal_error)?
            .flatten();

    let Some(refresh_token) = refresh_token else {
        return Ok(None);
    };

    if state.google_client_id.is_empty() || state.google_client_secret.is_empty() {
        return Ok(None);
    }

    let token_res = state
        .http
        .post("https://oauth2.googleapis.com/token")
        .form(&[
            ("client_id", state.google_client_id.as_str()),
            ("client_secret", state.google_client_secret.as_str()),
            ("refresh_token", refresh_token.as_str()),
            ("grant_type", "refresh_token"),
        ])
        .send()
        .await
        .map_err(internal_error)?;

    if !token_res.status().is_success() {
        return Ok(None);
    }

    let tokens: GoogleTokenResponse = token_res.json().await.map_err(internal_error)?;
    Ok(Some(tokens.access_token))
}

fn parse_schedule_time(raw: Option<&str>) -> Option<NaiveTime> {
    let clean = raw?.trim();
    if clean.is_empty() {
        return None;
    }
    NaiveTime::parse_from_str(clean, "%H:%M")
        .or_else(|_| NaiveTime::parse_from_str(clean, "%H:%M:%S"))
        .ok()
}

fn build_google_event_payload(
    title: &str,
    event_date: NaiveDate,
    start_time: Option<&str>,
    end_time: Option<&str>,
    location_or_note: &str,
) -> Value {
    let (start_obj, end_obj) = match parse_schedule_time(start_time) {
        Some(st) => {
            let start_dt = event_date.and_time(st);
            let end_dt = match parse_schedule_time(end_time) {
                Some(et) if et > st => event_date.and_time(et),
                Some(et) => (event_date + Duration::days(1)).and_time(et),
                None => start_dt + Duration::hours(1),
            };
            (
                json!({
                    "dateTime": format!("{}+07:00", start_dt.format("%Y-%m-%dT%H:%M:%S")),
                    "timeZone": "Asia/Jakarta"
                }),
                json!({
                    "dateTime": format!("{}+07:00", end_dt.format("%Y-%m-%dT%H:%M:%S")),
                    "timeZone": "Asia/Jakarta"
                }),
            )
        }
        None => {
            // Event all-day di Google Calendar menggunakan end.date bersifat eksklusif (+1 hari).
            let next_day = event_date + Duration::days(1);
            (
                json!({ "date": event_date.format("%Y-%m-%d").to_string() }),
                json!({ "date": next_day.format("%Y-%m-%d").to_string() }),
            )
        }
    };

    json!({
        "summary": title,
        "description": location_or_note,
        "start": start_obj,
        "end": end_obj,
    })
}

pub async fn create_google_calendar_event(
    state: &AppState,
    user_id: Uuid,
    title: &str,
    event_date: NaiveDate,
    start_time: Option<&str>,
    end_time: Option<&str>,
    location_or_note: &str,
) -> Option<String> {
    let Ok(Some(access_token)) = get_google_access_token(state, user_id).await else {
        return None;
    };

    let body = build_google_event_payload(title, event_date, start_time, end_time, location_or_note);
    let Ok(resp) = state
        .http
        .post("https://www.googleapis.com/calendar/v3/calendars/primary/events")
        .bearer_auth(&access_token)
        .json(&body)
        .send()
        .await
    else {
        eprintln!("Warning: gagal menghubungi Google Calendar API saat membuat event");
        return None;
    };

    if !resp.status().is_success() {
        eprintln!(
            "Warning: Google Calendar create event ditolak (status {})",
            resp.status()
        );
        return None;
    }

    resp.json::<Value>()
        .await
        .ok()
        .and_then(|v| v.get("id").and_then(|id| id.as_str()).map(str::to_string))
}

pub async fn update_google_calendar_event(
    state: &AppState,
    user_id: Uuid,
    event_id: &str,
    title: &str,
    event_date: NaiveDate,
    start_time: Option<&str>,
    end_time: Option<&str>,
    location_or_note: &str,
) {
    let Ok(Some(access_token)) = get_google_access_token(state, user_id).await else {
        return;
    };

    let body = build_google_event_payload(title, event_date, start_time, end_time, location_or_note);
    let url = format!(
        "https://www.googleapis.com/calendar/v3/calendars/primary/events/{}",
        event_id
    );
    if let Ok(resp) = state
        .http
        .patch(&url)
        .bearer_auth(&access_token)
        .json(&body)
        .send()
        .await
    {
        if !resp.status().is_success() {
            eprintln!(
                "Warning: Google Calendar update event {} gagal (status {})",
                event_id,
                resp.status()
            );
        }
    }
}

pub async fn delete_google_calendar_event(state: &AppState, user_id: Uuid, event_id: &str) {
    let Ok(Some(access_token)) = get_google_access_token(state, user_id).await else {
        return;
    };

    let url = format!(
        "https://www.googleapis.com/calendar/v3/calendars/primary/events/{}",
        event_id
    );
    if let Ok(resp) = state.http.delete(&url).bearer_auth(&access_token).send().await {
        if !resp.status().is_success() && resp.status() != StatusCode::NOT_FOUND {
            eprintln!(
                "Warning: Google Calendar delete event {} gagal (status {})",
                event_id,
                resp.status()
            );
        }
    }
}

async fn fetch_google_calendar_range(
    state: &AppState,
    user_id: Uuid,
    start_date: NaiveDate,
    end_date: NaiveDate,
) -> Result<(bool, Vec<GoogleCalendarItem>), ApiError> {
    let Some(access_token) = get_google_access_token(state, user_id).await? else {
        return Ok((false, vec![]));
    };

    let wib = FixedOffset::east_opt(7 * 3600).unwrap();
    let time_min = start_date
        .and_hms_opt(0, 0, 0)
        .unwrap()
        .and_local_timezone(wib)
        .unwrap()
        .to_rfc3339();
    let time_max = end_date
        .and_hms_opt(23, 59, 59)
        .unwrap()
        .and_local_timezone(wib)
        .unwrap()
        .to_rfc3339();

    let cal_res = state
        .http
        .get("https://www.googleapis.com/calendar/v3/calendars/primary/events")
        .bearer_auth(&access_token)
        .query(&[
            ("timeMin", time_min.as_str()),
            ("timeMax", time_max.as_str()),
            ("singleEvents", "true"),
            ("orderBy", "startTime"),
            ("timeZone", "Asia/Jakarta"),
        ])
        .send()
        .await
        .map_err(internal_error)?;

    if !cal_res.status().is_success() {
        return Ok((false, vec![]));
    }

    let list: GoogleCalendarList = cal_res.json().await.map_err(internal_error)?;
    Ok((true, list.items))
}

pub async fn health_check() -> impl IntoResponse {
    Json(json!({
        "status": "ok",
        "service": "jibun-backend"
    }))
}

pub async fn register(
    State(state): State<AppState>,
    Json(payload): Json<RegisterPayload>,
) -> Result<(StatusCode, Json<AuthResponse>), ApiError> {
    let name = payload.name.trim();
    let email = payload.email.trim().to_lowercase();

    if name.is_empty() || !email.contains('@') {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Nama dan email valid wajib diisi" })),
        ));
    }

    if payload.password.len() < 6 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Password minimal 6 karakter" })),
        ));
    }

    let email_exists: bool =
        sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM users WHERE email = $1)")
            .bind(&email)
            .fetch_one(&state.db)
            .await
            .map_err(internal_error)?;

    if email_exists {
        return Err((
            StatusCode::CONFLICT,
            Json(json!({ "error": "Email sudah terdaftar" })),
        ));
    }

    let password_hash = auth::hash_password(&payload.password).map_err(internal_error)?;
    let default_username = generate_default_username(&email);

    let user = sqlx::query_as::<_, User>(
        r#"
        INSERT INTO users (name, email, username, password_hash)
        VALUES ($1, $2, $3, $4)
        RETURNING
            id, name, email, username, google_email,
            (google_refresh_token IS NOT NULL) AS google_connected,
            avatar_url, bio, (password_hash IS NOT NULL) AS has_password,
            preferences, total_xp, current_streak,
            longest_streak, streak_freezes, last_active_date, created_at
        "#,
    )
    .bind(name)
    .bind(&email)
    .bind(&default_username)
    .bind(&password_hash)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    let token = auth::create_token(user.id, &state.jwt_secret).map_err(internal_error)?;

    Ok((StatusCode::CREATED, Json(AuthResponse { token, user })))
}

pub async fn login(
    State(state): State<AppState>,
    Json(payload): Json<LoginPayload>,
) -> Result<Json<AuthResponse>, ApiError> {
    let email = payload.email.trim().to_lowercase();

    let row = sqlx::query_as::<_, UserRow>(
        r#"
        SELECT
            id, name, email, password_hash, username, google_email,
            (google_refresh_token IS NOT NULL) AS google_connected,
            avatar_url, bio, (password_hash IS NOT NULL) AS has_password,
            preferences, total_xp, current_streak,
            longest_streak, streak_freezes, last_active_date, created_at
        FROM users
        WHERE email = $1
        "#,
    )
    .bind(&email)
    .fetch_optional(&state.db)
    .await
    .map_err(internal_error)?;

    let Some(row) = row else {
        return Err((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "error": "Email atau password salah" })),
        ));
    };

    let Some(password_hash) = row.password_hash.as_deref() else {
        return Err((
            StatusCode::UNAUTHORIZED,
            Json(json!({
                "error": "Akun ini masuk lewat Google. Gunakan tombol Google atau atur password lewat Lupa Password."
            })),
        ));
    };

    if !auth::verify_password(&payload.password, password_hash) {
        return Err((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "error": "Email atau password salah" })),
        ));
    }

    let user = User {
        id: row.id,
        name: row.name,
        email: row.email,
        username: row.username,
        google_email: row.google_email,
        google_connected: row.google_connected,
        avatar_url: row.avatar_url,
        bio: row.bio,
        has_password: row.has_password,
        preferences: row.preferences,
        total_xp: row.total_xp,
        current_streak: row.current_streak,
        longest_streak: row.longest_streak,
        streak_freezes: row.streak_freezes,
        last_active_date: row.last_active_date,
        created_at: row.created_at,
    };

    let token = auth::create_token(user.id, &state.jwt_secret).map_err(internal_error)?;

    Ok(Json(AuthResponse { token, user }))
}

async fn upsert_google_user(
    state: &AppState,
    google_tokens: GoogleTokenResponse,
    info: GoogleUserInfo,
) -> Result<(User, String), ApiError> {
    let email = info.email.trim().to_lowercase();
    let display_name = info
        .name
        .filter(|n| !n.trim().is_empty())
        .unwrap_or_else(|| email.split('@').next().unwrap_or("Pengguna").to_string());
    let fallback_username = generate_default_username(&email);

    let existing = sqlx::query_as::<_, User>(
        r#"
        SELECT
            id, name, email, username, google_email,
            (google_refresh_token IS NOT NULL) AS google_connected,
            avatar_url, bio, (password_hash IS NOT NULL) AS has_password,
            preferences, total_xp, current_streak,
            longest_streak, streak_freezes, last_active_date, created_at
        FROM users
        WHERE google_id = $1 OR email = $2
        LIMIT 1
        "#,
    )
    .bind(&info.sub)
    .bind(&email)
    .fetch_optional(&state.db)
    .await
    .map_err(internal_error)?;

    let user = if let Some(u) = existing {
        sqlx::query_as::<_, User>(
            r#"
            UPDATE users
            SET google_id = $1,
                google_email = $2,
                username = COALESCE(username, $3),
                avatar_url = CASE
                    WHEN avatar_url LIKE '/api/%' THEN avatar_url
                    ELSE COALESCE($4, avatar_url)
                END,
                google_refresh_token = COALESCE($5, google_refresh_token)
            WHERE id = $6
            RETURNING
                id, name, email, username, google_email,
                (google_refresh_token IS NOT NULL) AS google_connected,
                avatar_url, bio, (password_hash IS NOT NULL) AS has_password,
                preferences, total_xp, current_streak,
                longest_streak, streak_freezes, last_active_date, created_at
            "#,
        )
        .bind(&info.sub)
        .bind(&email)
        .bind(&fallback_username)
        .bind(&info.picture)
        .bind(&google_tokens.refresh_token)
        .bind(u.id)
        .fetch_one(&state.db)
        .await
        .map_err(internal_error)?
    } else {
        sqlx::query_as::<_, User>(
            r#"
            INSERT INTO users (name, email, username, google_id, google_email, google_refresh_token, avatar_url)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            RETURNING
                id, name, email, username, google_email,
                (google_refresh_token IS NOT NULL) AS google_connected,
                avatar_url, bio, (password_hash IS NOT NULL) AS has_password,
                preferences, total_xp, current_streak,
                longest_streak, streak_freezes, last_active_date, created_at
            "#,
        )
        .bind(&display_name)
        .bind(&email)
        .bind(&fallback_username)
        .bind(&info.sub)
        .bind(&email)
        .bind(&google_tokens.refresh_token)
        .bind(&info.picture)
        .fetch_one(&state.db)
        .await
        .map_err(internal_error)?
    };

    let token = auth::create_token(user.id, &state.jwt_secret).map_err(internal_error)?;
    Ok((user, token))
}

fn mobile_redirect_302(location: impl Into<String>) -> (StatusCode, [(header::HeaderName, String); 1]) {
    (StatusCode::FOUND, [(header::LOCATION, location.into())])
}

pub async fn google_auth(
    State(state): State<AppState>,
    Json(payload): Json<GoogleAuthPayload>,
) -> Result<Json<AuthResponse>, ApiError> {
    let (google_tokens, info) = exchange_google_code(&state, &payload.code).await?;
    let (user, token) = upsert_google_user(&state, google_tokens, info).await?;
    Ok(Json(AuthResponse { token, user }))
}

pub async fn google_mobile_start(State(state): State<AppState>) -> impl IntoResponse {
    if state.google_client_id.is_empty() || state.google_client_secret.is_empty() {
        return mobile_redirect_302("jibun://auth-callback?error=auth_failed");
    }

    let redirect_uri = format!("{}/api/auth/google/mobile-callback", state.public_origin);
    let Ok(url) = reqwest::Url::parse_with_params(
        "https://accounts.google.com/o/oauth2/v2/auth",
        &[
            ("client_id", state.google_client_id.as_str()),
            ("redirect_uri", redirect_uri.as_str()),
            ("response_type", "code"),
            (
                "scope",
                "openid email profile https://www.googleapis.com/auth/calendar.events",
            ),
            ("access_type", "offline"),
            ("prompt", "consent"),
        ],
    ) else {
        return mobile_redirect_302("jibun://auth-callback?error=auth_failed");
    };

    mobile_redirect_302(url.to_string())
}

pub async fn google_mobile_callback(
    State(state): State<AppState>,
    Query(query): Query<GoogleMobileCallbackQuery>,
) -> impl IntoResponse {
    if query.error.is_some() {
        return mobile_redirect_302("jibun://auth-callback?error=auth_failed");
    }

    let Some(code) = query.code.as_deref().map(str::trim).filter(|c| !c.is_empty()) else {
        return mobile_redirect_302("jibun://auth-callback?error=auth_failed");
    };

    let redirect_uri = format!("{}/api/auth/google/mobile-callback", state.public_origin);
    let Ok((google_tokens, info)) =
        exchange_google_code_with_redirect(&state, code, &redirect_uri).await
    else {
        return mobile_redirect_302("jibun://auth-callback?error=auth_failed");
    };

    match upsert_google_user(&state, google_tokens, info).await {
        Ok((_, token)) => mobile_redirect_302(format!("jibun://auth-callback?token={}", token)),
        Err(_) => mobile_redirect_302("jibun://auth-callback?error=auth_failed"),
    }
}

pub async fn forgot_password(
    State(state): State<AppState>,
    Json(payload): Json<ForgotPasswordPayload>,
) -> Result<Json<Value>, ApiError> {
    let email = payload.email.trim().to_lowercase();
    if !email.contains('@') {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Format email tidak valid" })),
        ));
    }

    let user_exists: bool =
        sqlx::query_scalar("SELECT EXISTS (SELECT 1 FROM users WHERE email = $1)")
            .bind(&email)
            .fetch_one(&state.db)
            .await
            .map_err(internal_error)?;

    if !user_exists {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Email tidak terdaftar" })),
        ));
    }

    let otp_code = (100_000 + (OsRng.next_u32() % 900_000)).to_string();
    let expires_at = Utc::now() + Duration::minutes(15);

    sqlx::query("UPDATE password_resets SET used = TRUE WHERE email = $1 AND used = FALSE")
        .bind(&email)
        .execute(&state.db)
        .await
        .map_err(internal_error)?;

    sqlx::query("INSERT INTO password_resets (email, otp_code, expires_at) VALUES ($1, $2, $3)")
        .bind(&email)
        .bind(&otp_code)
        .bind(expires_at)
        .execute(&state.db)
        .await
        .map_err(internal_error)?;

    email::send_otp_email(
        &state.smtp_email,
        &state.smtp_app_password,
        &email,
        &otp_code,
    )
    .await
    .map_err(internal_error)?;

    Ok(Json(json!({
        "message": "Kode OTP sudah dikirim ke email kamu (berlaku 15 menit)."
    })))
}

pub async fn reset_password(
    State(state): State<AppState>,
    Json(payload): Json<ResetPasswordPayload>,
) -> Result<Json<Value>, ApiError> {
    let email = payload.email.trim().to_lowercase();
    let otp_code = payload.otp_code.trim();

    if otp_code.len() != 6 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Kode OTP harus 6 digit" })),
        ));
    }

    if payload.new_password.len() < 6 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Password baru minimal 6 karakter" })),
        ));
    }

    let reset_id: Option<Uuid> = sqlx::query_scalar(
        r#"
        SELECT id
        FROM password_resets
        WHERE email = $1
          AND otp_code = $2
          AND used = FALSE
          AND expires_at > NOW()
        ORDER BY created_at DESC
        LIMIT 1
        "#,
    )
    .bind(&email)
    .bind(otp_code)
    .fetch_optional(&state.db)
    .await
    .map_err(internal_error)?;

    let Some(reset_id) = reset_id else {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Kode OTP salah atau sudah kadaluarsa" })),
        ));
    };

    let password_hash = auth::hash_password(&payload.new_password).map_err(internal_error)?;

    sqlx::query("UPDATE users SET password_hash = $1 WHERE email = $2")
        .bind(&password_hash)
        .bind(&email)
        .execute(&state.db)
        .await
        .map_err(internal_error)?;

    sqlx::query("UPDATE password_resets SET used = TRUE WHERE id = $1")
        .bind(reset_id)
        .execute(&state.db)
        .await
        .map_err(internal_error)?;

    Ok(Json(json!({
        "message": "Password berhasil diubah. Silakan masuk dengan password baru."
    })))
}

pub async fn me(auth: AuthUser, State(state): State<AppState>) -> Result<Json<User>, ApiError> {
    let user = sqlx::query_as::<_, User>(
        r#"
        SELECT
            id, name, email, username, google_email,
            (google_refresh_token IS NOT NULL) AS google_connected,
            avatar_url, bio, (password_hash IS NOT NULL) AS has_password,
            preferences, total_xp, current_streak,
            longest_streak, streak_freezes, last_active_date, created_at
        FROM users
        WHERE id = $1
        "#,
    )
    .bind(auth.user_id)
    .fetch_optional(&state.db)
    .await
    .map_err(internal_error)?;

    let Some(user) = user else {
        return Err((
            StatusCode::UNAUTHORIZED,
            Json(json!({ "error": "User tidak ditemukan" })),
        ));
    };

    Ok(Json(user))
}

pub async fn update_profile(
    auth: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<UpdateProfilePayload>,
) -> Result<Json<User>, ApiError> {
    let next_name = match payload.name {
        Some(n) => {
            let trimmed = n.trim().to_string();
            if trimmed.is_empty() {
                return Err((
                    StatusCode::BAD_REQUEST,
                    Json(json!({ "error": "Nama tidak boleh kosong" })),
                ));
            }
            Some(trimmed)
        }
        None => None,
    };

    let next_username = match payload.username {
        Some(u) => {
            let clean = u.trim().trim_start_matches('@').to_string();
            if !is_valid_username(&clean) {
                return Err((
                    StatusCode::BAD_REQUEST,
                    Json(json!({
                        "error": "Username harus 3–24 karakter: huruf kecil (a-z), angka (0-9), atau underscore (_)"
                    })),
                ));
            }
            let taken: bool = sqlx::query_scalar(
                "SELECT EXISTS (SELECT 1 FROM users WHERE username = $1 AND id <> $2)",
            )
            .bind(&clean)
            .bind(auth.user_id)
            .fetch_one(&state.db)
            .await
            .map_err(internal_error)?;

            if taken {
                return Err((
                    StatusCode::CONFLICT,
                    Json(json!({ "error": "Username sudah dipakai pengguna lain" })),
                ));
            }
            Some(clean)
        }
        None => None,
    };

    let has_bio = payload.bio.is_some();
    let next_bio = match payload.bio {
        Some(raw) => {
            let trimmed = raw.trim().to_string();
            if trimmed.chars().count() > 160 {
                return Err((
                    StatusCode::BAD_REQUEST,
                    Json(json!({ "error": "Bio maksimal 160 karakter" })),
                ));
            }
            if trimmed.is_empty() { None } else { Some(trimmed) }
        }
        None => None,
    };

    let user = sqlx::query_as::<_, User>(
        r#"
        UPDATE users
        SET name = COALESCE($1, name),
            username = COALESCE($2, username),
            preferences = CASE
                WHEN $3::jsonb IS NOT NULL THEN COALESCE(preferences, '{}'::jsonb) || $3::jsonb
                ELSE preferences
            END,
            bio = CASE
                WHEN $4 THEN $5
                ELSE bio
            END
        WHERE id = $6
        RETURNING
            id, name, email, username, google_email,
            (google_refresh_token IS NOT NULL) AS google_connected,
            avatar_url, bio, (password_hash IS NOT NULL) AS has_password,
            preferences, total_xp, current_streak,
            longest_streak, streak_freezes, last_active_date, created_at
        "#,
    )
    .bind(next_name)
    .bind(next_username)
    .bind(payload.preferences)
    .bind(has_bio)
    .bind(next_bio)
    .bind(auth.user_id)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    Ok(Json(user))
}

pub async fn change_password(
    auth: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<ChangePasswordPayload>,
) -> Result<Json<Value>, ApiError> {
    if payload.new_password.chars().count() < 8 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Password baru minimal 8 karakter" })),
        ));
    }

    let existing_hash: Option<String> =
        sqlx::query_scalar("SELECT password_hash FROM users WHERE id = $1")
            .bind(auth.user_id)
            .fetch_optional(&state.db)
            .await
            .map_err(internal_error)?
            .flatten();

    if let Some(hash) = existing_hash {
        let current = payload.current_password.as_deref().unwrap_or("");
        if current.is_empty() || !auth::verify_password(current, &hash) {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(json!({ "error": "Password saat ini tidak cocok" })),
            ));
        }
    }

    let new_hash = auth::hash_password(&payload.new_password).map_err(|e| {
        (
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": format!("Gagal memproses password: {}", e) })),
        )
    })?;

    sqlx::query("UPDATE users SET password_hash = $1 WHERE id = $2")
        .bind(&new_hash)
        .bind(auth.user_id)
        .execute(&state.db)
        .await
        .map_err(internal_error)?;

    Ok(Json(json!({
        "ok": true,
        "has_password": true,
        "message": "Password berhasil disimpan"
    })))
}

fn avatar_upload_dir() -> PathBuf {
    if let Ok(custom) = std::env::var("UPLOAD_DIR") {
        let trimmed = custom.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed).join("avatars");
        }
    }
    if FsPath::new("/app").exists() {
        PathBuf::from("/app/uploads/avatars")
    } else {
        PathBuf::from("uploads/avatars")
    }
}

fn detect_avatar_ext(content_type: Option<&str>, file_name: Option<&str>) -> Option<&'static str> {
    if let Some(mime) = content_type.map(|m| m.trim().to_lowercase()) {
        if mime == "image/jpeg" || mime == "image/jpg" {
            return Some("jpg");
        }
        if mime == "image/png" {
            return Some("png");
        }
        if mime == "image/webp" {
            return Some("webp");
        }
    }
    if let Some(name) = file_name {
        if let Some(ext) = name.rsplit('.').next().map(|s| s.trim().to_lowercase()) {
            return match ext.as_str() {
                "jpg" | "jpeg" => Some("jpg"),
                "png" => Some("png"),
                "webp" => Some("webp"),
                _ => None,
            };
        }
    }
    None
}

fn mime_for_avatar_filename(filename: &str) -> Option<&'static str> {
    let lower = filename.to_lowercase();
    if lower.ends_with(".jpg") || lower.ends_with(".jpeg") {
        Some("image/jpeg")
    } else if lower.ends_with(".png") {
        Some("image/png")
    } else if lower.ends_with(".webp") {
        Some("image/webp")
    } else {
        None
    }
}

pub async fn upload_avatar(
    auth: AuthUser,
    State(state): State<AppState>,
    mut multipart: Multipart,
) -> Result<Json<Value>, ApiError> {
    const MAX_AVATAR_BYTES: usize = 3 * 1024 * 1024;

    let mut uploaded: Option<(Vec<u8>, &'static str)> = None;
    while let Some(field) = multipart.next_field().await.map_err(|err| {
        (
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": format!("Gagal membaca file upload: {}", err) })),
        )
    })? {
        if field.name() != Some("avatar") {
            continue;
        }
        let content_type = field.content_type().map(|s| s.to_string());
        let file_name = field.file_name().map(|s| s.to_string());
        let Some(ext) = detect_avatar_ext(content_type.as_deref(), file_name.as_deref()) else {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(json!({ "error": "Format foto harus JPG, PNG, atau WebP" })),
            ));
        };

        let bytes = field.bytes().await.map_err(|err| {
            (
                StatusCode::BAD_REQUEST,
                Json(json!({ "error": format!("Gagal membaca isi file: {}", err) })),
            )
        })?;
        if bytes.is_empty() {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(json!({ "error": "File foto kosong" })),
            ));
        }
        if bytes.len() > MAX_AVATAR_BYTES {
            return Err((
                StatusCode::PAYLOAD_TOO_LARGE,
                Json(json!({ "error": "Ukuran foto maksimal 3 MB" })),
            ));
        }
        uploaded = Some((bytes.to_vec(), ext));
        break;
    }

    let Some((bytes, ext)) = uploaded else {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Field 'avatar' tidak ditemukan" })),
        ));
    };

    let dir = avatar_upload_dir();
    tokio::fs::create_dir_all(&dir).await.map_err(internal_error)?;

    let filename = format!("{}_{}.{}", auth.user_id, Utc::now().timestamp_millis(), ext);
    let dest_path = dir.join(&filename);
    tokio::fs::write(&dest_path, &bytes)
        .await
        .map_err(internal_error)?;

    let avatar_url = format!("/api/uploads/avatars/{}", filename);
    sqlx::query("UPDATE users SET avatar_url = $1 WHERE id = $2")
        .bind(&avatar_url)
        .bind(auth.user_id)
        .execute(&state.db)
        .await
        .map_err(internal_error)?;

    // Hapus file avatar lokal lama milik user ini agar hemat ruang disk.
    let prefix = format!("{}_", auth.user_id);
    if let Ok(mut entries) = tokio::fs::read_dir(&dir).await {
        while let Ok(Some(entry)) = entries.next_entry().await {
            let name = entry.file_name().to_string_lossy().to_string();
            if name.starts_with(&prefix) && name != filename {
                let _ = tokio::fs::remove_file(entry.path()).await;
            }
        }
    }

    Ok(Json(json!({ "avatar_url": avatar_url })))
}

pub async fn serve_avatar(Path(filename): Path<String>) -> impl IntoResponse {
    let valid_chars = !filename.is_empty()
        && !filename.contains("..")
        && filename
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-' || c == '.');
    let Some(mime) = mime_for_avatar_filename(&filename) else {
        return (StatusCode::NOT_FOUND, "Not found").into_response();
    };
    if !valid_chars {
        return (StatusCode::BAD_REQUEST, "Invalid filename").into_response();
    }

    let path = avatar_upload_dir().join(&filename);
    match tokio::fs::read(&path).await {
        Ok(bytes) => (
            StatusCode::OK,
            [
                (header::CONTENT_TYPE, mime),
                (header::CACHE_CONTROL, "public, max-age=31536000, immutable"),
            ],
            bytes,
        )
            .into_response(),
        Err(_) => (StatusCode::NOT_FOUND, "Avatar not found").into_response(),
    }
}

pub async fn save_push_token(
    auth: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<PushTokenPayload>,
) -> Result<Json<Value>, ApiError> {
    let clean_token = match payload.token {
        Some(raw) => {
            let trimmed = raw.trim().to_string();
            if trimmed.is_empty() {
                return Err((
                    StatusCode::BAD_REQUEST,
                    Json(json!({ "error": "Push token tidak boleh kosong" })),
                ));
            }
            Some(trimmed)
        }
        None => None,
    };

    sqlx::query("UPDATE users SET expo_push_token = $1 WHERE id = $2")
        .bind(&clean_token)
        .bind(auth.user_id)
        .execute(&state.db)
        .await
        .map_err(internal_error)?;

    Ok(Json(json!({
        "ok": true,
        "expo_push_token": clean_token
    })))
}

pub async fn connect_google_calendar(
    auth: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<GoogleAuthPayload>,
) -> Result<Json<User>, ApiError> {
    let (google_tokens, info) = exchange_google_code(&state, &payload.code).await?;
    let google_email = info.email.trim().to_lowercase();

    let owned_by_other: bool = sqlx::query_scalar(
        "SELECT EXISTS (SELECT 1 FROM users WHERE google_id = $1 AND id <> $2)",
    )
    .bind(&info.sub)
    .bind(auth.user_id)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    if owned_by_other {
        return Err((
            StatusCode::CONFLICT,
            Json(json!({ "error": "Akun Google ini sudah terhubung dengan akun Jibun lain" })),
        ));
    }

    let user = sqlx::query_as::<_, User>(
        r#"
        UPDATE users
        SET google_id = $1,
            google_email = $2,
            avatar_url = COALESCE(avatar_url, $3),
            google_refresh_token = COALESCE($4, google_refresh_token)
        WHERE id = $5
        RETURNING
            id, name, email, username, google_email,
            (google_refresh_token IS NOT NULL) AS google_connected,
            avatar_url, bio, (password_hash IS NOT NULL) AS has_password,
            preferences, total_xp, current_streak,
            longest_streak, streak_freezes, last_active_date, created_at
        "#,
    )
    .bind(&info.sub)
    .bind(&google_email)
    .bind(&info.picture)
    .bind(&google_tokens.refresh_token)
    .bind(auth.user_id)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    Ok(Json(user))
}

pub async fn calendar_today(
    auth: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<CalendarTodayResponse>, ApiError> {
    let today_wib = gamification::today_wib();
    let (connected, items) =
        fetch_google_calendar_range(&state, auth.user_id, today_wib, today_wib).await?;

    let events = items
        .into_iter()
        .map(|item| {
            let start = item
                .start
                .and_then(|s| s.date_time.or(s.date))
                .unwrap_or_default();
            let end = item
                .end
                .and_then(|e| e.date_time.or(e.date))
                .unwrap_or_default();
            CalendarEvent {
                id: item.id.unwrap_or_default(),
                summary: item.summary.unwrap_or_else(|| "(Tanpa judul)".to_string()),
                start,
                end,
                location: item.location,
                html_link: item.html_link,
            }
        })
        .collect();

    Ok(Json(CalendarTodayResponse { connected, events }))
}

pub async fn calendar_events(
    auth: AuthUser,
    State(state): State<AppState>,
    Query(query): Query<CalendarRangeQuery>,
) -> Result<Json<CalendarEventsResponse>, ApiError> {
    let start_date = query.start.unwrap_or_else(gamification::today_wib);
    let end_date = query.end.unwrap_or(start_date);

    if end_date < start_date {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Tanggal end tidak boleh sebelum start" })),
        ));
    }

    let local_schedules = sqlx::query_as::<_, ScheduleItem>(
        r#"
        SELECT
            id, user_id, title, event_date, start_time, end_time, location_or_note,
            google_event_id, (google_event_id IS NOT NULL) AS google_synced, created_at
        FROM schedules
        WHERE user_id = $1 AND event_date >= $2 AND event_date <= $3
        ORDER BY event_date ASC, start_time ASC NULLS LAST
        "#,
    )
    .bind(auth.user_id)
    .bind(start_date)
    .bind(end_date)
    .fetch_all(&state.db)
    .await
    .map_err(internal_error)?;

    let synced_google_ids: HashSet<String> = local_schedules
        .iter()
        .filter_map(|s| s.google_event_id.clone())
        .collect();

    let mut events: Vec<UnifiedCalendarEvent> = local_schedules
        .into_iter()
        .map(|s| {
            let start = match &s.start_time {
                Some(t) if !t.is_empty() => format!("{}T{}:00+07:00", s.event_date, t),
                _ => s.event_date.to_string(),
            };
            let end = match &s.end_time {
                Some(t) if !t.is_empty() => format!("{}T{}:00+07:00", s.event_date, t),
                _ => start.clone(),
            };
            UnifiedCalendarEvent {
                id: s.id.to_string(),
                source: "local".to_string(),
                title: s.title,
                date: s.event_date,
                start_time: s.start_time,
                end_time: s.end_time,
                start,
                end,
                location_or_note: if s.location_or_note.is_empty() {
                    None
                } else {
                    Some(s.location_or_note)
                },
                html_link: None,
                google_synced: s.google_synced,
            }
        })
        .collect();

    let (google_connected, google_items) =
        fetch_google_calendar_range(&state, auth.user_id, start_date, end_date).await?;

    for item in google_items {
        let gid = item.id.unwrap_or_default();
        if !gid.is_empty() && synced_google_ids.contains(&gid) {
            continue;
        }
        let start = item
            .start
            .and_then(|s| s.date_time.or(s.date))
            .unwrap_or_default();
        let end = item
            .end
            .and_then(|e| e.date_time.or(e.date))
            .unwrap_or_default();
        let date = start
            .get(0..10)
            .and_then(|d| NaiveDate::parse_from_str(d, "%Y-%m-%d").ok())
            .unwrap_or(start_date);
        let start_time = start.get(11..16).map(|t| t.to_string());
        let end_time = end.get(11..16).map(|t| t.to_string());

        events.push(UnifiedCalendarEvent {
            id: gid,
            source: "google".to_string(),
            title: item.summary.unwrap_or_else(|| "(Tanpa judul)".to_string()),
            date,
            start_time,
            end_time,
            start,
            end,
            location_or_note: item.location,
            html_link: item.html_link,
            google_synced: true,
        });
    }

    events.sort_by(|a, b| a.start.cmp(&b.start).then_with(|| a.title.cmp(&b.title)));

    Ok(Json(CalendarEventsResponse {
        google_connected,
        events,
    }))
}

pub async fn list_habits(
    auth: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Vec<Habit>>, ApiError> {
    let today = gamification::today_wib();

    let habits = sqlx::query_as::<_, Habit>(
        r#"
        SELECT
            h.id,
            h.user_id,
            h.title,
            h.category,
            h.target_frequency,
            h.created_at,
            EXISTS (
                SELECT 1
                FROM habit_logs l
                WHERE l.habit_id = h.id
                  AND l.user_id = $1
                  AND l.completed_date = $2
            ) AS completed_today
        FROM habits h
        WHERE h.user_id = $1
        ORDER BY h.created_at DESC
        "#,
    )
    .bind(auth.user_id)
    .bind(today)
    .fetch_all(&state.db)
    .await
    .map_err(internal_error)?;

    Ok(Json(habits))
}

pub async fn create_habit(
    auth: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<CreateHabitPayload>,
) -> Result<(StatusCode, Json<Habit>), ApiError> {
    let title = payload.title.trim();
    if title.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Title tidak boleh kosong" })),
        ));
    }

    let category = payload.category.trim();
    let category = if category.is_empty() { "Umum" } else { category };
    let target_frequency = payload.target_frequency.unwrap_or(1).max(1);

    let habit = sqlx::query_as::<_, Habit>(
        r#"
        INSERT INTO habits (user_id, title, category, target_frequency)
        VALUES ($1, $2, $3, $4)
        RETURNING
            id,
            user_id,
            title,
            category,
            target_frequency,
            created_at,
            FALSE AS completed_today
        "#,
    )
    .bind(auth.user_id)
    .bind(title)
    .bind(category)
    .bind(target_frequency)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    Ok((StatusCode::CREATED, Json(habit)))
}

pub async fn delete_habit(
    auth: AuthUser,
    State(state): State<AppState>,
    Path(habit_id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let result = sqlx::query("DELETE FROM habits WHERE id = $1 AND user_id = $2")
        .bind(habit_id)
        .bind(auth.user_id)
        .execute(&state.db)
        .await
        .map_err(internal_error)?;

    if result.rows_affected() == 0 {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Habit tidak ditemukan" })),
        ));
    }

    Ok(StatusCode::NO_CONTENT)
}

pub async fn toggle_checkin(
    auth: AuthUser,
    State(state): State<AppState>,
    Path(habit_id): Path<Uuid>,
    Json(payload): Json<CheckinPayload>,
) -> Result<Json<CheckinResponse>, ApiError> {
    let habit_exists: bool = sqlx::query_scalar(
        "SELECT EXISTS (SELECT 1 FROM habits WHERE id = $1 AND user_id = $2)",
    )
    .bind(habit_id)
    .bind(auth.user_id)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    if !habit_exists {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Habit tidak ditemukan" })),
        ));
    }

    let today = gamification::today_wib();

    let existing_log = sqlx::query_as::<_, HabitLog>(
        r#"
        SELECT id, habit_id, user_id, completed_date, note, created_at
        FROM habit_logs
        WHERE habit_id = $1 AND user_id = $2 AND completed_date = $3
        "#,
    )
    .bind(habit_id)
    .bind(auth.user_id)
    .bind(today)
    .fetch_optional(&state.db)
    .await
    .map_err(internal_error)?;

    if let Some(log) = existing_log {
        sqlx::query("DELETE FROM habit_logs WHERE id = $1")
            .bind(log.id)
            .execute(&state.db)
            .await
            .map_err(internal_error)?;

        let stats = gamification::apply_xp_and_streak(&state.db, auth.user_id, "habit", -15)
            .await
            .map_err(internal_error)?;

        return Ok(Json(CheckinResponse {
            habit_id,
            completed_date: today,
            checked_in: false,
            log: None,
            total_xp: stats.total_xp,
            current_streak: stats.current_streak,
            longest_streak: stats.longest_streak,
            streak_freezes: stats.streak_freezes,
        }));
    }

    let created_log = sqlx::query_as::<_, HabitLog>(
        r#"
        INSERT INTO habit_logs (habit_id, user_id, completed_date, note)
        VALUES ($1, $2, $3, $4)
        RETURNING id, habit_id, user_id, completed_date, note, created_at
        "#,
    )
    .bind(habit_id)
    .bind(auth.user_id)
    .bind(today)
    .bind(payload.note)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    let stats = gamification::apply_xp_and_streak(&state.db, auth.user_id, "habit", 15)
        .await
        .map_err(internal_error)?;

    Ok(Json(CheckinResponse {
        habit_id,
        completed_date: today,
        checked_in: true,
        log: Some(created_log),
        total_xp: stats.total_xp,
        current_streak: stats.current_streak,
        longest_streak: stats.longest_streak,
        streak_freezes: stats.streak_freezes,
    }))
}
