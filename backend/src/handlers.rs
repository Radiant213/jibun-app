use argon2::password_hash::rand_core::{OsRng, RngCore};
use axum::{
    extract::{Path, State},
    http::StatusCode,
    response::IntoResponse,
    Json,
};
use chrono::{Duration, FixedOffset, Utc};
use serde::Deserialize;
use serde_json::{json, Value};
use uuid::Uuid;

use crate::{
    auth::{self, AuthUser},
    db::AppState,
    email, gamification,
    models::{
        AuthResponse, CalendarEvent, CalendarTodayResponse, CheckinPayload, CheckinResponse,
        CreateHabitPayload, ForgotPasswordPayload, GoogleAuthPayload, Habit, HabitLog,
        LoginPayload, RegisterPayload, ResetPasswordPayload, User, UserRow,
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

    let user = sqlx::query_as::<_, User>(
        r#"
        INSERT INTO users (name, email, password_hash)
        VALUES ($1, $2, $3)
        RETURNING
            id, name, email, avatar_url, total_xp, current_streak,
            longest_streak, streak_freezes, last_active_date, created_at
        "#,
    )
    .bind(name)
    .bind(&email)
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
            id, name, email, password_hash, avatar_url, total_xp, current_streak,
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
        avatar_url: row.avatar_url,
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

pub async fn google_auth(
    State(state): State<AppState>,
    Json(payload): Json<GoogleAuthPayload>,
) -> Result<Json<AuthResponse>, ApiError> {
    if state.google_client_id.is_empty() || state.google_client_secret.is_empty() {
        return Err((
            StatusCode::INTERNAL_SERVER_ERROR,
            Json(json!({ "error": "Google OAuth belum dikonfigurasi di backend .env" })),
        ));
    }

    let code = payload.code.trim();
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
            ("redirect_uri", "postmessage"),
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
    let email = info.email.trim().to_lowercase();
    let display_name = info
        .name
        .filter(|n| !n.trim().is_empty())
        .unwrap_or_else(|| email.split('@').next().unwrap_or("Pengguna").to_string());

    let existing = sqlx::query_as::<_, User>(
        r#"
        SELECT
            id, name, email, avatar_url, total_xp, current_streak,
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
                avatar_url = COALESCE($2, avatar_url),
                google_refresh_token = COALESCE($3, google_refresh_token)
            WHERE id = $4
            RETURNING
                id, name, email, avatar_url, total_xp, current_streak,
                longest_streak, streak_freezes, last_active_date, created_at
            "#,
        )
        .bind(&info.sub)
        .bind(&info.picture)
        .bind(&google_tokens.refresh_token)
        .bind(u.id)
        .fetch_one(&state.db)
        .await
        .map_err(internal_error)?
    } else {
        sqlx::query_as::<_, User>(
            r#"
            INSERT INTO users (name, email, google_id, google_refresh_token, avatar_url)
            VALUES ($1, $2, $3, $4, $5)
            RETURNING
                id, name, email, avatar_url, total_xp, current_streak,
                longest_streak, streak_freezes, last_active_date, created_at
            "#,
        )
        .bind(&display_name)
        .bind(&email)
        .bind(&info.sub)
        .bind(&google_tokens.refresh_token)
        .bind(&info.picture)
        .fetch_one(&state.db)
        .await
        .map_err(internal_error)?
    };

    let token = auth::create_token(user.id, &state.jwt_secret).map_err(internal_error)?;

    Ok(Json(AuthResponse { token, user }))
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
            id, name, email, avatar_url, total_xp, current_streak,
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

pub async fn calendar_today(
    auth: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<CalendarTodayResponse>, ApiError> {
    let refresh_token: Option<String> =
        sqlx::query_scalar("SELECT google_refresh_token FROM users WHERE id = $1")
            .bind(auth.user_id)
            .fetch_optional(&state.db)
            .await
            .map_err(internal_error)?
            .flatten();

    let Some(refresh_token) = refresh_token else {
        return Ok(Json(CalendarTodayResponse {
            connected: false,
            events: vec![],
        }));
    };

    if state.google_client_id.is_empty() || state.google_client_secret.is_empty() {
        return Ok(Json(CalendarTodayResponse {
            connected: false,
            events: vec![],
        }));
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
        return Ok(Json(CalendarTodayResponse {
            connected: false,
            events: vec![],
        }));
    }

    let tokens: GoogleTokenResponse = token_res.json().await.map_err(internal_error)?;

    let wib = FixedOffset::east_opt(7 * 3600).unwrap();
    let today_wib = Utc::now().with_timezone(&wib).date_naive();
    let time_min = today_wib
        .and_hms_opt(0, 0, 0)
        .unwrap()
        .and_local_timezone(wib)
        .unwrap()
        .to_rfc3339();
    let time_max = today_wib
        .and_hms_opt(23, 59, 59)
        .unwrap()
        .and_local_timezone(wib)
        .unwrap()
        .to_rfc3339();

    let cal_res = state
        .http
        .get("https://www.googleapis.com/calendar/v3/calendars/primary/events")
        .bearer_auth(&tokens.access_token)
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
        return Ok(Json(CalendarTodayResponse {
            connected: false,
            events: vec![],
        }));
    }

    let list: GoogleCalendarList = cal_res.json().await.map_err(internal_error)?;
    let events = list
        .items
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

    Ok(Json(CalendarTodayResponse {
        connected: true,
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
