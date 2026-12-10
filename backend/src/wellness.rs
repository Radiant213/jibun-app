use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use chrono::{DateTime, Datelike, Duration, Utc, Weekday};
use serde_json::json;
use sqlx::FromRow;
use uuid::Uuid;

use crate::{
    auth::AuthUser,
    db::AppState,
    gamification,
    handlers::{internal_error, ApiError},
    models::{
        CreateFocusShieldPayload, CreateHomeResetPayload, CreateProtocolPayload,
        CreateUrgePayload, DailyCheckin, FocusShieldListResponse, FocusShieldTracker,
        HealthSummaryQuery, HealthSummaryResponse, HomeResetItem, ProtocolItem, ProtocolsResponse,
        ResetFocusShieldPayload, ToggleStatusResponse, UpsertHealthPayload, UrgeLog,
    },
};

#[derive(FromRow)]
struct FocusShieldRow {
    id: Uuid,
    label: String,
    started_at: DateTime<Utc>,
    best_days: i32,
}

fn to_tracker(row: FocusShieldRow) -> FocusShieldTracker {
    let current_days = (Utc::now() - row.started_at).num_days().max(0);
    FocusShieldTracker {
        id: row.id,
        label: row.label,
        started_at: row.started_at,
        current_days,
        best_days: row.best_days.max(current_days as i32),
    }
}

fn current_wib_mode() -> &'static str {
    let today = gamification::today_wib();
    match today.weekday() {
        Weekday::Sat | Weekday::Sun => "weekend",
        _ => "weekday",
    }
}

// --- DAILY PROTOCOL ---

pub async fn list_protocols(
    auth: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<ProtocolsResponse>, ApiError> {
    let today = gamification::today_wib();
    let today_mode = current_wib_mode().to_string();

    let items = sqlx::query_as::<_, ProtocolItem>(
        r#"
        SELECT
            p.id,
            p.user_id,
            p.mode,
            p.title,
            p.is_mandatory,
            p.sort_order,
            p.created_at,
            EXISTS (
                SELECT 1
                FROM protocol_logs l
                WHERE l.protocol_id = p.id
                  AND l.user_id = $1
                  AND l.completed_date = $2
            ) AS completed_today
        FROM protocols p
        WHERE p.user_id = $1
        ORDER BY p.sort_order ASC, p.created_at ASC
        "#,
    )
    .bind(auth.user_id)
    .bind(today)
    .fetch_all(&state.db)
    .await
    .map_err(internal_error)?;

    let mandatory_today: Vec<&ProtocolItem> = items
        .iter()
        .filter(|p| p.mode == today_mode && p.is_mandatory)
        .collect();
    let mandatory_total = mandatory_today.len();
    let mandatory_done = mandatory_today.iter().filter(|p| p.completed_today).count();
    let play_unlocked = mandatory_total > 0 && mandatory_done == mandatory_total;

    Ok(Json(ProtocolsResponse {
        today_mode,
        play_unlocked,
        mandatory_total,
        mandatory_done,
        items,
    }))
}

pub async fn create_protocol(
    auth: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<CreateProtocolPayload>,
) -> Result<(StatusCode, Json<ProtocolItem>), ApiError> {
    let title = payload.title.trim();
    if title.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Judul protokol tidak boleh kosong" })),
        ));
    }

    let mode = payload.mode.trim().to_lowercase();
    if mode != "weekday" && mode != "weekend" {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Mode harus 'weekday' atau 'weekend'" })),
        ));
    }

    let is_mandatory = payload.is_mandatory.unwrap_or(true);
    let sort_order = payload.sort_order.unwrap_or(0);

    let item = sqlx::query_as::<_, ProtocolItem>(
        r#"
        INSERT INTO protocols (user_id, mode, title, is_mandatory, sort_order)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING
            id, user_id, mode, title, is_mandatory, sort_order, created_at,
            FALSE AS completed_today
        "#,
    )
    .bind(auth.user_id)
    .bind(&mode)
    .bind(title)
    .bind(is_mandatory)
    .bind(sort_order)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    Ok((StatusCode::CREATED, Json(item)))
}

pub async fn delete_protocol(
    auth: AuthUser,
    State(state): State<AppState>,
    Path(protocol_id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let result = sqlx::query("DELETE FROM protocols WHERE id = $1 AND user_id = $2")
        .bind(protocol_id)
        .bind(auth.user_id)
        .execute(&state.db)
        .await
        .map_err(internal_error)?;

    if result.rows_affected() == 0 {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Protokol tidak ditemukan" })),
        ));
    }

    Ok(StatusCode::NO_CONTENT)
}

pub async fn toggle_protocol(
    auth: AuthUser,
    State(state): State<AppState>,
    Path(protocol_id): Path<Uuid>,
) -> Result<Json<ToggleStatusResponse>, ApiError> {
    let exists: bool = sqlx::query_scalar(
        "SELECT EXISTS (SELECT 1 FROM protocols WHERE id = $1 AND user_id = $2)",
    )
    .bind(protocol_id)
    .bind(auth.user_id)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    if !exists {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Protokol tidak ditemukan" })),
        ));
    }

    let today = gamification::today_wib();
    let existing_id: Option<Uuid> = sqlx::query_scalar(
        "SELECT id FROM protocol_logs WHERE protocol_id = $1 AND user_id = $2 AND completed_date = $3",
    )
    .bind(protocol_id)
    .bind(auth.user_id)
    .bind(today)
    .fetch_optional(&state.db)
    .await
    .map_err(internal_error)?;

    let (completed_today, xp_delta) = if let Some(log_id) = existing_id {
        sqlx::query("DELETE FROM protocol_logs WHERE id = $1")
            .bind(log_id)
            .execute(&state.db)
            .await
            .map_err(internal_error)?;
        (false, -10)
    } else {
        sqlx::query(
            "INSERT INTO protocol_logs (protocol_id, user_id, completed_date) VALUES ($1, $2, $3)",
        )
        .bind(protocol_id)
        .bind(auth.user_id)
        .bind(today)
        .execute(&state.db)
        .await
        .map_err(internal_error)?;
        (true, 10)
    };

    let stats = gamification::apply_xp_and_streak(&state.db, auth.user_id, "protocol", xp_delta)
        .await
        .map_err(internal_error)?;

    Ok(Json(ToggleStatusResponse {
        id: protocol_id,
        completed_today,
        total_xp: stats.total_xp,
        current_streak: stats.current_streak,
        longest_streak: stats.longest_streak,
        streak_freezes: stats.streak_freezes,
    }))
}

// --- HOME RESET ---

pub async fn list_home_resets(
    auth: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Vec<HomeResetItem>>, ApiError> {
    let today = gamification::today_wib();

    let items = sqlx::query_as::<_, HomeResetItem>(
        r#"
        SELECT
            h.id,
            h.user_id,
            h.title,
            h.schedule_label,
            h.created_at,
            EXISTS (
                SELECT 1
                FROM home_reset_logs l
                WHERE l.home_reset_id = h.id
                  AND l.user_id = $1
                  AND l.completed_date = $2
            ) AS completed_today
        FROM home_resets h
        WHERE h.user_id = $1
        ORDER BY h.created_at ASC
        "#,
    )
    .bind(auth.user_id)
    .bind(today)
    .fetch_all(&state.db)
    .await
    .map_err(internal_error)?;

    Ok(Json(items))
}

pub async fn create_home_reset(
    auth: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<CreateHomeResetPayload>,
) -> Result<(StatusCode, Json<HomeResetItem>), ApiError> {
    let title = payload.title.trim();
    if title.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Judul tugas rumah tidak boleh kosong" })),
        ));
    }

    let schedule_label = payload
        .schedule_label
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("Harian");

    let item = sqlx::query_as::<_, HomeResetItem>(
        r#"
        INSERT INTO home_resets (user_id, title, schedule_label)
        VALUES ($1, $2, $3)
        RETURNING id, user_id, title, schedule_label, created_at, FALSE AS completed_today
        "#,
    )
    .bind(auth.user_id)
    .bind(title)
    .bind(schedule_label)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    Ok((StatusCode::CREATED, Json(item)))
}

pub async fn delete_home_reset(
    auth: AuthUser,
    State(state): State<AppState>,
    Path(reset_id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let result = sqlx::query("DELETE FROM home_resets WHERE id = $1 AND user_id = $2")
        .bind(reset_id)
        .bind(auth.user_id)
        .execute(&state.db)
        .await
        .map_err(internal_error)?;

    if result.rows_affected() == 0 {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Item Home Reset tidak ditemukan" })),
        ));
    }

    Ok(StatusCode::NO_CONTENT)
}

pub async fn toggle_home_reset(
    auth: AuthUser,
    State(state): State<AppState>,
    Path(reset_id): Path<Uuid>,
) -> Result<Json<ToggleStatusResponse>, ApiError> {
    let exists: bool = sqlx::query_scalar(
        "SELECT EXISTS (SELECT 1 FROM home_resets WHERE id = $1 AND user_id = $2)",
    )
    .bind(reset_id)
    .bind(auth.user_id)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    if !exists {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Item Home Reset tidak ditemukan" })),
        ));
    }

    let today = gamification::today_wib();
    let existing_id: Option<Uuid> = sqlx::query_scalar(
        "SELECT id FROM home_reset_logs WHERE home_reset_id = $1 AND user_id = $2 AND completed_date = $3",
    )
    .bind(reset_id)
    .bind(auth.user_id)
    .bind(today)
    .fetch_optional(&state.db)
    .await
    .map_err(internal_error)?;

    let (completed_today, xp_delta) = if let Some(log_id) = existing_id {
        sqlx::query("DELETE FROM home_reset_logs WHERE id = $1")
            .bind(log_id)
            .execute(&state.db)
            .await
            .map_err(internal_error)?;
        (false, -10)
    } else {
        sqlx::query(
            "INSERT INTO home_reset_logs (home_reset_id, user_id, completed_date) VALUES ($1, $2, $3)",
        )
        .bind(reset_id)
        .bind(auth.user_id)
        .bind(today)
        .execute(&state.db)
        .await
        .map_err(internal_error)?;
        (true, 10)
    };

    let stats = gamification::apply_xp_and_streak(&state.db, auth.user_id, "home_reset", xp_delta)
        .await
        .map_err(internal_error)?;

    Ok(Json(ToggleStatusResponse {
        id: reset_id,
        completed_today,
        total_xp: stats.total_xp,
        current_streak: stats.current_streak,
        longest_streak: stats.longest_streak,
        streak_freezes: stats.streak_freezes,
    }))
}

// --- FOCUS SHIELD (MULTI-TRACKER) ---

pub async fn get_focus_shields(
    auth: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<FocusShieldListResponse>, ApiError> {
    let mut rows = sqlx::query_as::<_, FocusShieldRow>(
        "SELECT id, label, started_at, best_days FROM focus_shields WHERE user_id = $1 ORDER BY started_at ASC",
    )
    .bind(auth.user_id)
    .fetch_all(&state.db)
    .await
    .map_err(internal_error)?;

    if rows.is_empty() {
        let default_row = sqlx::query_as::<_, FocusShieldRow>(
            r#"
            INSERT INTO focus_shields (user_id, label)
            VALUES ($1, 'Full Clean Streak')
            RETURNING id, label, started_at, best_days
            "#,
        )
        .bind(auth.user_id)
        .fetch_one(&state.db)
        .await
        .map_err(internal_error)?;
        rows.push(default_row);
    }

    let recent_urges = sqlx::query_as::<_, UrgeLog>(
        r#"
        SELECT id, user_id, trigger_tag, action_taken, survived, created_at
        FROM urge_logs
        WHERE user_id = $1
        ORDER BY created_at DESC
        LIMIT 20
        "#,
    )
    .bind(auth.user_id)
    .fetch_all(&state.db)
    .await
    .map_err(internal_error)?;

    let trackers = rows.into_iter().map(to_tracker).collect();

    Ok(Json(FocusShieldListResponse {
        trackers,
        recent_urges,
    }))
}

pub async fn create_focus_shield(
    auth: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<CreateFocusShieldPayload>,
) -> Result<(StatusCode, Json<FocusShieldTracker>), ApiError> {
    let label = payload.label.trim();
    if label.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Label tracker tidak boleh kosong" })),
        ));
    }

    let row = sqlx::query_as::<_, FocusShieldRow>(
        r#"
        INSERT INTO focus_shields (user_id, label)
        VALUES ($1, $2)
        RETURNING id, label, started_at, best_days
        "#,
    )
    .bind(auth.user_id)
    .bind(label)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    Ok((StatusCode::CREATED, Json(to_tracker(row))))
}

pub async fn reset_focus_shield_by_id(
    auth: AuthUser,
    State(state): State<AppState>,
    Path(shield_id): Path<Uuid>,
    Json(payload): Json<ResetFocusShieldPayload>,
) -> Result<Json<FocusShieldTracker>, ApiError> {
    let existing = sqlx::query_as::<_, FocusShieldRow>(
        "SELECT id, label, started_at, best_days FROM focus_shields WHERE id = $1 AND user_id = $2",
    )
    .bind(shield_id)
    .bind(auth.user_id)
    .fetch_optional(&state.db)
    .await
    .map_err(internal_error)?;

    let Some(existing) = existing else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Tracker Focus Shield tidak ditemukan" })),
        ));
    };

    let elapsed_days = (Utc::now() - existing.started_at).num_days().max(0) as i32;
    let next_label = payload
        .label
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or(&existing.label);

    let updated = sqlx::query_as::<_, FocusShieldRow>(
        r#"
        UPDATE focus_shields
        SET best_days = GREATEST(best_days, $1),
            started_at = NOW(),
            label = $2
        WHERE id = $3 AND user_id = $4
        RETURNING id, label, started_at, best_days
        "#,
    )
    .bind(elapsed_days)
    .bind(next_label)
    .bind(shield_id)
    .bind(auth.user_id)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    Ok(Json(to_tracker(updated)))
}

pub async fn delete_focus_shield(
    auth: AuthUser,
    State(state): State<AppState>,
    Path(shield_id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let result = sqlx::query("DELETE FROM focus_shields WHERE id = $1 AND user_id = $2")
        .bind(shield_id)
        .bind(auth.user_id)
        .execute(&state.db)
        .await
        .map_err(internal_error)?;

    if result.rows_affected() == 0 {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Tracker Focus Shield tidak ditemukan" })),
        ));
    }

    Ok(StatusCode::NO_CONTENT)
}

pub async fn log_focus_urge(
    auth: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<CreateUrgePayload>,
) -> Result<(StatusCode, Json<UrgeLog>), ApiError> {
    let trigger_tag = payload.trigger_tag.trim();
    let action_taken = payload.action_taken.trim();

    if trigger_tag.is_empty() || action_taken.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Pemicu dan aksi yang diambil wajib diisi" })),
        ));
    }

    let survived = payload.survived.unwrap_or(true);

    let log = sqlx::query_as::<_, UrgeLog>(
        r#"
        INSERT INTO urge_logs (user_id, trigger_tag, action_taken, survived)
        VALUES ($1, $2, $3, $4)
        RETURNING id, user_id, trigger_tag, action_taken, survived, created_at
        "#,
    )
    .bind(auth.user_id)
    .bind(trigger_tag)
    .bind(action_taken)
    .bind(survived)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    Ok((StatusCode::CREATED, Json(log)))
}

// --- HEALTH & DAILY CHECK-IN ---

fn clean_short_str(input: Option<String>, max_len: usize) -> Option<String> {
    input
        .map(|s| s.trim().chars().take(max_len).collect::<String>())
        .filter(|s| !s.is_empty())
}

const DAILY_CHECKIN_SELECT: &str = r#"
    id, user_id, checkin_date, sleep_hours, steps, workout_minutes,
    mood_score, energy_score, youtube_minutes, heart_rate_avg,
    sleep_bedtime, sleep_waketime, sleep_deep_min, sleep_light_min,
    sleep_rem_min, sleep_awake_min, sleep_stages,
    hr_min, hr_max, hr_resting, hr_last, hr_last_time, hr_samples,
    calories_kcal, distance_km, spo2_avg, spo2_min, weight_kg, body_temp_c,
    created_at
"#;

pub async fn get_health_summary(
    auth: AuthUser,
    State(state): State<AppState>,
    Query(query): Query<HealthSummaryQuery>,
) -> Result<Json<HealthSummaryResponse>, ApiError> {
    let today = gamification::today_wib();
    let since = today - Duration::days(6);
    let selected_date = query.date.unwrap_or(today);

    let history_sql = format!(
        "SELECT {} FROM daily_checkins WHERE user_id = $1 AND checkin_date >= $2 ORDER BY checkin_date DESC",
        DAILY_CHECKIN_SELECT
    );
    let history = sqlx::query_as::<_, DailyCheckin>(&history_sql)
        .bind(auth.user_id)
        .bind(since)
        .fetch_all(&state.db)
        .await
        .map_err(internal_error)?;

    let mut selected_row = history
        .iter()
        .find(|row| row.checkin_date == selected_date)
        .cloned();

    if selected_row.is_none() && query.date.is_some() {
        let single_sql = format!(
            "SELECT {} FROM daily_checkins WHERE user_id = $1 AND checkin_date = $2",
            DAILY_CHECKIN_SELECT
        );
        selected_row = sqlx::query_as::<_, DailyCheckin>(&single_sql)
            .bind(auth.user_id)
            .bind(selected_date)
            .fetch_optional(&state.db)
            .await
            .map_err(internal_error)?;
    }

    Ok(Json(HealthSummaryResponse {
        today: selected_row,
        selected_date,
        history,
    }))
}

pub async fn upsert_health_checkin(
    auth: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<UpsertHealthPayload>,
) -> Result<Json<DailyCheckin>, ApiError> {
    let checkin_date = payload.checkin_date.unwrap_or_else(gamification::today_wib);
    let sleep_hours = payload.sleep_hours.map(|v| v.clamp(0.0, 24.0));
    let steps = payload.steps.map(|v| v.max(0));
    let workout_minutes = payload.workout_minutes.map(|v| v.max(0));
    let mood_score = payload.mood_score.map(|v| v.clamp(1, 5));
    let energy_score = payload.energy_score.map(|v| v.clamp(1, 5));
    let youtube_minutes = payload.youtube_minutes.map(|v| v.max(0));
    let heart_rate_avg = payload.heart_rate_avg.filter(|&hr| hr > 0);

    let sleep_bedtime = clean_short_str(payload.sleep_bedtime, 16);
    let sleep_waketime = clean_short_str(payload.sleep_waketime, 16);
    let sleep_deep_min = payload.sleep_deep_min.map(|v| v.max(0));
    let sleep_light_min = payload.sleep_light_min.map(|v| v.max(0));
    let sleep_rem_min = payload.sleep_rem_min.map(|v| v.max(0));
    let sleep_awake_min = payload.sleep_awake_min.map(|v| v.max(0));
    let sleep_stages = payload.sleep_stages.filter(|v| v.is_array());

    let hr_min = payload.hr_min.filter(|&v| v > 0);
    let hr_max = payload.hr_max.filter(|&v| v > 0);
    let hr_resting = payload.hr_resting.filter(|&v| v > 0);
    let hr_last = payload.hr_last.filter(|&v| v > 0);
    let hr_last_time = clean_short_str(payload.hr_last_time, 16);
    let hr_samples = payload.hr_samples.filter(|v| v.is_array());

    let calories_kcal = payload.calories_kcal.map(|v| v.max(0));
    let distance_km = payload.distance_km.map(|v| v.max(0.0));
    let spo2_avg = payload.spo2_avg.map(|v| v.clamp(0.0, 100.0)).filter(|&v| v > 0.0);
    let spo2_min = payload.spo2_min.map(|v| v.clamp(0.0, 100.0)).filter(|&v| v > 0.0);
    let weight_kg = payload.weight_kg.filter(|&v| v > 0.0 && v < 500.0);
    let body_temp_c = payload.body_temp_c.filter(|&v| (30.0..=45.0).contains(&v));

    // Partial upsert: COALESCE mempertahankan data sensor sebelumnya saat hanya sebagian field dikirim.
    let upsert_sql = format!(
        r#"
        INSERT INTO daily_checkins (
            user_id, checkin_date, sleep_hours, steps, workout_minutes,
            mood_score, energy_score, youtube_minutes, heart_rate_avg,
            sleep_bedtime, sleep_waketime, sleep_deep_min, sleep_light_min,
            sleep_rem_min, sleep_awake_min, sleep_stages,
            hr_min, hr_max, hr_resting, hr_last, hr_last_time, hr_samples,
            calories_kcal, distance_km, spo2_avg, spo2_min, weight_kg, body_temp_c
        )
        VALUES (
            $1, $2,
            COALESCE($3::real, 0.0::real),
            COALESCE($4::integer, 0),
            COALESCE($5::integer, 0),
            COALESCE($6::integer, 3),
            COALESCE($7::integer, 3),
            COALESCE($8::integer, 0),
            $9::integer,
            $10, $11, $12, $13,
            $14, $15, $16::jsonb,
            $17, $18, $19, $20, $21, $22::jsonb,
            $23, $24, $25, $26, $27, $28
        )
        ON CONFLICT (user_id, checkin_date) DO UPDATE SET
            sleep_hours = COALESCE($3::real, daily_checkins.sleep_hours),
            steps = COALESCE($4::integer, daily_checkins.steps),
            workout_minutes = COALESCE($5::integer, daily_checkins.workout_minutes),
            mood_score = COALESCE($6::integer, daily_checkins.mood_score),
            energy_score = COALESCE($7::integer, daily_checkins.energy_score),
            youtube_minutes = COALESCE($8::integer, daily_checkins.youtube_minutes),
            heart_rate_avg = COALESCE(EXCLUDED.heart_rate_avg, daily_checkins.heart_rate_avg),
            sleep_bedtime = COALESCE(EXCLUDED.sleep_bedtime, daily_checkins.sleep_bedtime),
            sleep_waketime = COALESCE(EXCLUDED.sleep_waketime, daily_checkins.sleep_waketime),
            sleep_deep_min = COALESCE(EXCLUDED.sleep_deep_min, daily_checkins.sleep_deep_min),
            sleep_light_min = COALESCE(EXCLUDED.sleep_light_min, daily_checkins.sleep_light_min),
            sleep_rem_min = COALESCE(EXCLUDED.sleep_rem_min, daily_checkins.sleep_rem_min),
            sleep_awake_min = COALESCE(EXCLUDED.sleep_awake_min, daily_checkins.sleep_awake_min),
            sleep_stages = COALESCE(EXCLUDED.sleep_stages, daily_checkins.sleep_stages),
            hr_min = COALESCE(EXCLUDED.hr_min, daily_checkins.hr_min),
            hr_max = COALESCE(EXCLUDED.hr_max, daily_checkins.hr_max),
            hr_resting = COALESCE(EXCLUDED.hr_resting, daily_checkins.hr_resting),
            hr_last = COALESCE(EXCLUDED.hr_last, daily_checkins.hr_last),
            hr_last_time = COALESCE(EXCLUDED.hr_last_time, daily_checkins.hr_last_time),
            hr_samples = COALESCE(EXCLUDED.hr_samples, daily_checkins.hr_samples),
            calories_kcal = COALESCE(EXCLUDED.calories_kcal, daily_checkins.calories_kcal),
            distance_km = COALESCE(EXCLUDED.distance_km, daily_checkins.distance_km),
            spo2_avg = COALESCE(EXCLUDED.spo2_avg, daily_checkins.spo2_avg),
            spo2_min = COALESCE(EXCLUDED.spo2_min, daily_checkins.spo2_min),
            weight_kg = COALESCE(EXCLUDED.weight_kg, daily_checkins.weight_kg),
            body_temp_c = COALESCE(EXCLUDED.body_temp_c, daily_checkins.body_temp_c)
        RETURNING {DAILY_CHECKIN_SELECT}
        "#
    );

    let row = sqlx::query_as::<_, DailyCheckin>(&upsert_sql)
        .bind(auth.user_id)
        .bind(checkin_date)
        .bind(sleep_hours)
        .bind(steps)
        .bind(workout_minutes)
        .bind(mood_score)
        .bind(energy_score)
        .bind(youtube_minutes)
        .bind(heart_rate_avg)
        .bind(sleep_bedtime)
        .bind(sleep_waketime)
        .bind(sleep_deep_min)
        .bind(sleep_light_min)
        .bind(sleep_rem_min)
        .bind(sleep_awake_min)
        .bind(sleep_stages)
        .bind(hr_min)
        .bind(hr_max)
        .bind(hr_resting)
        .bind(hr_last)
        .bind(hr_last_time)
        .bind(hr_samples)
        .bind(calories_kcal)
        .bind(distance_km)
        .bind(spo2_avg)
        .bind(spo2_min)
        .bind(weight_kg)
        .bind(body_temp_c)
        .fetch_one(&state.db)
        .await
        .map_err(internal_error)?;

    Ok(Json(row))
}
