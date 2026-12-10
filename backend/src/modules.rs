use axum::{
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use chrono::{NaiveDate, Utc};
use serde::Deserialize;
use serde_json::json;
use uuid::Uuid;

use crate::{
    auth::AuthUser,
    db::AppState,
    gamification,
    handlers::{
        self, internal_error, ApiError,
    },
    models::{
        CalendarRangeQuery, CreateFocusSessionPayload, CreateGoalPayload, CreateNotePayload,
        CreateSchedulePayload, CreateTaskPayload, CreateTransactionPayload, CreateWorkoutPayload,
        FocusSessionItem, GoalItem, NoteItem, ScheduleItem, SyncWorkoutsPayload,
        SyncWorkoutsResponse, TaskItem, TransactionItem, UpdateFocusSessionPayload,
        UpdateGoalPayload, UpdateNotePayload, UpdateSchedulePayload, UpdateTaskPayload,
        UpdateTransactionPayload, UpdateWorkoutPayload, WorkoutLogItem,
    },
};

#[derive(Debug, Deserialize)]
pub struct TransactionFilterQuery {
    pub month: Option<String>,
}

// --- TASKS (+10 XP saat selesai) ---

pub async fn list_tasks(
    auth: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Vec<TaskItem>>, ApiError> {
    let items = sqlx::query_as::<_, TaskItem>(
        r#"
        SELECT id, user_id, title, description, due_date, priority, is_completed, completed_at, created_at
        FROM tasks
        WHERE user_id = $1
        ORDER BY is_completed ASC, due_date ASC NULLS LAST, created_at DESC
        "#,
    )
    .bind(auth.user_id)
    .fetch_all(&state.db)
    .await
    .map_err(internal_error)?;

    Ok(Json(items))
}

pub async fn create_task(
    auth: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<CreateTaskPayload>,
) -> Result<(StatusCode, Json<TaskItem>), ApiError> {
    let title = payload.title.trim();
    if title.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Judul tugas tidak boleh kosong" })),
        ));
    }

    let description = payload.description.unwrap_or_default().trim().to_string();
    let priority = match payload.priority.as_deref().map(str::trim) {
        Some("low") | Some("medium") | Some("high") => payload.priority.unwrap(),
        _ => "medium".to_string(),
    };

    let item = sqlx::query_as::<_, TaskItem>(
        r#"
        INSERT INTO tasks (user_id, title, description, due_date, priority)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id, user_id, title, description, due_date, priority, is_completed, completed_at, created_at
        "#,
    )
    .bind(auth.user_id)
    .bind(title)
    .bind(&description)
    .bind(payload.due_date)
    .bind(&priority)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    Ok((StatusCode::CREATED, Json(item)))
}

pub async fn update_task(
    auth: AuthUser,
    State(state): State<AppState>,
    Path(task_id): Path<Uuid>,
    Json(payload): Json<UpdateTaskPayload>,
) -> Result<Json<TaskItem>, ApiError> {
    let existing = sqlx::query_as::<_, TaskItem>(
        r#"
        SELECT id, user_id, title, description, due_date, priority, is_completed, completed_at, created_at
        FROM tasks
        WHERE id = $1 AND user_id = $2
        "#,
    )
    .bind(task_id)
    .bind(auth.user_id)
    .fetch_optional(&state.db)
    .await
    .map_err(internal_error)?;

    let Some(existing) = existing else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Tugas tidak ditemukan" })),
        ));
    };

    let title = payload
        .title
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or(existing.title);
    let description = payload
        .description
        .map(|s| s.trim().to_string())
        .unwrap_or(existing.description);
    let due_date = if payload.clear_due_date.unwrap_or(false) {
        None
    } else {
        payload.due_date.or(existing.due_date)
    };
    let priority = match payload.priority.as_deref().map(str::trim) {
        Some("low") => "low".to_string(),
        Some("medium") => "medium".to_string(),
        Some("high") => "high".to_string(),
        _ => existing.priority,
    };

    let next_completed = payload.is_completed.unwrap_or(existing.is_completed);
    let completed_at = match (existing.is_completed, next_completed) {
        (false, true) => Some(Utc::now()),
        (true, false) => None,
        _ => existing.completed_at,
    };

    let updated = sqlx::query_as::<_, TaskItem>(
        r#"
        UPDATE tasks
        SET title = $1,
            description = $2,
            due_date = $3,
            priority = $4,
            is_completed = $5,
            completed_at = $6
        WHERE id = $7 AND user_id = $8
        RETURNING id, user_id, title, description, due_date, priority, is_completed, completed_at, created_at
        "#,
    )
    .bind(&title)
    .bind(&description)
    .bind(due_date)
    .bind(&priority)
    .bind(next_completed)
    .bind(completed_at)
    .bind(task_id)
    .bind(auth.user_id)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    if existing.is_completed != next_completed {
        let xp_delta = if next_completed { 10 } else { -10 };
        gamification::apply_xp_and_streak(&state.db, auth.user_id, "task", xp_delta)
            .await
            .map_err(internal_error)?;
    }

    Ok(Json(updated))
}

pub async fn delete_task(
    auth: AuthUser,
    State(state): State<AppState>,
    Path(task_id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let result = sqlx::query("DELETE FROM tasks WHERE id = $1 AND user_id = $2")
        .bind(task_id)
        .bind(auth.user_id)
        .execute(&state.db)
        .await
        .map_err(internal_error)?;

    if result.rows_affected() == 0 {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Tugas tidak ditemukan" })),
        ));
    }

    Ok(StatusCode::NO_CONTENT)
}

// --- GOALS ---

pub async fn list_goals(
    auth: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Vec<GoalItem>>, ApiError> {
    let items = sqlx::query_as::<_, GoalItem>(
        r#"
        SELECT id, user_id, title, category, target_value, current_value, unit, deadline, created_at
        FROM goals
        WHERE user_id = $1
        ORDER BY deadline ASC NULLS LAST, created_at DESC
        "#,
    )
    .bind(auth.user_id)
    .fetch_all(&state.db)
    .await
    .map_err(internal_error)?;

    Ok(Json(items))
}

pub async fn create_goal(
    auth: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<CreateGoalPayload>,
) -> Result<(StatusCode, Json<GoalItem>), ApiError> {
    let title = payload.title.trim();
    if title.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Judul target tidak boleh kosong" })),
        ));
    }

    let category = payload
        .category
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("Umum");
    let target_value = payload.target_value.unwrap_or(100).max(1);
    let current_value = payload.current_value.unwrap_or(0).max(0);
    let unit = payload
        .unit
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("%");

    let item = sqlx::query_as::<_, GoalItem>(
        r#"
        INSERT INTO goals (user_id, title, category, target_value, current_value, unit, deadline)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING id, user_id, title, category, target_value, current_value, unit, deadline, created_at
        "#,
    )
    .bind(auth.user_id)
    .bind(title)
    .bind(category)
    .bind(target_value)
    .bind(current_value)
    .bind(unit)
    .bind(payload.deadline)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    Ok((StatusCode::CREATED, Json(item)))
}

pub async fn update_goal(
    auth: AuthUser,
    State(state): State<AppState>,
    Path(goal_id): Path<Uuid>,
    Json(payload): Json<UpdateGoalPayload>,
) -> Result<Json<GoalItem>, ApiError> {
    let existing = sqlx::query_as::<_, GoalItem>(
        "SELECT id, user_id, title, category, target_value, current_value, unit, deadline, created_at FROM goals WHERE id = $1 AND user_id = $2",
    )
    .bind(goal_id)
    .bind(auth.user_id)
    .fetch_optional(&state.db)
    .await
    .map_err(internal_error)?;

    let Some(existing) = existing else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Target tidak ditemukan" })),
        ));
    };

    let title = payload
        .title
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or(existing.title);
    let category = payload
        .category
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or(existing.category);
    let target_value = payload.target_value.unwrap_or(existing.target_value).max(1);
    let current_value = payload.current_value.unwrap_or(existing.current_value).max(0);
    let unit = payload
        .unit
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or(existing.unit);
    let deadline = payload.deadline.or(existing.deadline);

    let updated = sqlx::query_as::<_, GoalItem>(
        r#"
        UPDATE goals
        SET title = $1, category = $2, target_value = $3, current_value = $4, unit = $5, deadline = $6
        WHERE id = $7 AND user_id = $8
        RETURNING id, user_id, title, category, target_value, current_value, unit, deadline, created_at
        "#,
    )
    .bind(&title)
    .bind(&category)
    .bind(target_value)
    .bind(current_value)
    .bind(&unit)
    .bind(deadline)
    .bind(goal_id)
    .bind(auth.user_id)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    Ok(Json(updated))
}

pub async fn delete_goal(
    auth: AuthUser,
    State(state): State<AppState>,
    Path(goal_id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let result = sqlx::query("DELETE FROM goals WHERE id = $1 AND user_id = $2")
        .bind(goal_id)
        .bind(auth.user_id)
        .execute(&state.db)
        .await
        .map_err(internal_error)?;

    if result.rows_affected() == 0 {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Target tidak ditemukan" })),
        ));
    }

    Ok(StatusCode::NO_CONTENT)
}

// --- SCHEDULES ---

pub async fn list_schedules(
    auth: AuthUser,
    State(state): State<AppState>,
    Query(query): Query<CalendarRangeQuery>,
) -> Result<Json<Vec<ScheduleItem>>, ApiError> {
    let items = sqlx::query_as::<_, ScheduleItem>(
        r#"
        SELECT
            id, user_id, title, event_date, start_time, end_time, location_or_note,
            google_event_id, (google_event_id IS NOT NULL) AS google_synced, created_at
        FROM schedules
        WHERE user_id = $1
          AND ($2::date IS NULL OR event_date >= $2)
          AND ($3::date IS NULL OR event_date <= $3)
        ORDER BY event_date ASC, start_time ASC NULLS LAST
        "#,
    )
    .bind(auth.user_id)
    .bind(query.start)
    .bind(query.end)
    .fetch_all(&state.db)
    .await
    .map_err(internal_error)?;

    Ok(Json(items))
}

pub async fn create_schedule(
    auth: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<CreateSchedulePayload>,
) -> Result<(StatusCode, Json<ScheduleItem>), ApiError> {
    let title = payload.title.trim();
    if title.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Judul jadwal tidak boleh kosong" })),
        ));
    }

    let start_time = payload.start_time.map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
    let end_time = payload.end_time.map(|s| s.trim().to_string()).filter(|s| !s.is_empty());
    let location_or_note = payload.location_or_note.unwrap_or_default().trim().to_string();

    let mut item = sqlx::query_as::<_, ScheduleItem>(
        r#"
        INSERT INTO schedules (user_id, title, event_date, start_time, end_time, location_or_note)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING
            id, user_id, title, event_date, start_time, end_time, location_or_note,
            google_event_id, FALSE AS google_synced, created_at
        "#,
    )
    .bind(auth.user_id)
    .bind(title)
    .bind(payload.event_date)
    .bind(&start_time)
    .bind(&end_time)
    .bind(&location_or_note)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    if let Some(google_event_id) = handlers::create_google_calendar_event(
        &state,
        auth.user_id,
        &item.title,
        item.event_date,
        item.start_time.as_deref(),
        item.end_time.as_deref(),
        &item.location_or_note,
    )
    .await
    {
        if let Ok(synced_item) = sqlx::query_as::<_, ScheduleItem>(
            r#"
            UPDATE schedules
            SET google_event_id = $1
            WHERE id = $2 AND user_id = $3
            RETURNING
                id, user_id, title, event_date, start_time, end_time, location_or_note,
                google_event_id, TRUE AS google_synced, created_at
            "#,
        )
        .bind(&google_event_id)
        .bind(item.id)
        .bind(auth.user_id)
        .fetch_one(&state.db)
        .await
        {
            item = synced_item;
        }
    }

    Ok((StatusCode::CREATED, Json(item)))
}

pub async fn update_schedule(
    auth: AuthUser,
    State(state): State<AppState>,
    Path(schedule_id): Path<Uuid>,
    Json(payload): Json<UpdateSchedulePayload>,
) -> Result<Json<ScheduleItem>, ApiError> {
    let existing = sqlx::query_as::<_, ScheduleItem>(
        r#"
        SELECT
            id, user_id, title, event_date, start_time, end_time, location_or_note,
            google_event_id, (google_event_id IS NOT NULL) AS google_synced, created_at
        FROM schedules
        WHERE id = $1 AND user_id = $2
        "#,
    )
    .bind(schedule_id)
    .bind(auth.user_id)
    .fetch_optional(&state.db)
    .await
    .map_err(internal_error)?;

    let Some(existing) = existing else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Jadwal tidak ditemukan" })),
        ));
    };

    let title = payload
        .title
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or(existing.title);
    let event_date = payload.event_date.unwrap_or(existing.event_date);
    let start_time = payload.start_time.or(existing.start_time);
    let end_time = payload.end_time.or(existing.end_time);
    let location_or_note = payload
        .location_or_note
        .map(|s| s.trim().to_string())
        .unwrap_or(existing.location_or_note);

    let updated = sqlx::query_as::<_, ScheduleItem>(
        r#"
        UPDATE schedules
        SET title = $1, event_date = $2, start_time = $3, end_time = $4, location_or_note = $5
        WHERE id = $6 AND user_id = $7
        RETURNING
            id, user_id, title, event_date, start_time, end_time, location_or_note,
            google_event_id, (google_event_id IS NOT NULL) AS google_synced, created_at
        "#,
    )
    .bind(&title)
    .bind(event_date)
    .bind(&start_time)
    .bind(&end_time)
    .bind(&location_or_note)
    .bind(schedule_id)
    .bind(auth.user_id)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    if let Some(ref google_event_id) = updated.google_event_id {
        handlers::update_google_calendar_event(
            &state,
            auth.user_id,
            google_event_id,
            &updated.title,
            updated.event_date,
            updated.start_time.as_deref(),
            updated.end_time.as_deref(),
            &updated.location_or_note,
        )
        .await;
    }

    Ok(Json(updated))
}

pub async fn delete_schedule(
    auth: AuthUser,
    State(state): State<AppState>,
    Path(schedule_id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let deleted: Option<(Option<String>,)> = sqlx::query_as(
        "DELETE FROM schedules WHERE id = $1 AND user_id = $2 RETURNING google_event_id",
    )
    .bind(schedule_id)
    .bind(auth.user_id)
    .fetch_optional(&state.db)
    .await
    .map_err(internal_error)?;

    let Some((google_event_id,)) = deleted else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Jadwal tidak ditemukan" })),
        ));
    };

    if let Some(gid) = google_event_id {
        handlers::delete_google_calendar_event(&state, auth.user_id, &gid).await;
    }

    Ok(StatusCode::NO_CONTENT)
}

// --- NOTES ---

pub async fn list_notes(
    auth: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Vec<NoteItem>>, ApiError> {
    let items = sqlx::query_as::<_, NoteItem>(
        r#"
        SELECT id, user_id, title, content, tag, is_pinned, updated_at, created_at
        FROM notes
        WHERE user_id = $1
        ORDER BY is_pinned DESC, updated_at DESC
        "#,
    )
    .bind(auth.user_id)
    .fetch_all(&state.db)
    .await
    .map_err(internal_error)?;

    Ok(Json(items))
}

pub async fn create_note(
    auth: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<CreateNotePayload>,
) -> Result<(StatusCode, Json<NoteItem>), ApiError> {
    let title = payload.title.trim();
    let content = payload.content.unwrap_or_default().trim().to_string();
    if title.is_empty() && content.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Judul atau isi catatan wajib diisi" })),
        ));
    }

    let final_title = if title.is_empty() { "Catatan cepat" } else { title };
    let tag = payload
        .tag
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("Umum");
    let is_pinned = payload.is_pinned.unwrap_or(false);

    let item = sqlx::query_as::<_, NoteItem>(
        r#"
        INSERT INTO notes (user_id, title, content, tag, is_pinned)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id, user_id, title, content, tag, is_pinned, updated_at, created_at
        "#,
    )
    .bind(auth.user_id)
    .bind(final_title)
    .bind(&content)
    .bind(tag)
    .bind(is_pinned)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    Ok((StatusCode::CREATED, Json(item)))
}

pub async fn update_note(
    auth: AuthUser,
    State(state): State<AppState>,
    Path(note_id): Path<Uuid>,
    Json(payload): Json<UpdateNotePayload>,
) -> Result<Json<NoteItem>, ApiError> {
    let existing = sqlx::query_as::<_, NoteItem>(
        "SELECT id, user_id, title, content, tag, is_pinned, updated_at, created_at FROM notes WHERE id = $1 AND user_id = $2",
    )
    .bind(note_id)
    .bind(auth.user_id)
    .fetch_optional(&state.db)
    .await
    .map_err(internal_error)?;

    let Some(existing) = existing else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Catatan tidak ditemukan" })),
        ));
    };

    let title = payload
        .title
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or(existing.title);
    let content = payload
        .content
        .map(|s| s.trim().to_string())
        .unwrap_or(existing.content);
    let tag = payload
        .tag
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or(existing.tag);
    let is_pinned = payload.is_pinned.unwrap_or(existing.is_pinned);

    let updated = sqlx::query_as::<_, NoteItem>(
        r#"
        UPDATE notes
        SET title = $1, content = $2, tag = $3, is_pinned = $4, updated_at = NOW()
        WHERE id = $5 AND user_id = $6
        RETURNING id, user_id, title, content, tag, is_pinned, updated_at, created_at
        "#,
    )
    .bind(&title)
    .bind(&content)
    .bind(&tag)
    .bind(is_pinned)
    .bind(note_id)
    .bind(auth.user_id)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    Ok(Json(updated))
}

pub async fn delete_note(
    auth: AuthUser,
    State(state): State<AppState>,
    Path(note_id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let result = sqlx::query("DELETE FROM notes WHERE id = $1 AND user_id = $2")
        .bind(note_id)
        .bind(auth.user_id)
        .execute(&state.db)
        .await
        .map_err(internal_error)?;

    if result.rows_affected() == 0 {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Catatan tidak ditemukan" })),
        ));
    }

    Ok(StatusCode::NO_CONTENT)
}

// --- TRANSACTIONS ---

pub async fn list_transactions(
    auth: AuthUser,
    State(state): State<AppState>,
    Query(query): Query<TransactionFilterQuery>,
) -> Result<Json<Vec<TransactionItem>>, ApiError> {
    let items = sqlx::query_as::<_, TransactionItem>(
        r#"
        SELECT id, user_id, tx_type, amount, category, note, tx_date, created_at
        FROM transactions
        WHERE user_id = $1
          AND ($2::text IS NULL OR TO_CHAR(tx_date, 'YYYY-MM') = $2)
        ORDER BY tx_date DESC, created_at DESC
        "#,
    )
    .bind(auth.user_id)
    .bind(query.month)
    .fetch_all(&state.db)
    .await
    .map_err(internal_error)?;

    Ok(Json(items))
}

pub async fn create_transaction(
    auth: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<CreateTransactionPayload>,
) -> Result<(StatusCode, Json<TransactionItem>), ApiError> {
    let tx_type = payload.tx_type.trim().to_lowercase();
    if tx_type != "income" && tx_type != "expense" {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "tx_type harus 'income' atau 'expense'" })),
        ));
    }

    if payload.amount < 0 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Nominal transaksi tidak boleh negatif" })),
        ));
    }

    let category = payload
        .category
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("Lainnya");
    let note = payload.note.unwrap_or_default().trim().to_string();
    let tx_date = payload.tx_date.unwrap_or_else(gamification::today_wib);

    let item = sqlx::query_as::<_, TransactionItem>(
        r#"
        INSERT INTO transactions (user_id, tx_type, amount, category, note, tx_date)
        VALUES ($1, $2, $3, $4, $5, $6)
        RETURNING id, user_id, tx_type, amount, category, note, tx_date, created_at
        "#,
    )
    .bind(auth.user_id)
    .bind(&tx_type)
    .bind(payload.amount)
    .bind(category)
    .bind(&note)
    .bind(tx_date)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    Ok((StatusCode::CREATED, Json(item)))
}

pub async fn update_transaction(
    auth: AuthUser,
    State(state): State<AppState>,
    Path(tx_id): Path<Uuid>,
    Json(payload): Json<UpdateTransactionPayload>,
) -> Result<Json<TransactionItem>, ApiError> {
    let existing = sqlx::query_as::<_, TransactionItem>(
        "SELECT id, user_id, tx_type, amount, category, note, tx_date, created_at FROM transactions WHERE id = $1 AND user_id = $2",
    )
    .bind(tx_id)
    .bind(auth.user_id)
    .fetch_optional(&state.db)
    .await
    .map_err(internal_error)?;

    let Some(existing) = existing else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Transaksi tidak ditemukan" })),
        ));
    };

    let tx_type = match payload.tx_type.as_deref().map(str::trim) {
        Some("income") => "income".to_string(),
        Some("expense") => "expense".to_string(),
        Some(_) => {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(json!({ "error": "tx_type harus 'income' atau 'expense'" })),
            ))
        }
        None => existing.tx_type,
    };

    let amount = payload.amount.unwrap_or(existing.amount);
    if amount < 0 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Nominal transaksi tidak boleh negatif" })),
        ));
    }

    let category = payload
        .category
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or(existing.category);
    let note = payload
        .note
        .map(|s| s.trim().to_string())
        .unwrap_or(existing.note);
    let tx_date = payload.tx_date.unwrap_or(existing.tx_date);

    let updated = sqlx::query_as::<_, TransactionItem>(
        r#"
        UPDATE transactions
        SET tx_type = $1, amount = $2, category = $3, note = $4, tx_date = $5
        WHERE id = $6 AND user_id = $7
        RETURNING id, user_id, tx_type, amount, category, note, tx_date, created_at
        "#,
    )
    .bind(&tx_type)
    .bind(amount)
    .bind(&category)
    .bind(&note)
    .bind(tx_date)
    .bind(tx_id)
    .bind(auth.user_id)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    Ok(Json(updated))
}

pub async fn delete_transaction(
    auth: AuthUser,
    State(state): State<AppState>,
    Path(tx_id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let result = sqlx::query("DELETE FROM transactions WHERE id = $1 AND user_id = $2")
        .bind(tx_id)
        .bind(auth.user_id)
        .execute(&state.db)
        .await
        .map_err(internal_error)?;

    if result.rows_affected() == 0 {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Transaksi tidak ditemukan" })),
        ));
    }

    Ok(StatusCode::NO_CONTENT)
}

// --- FOCUS SESSIONS (+15 XP saat dibuat) ---

pub async fn list_focus_sessions(
    auth: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Vec<FocusSessionItem>>, ApiError> {
    let items = sqlx::query_as::<_, FocusSessionItem>(
        r#"
        SELECT id, user_id, topic, category, duration_minutes, completed_at
        FROM focus_sessions
        WHERE user_id = $1
        ORDER BY completed_at DESC
        "#,
    )
    .bind(auth.user_id)
    .fetch_all(&state.db)
    .await
    .map_err(internal_error)?;

    Ok(Json(items))
}

pub async fn create_focus_session(
    auth: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<CreateFocusSessionPayload>,
) -> Result<(StatusCode, Json<FocusSessionItem>), ApiError> {
    let topic = payload.topic.trim();
    if topic.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Topik sesi fokus tidak boleh kosong" })),
        ));
    }

    if payload.duration_minutes <= 0 {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Durasi fokus harus lebih dari 0 menit" })),
        ));
    }

    let category = payload
        .category
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("general");
    let completed_at = payload.completed_at.unwrap_or_else(Utc::now);

    let item = sqlx::query_as::<_, FocusSessionItem>(
        r#"
        INSERT INTO focus_sessions (user_id, topic, category, duration_minutes, completed_at)
        VALUES ($1, $2, $3, $4, $5)
        RETURNING id, user_id, topic, category, duration_minutes, completed_at
        "#,
    )
    .bind(auth.user_id)
    .bind(topic)
    .bind(category)
    .bind(payload.duration_minutes)
    .bind(completed_at)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    gamification::apply_xp_and_streak(&state.db, auth.user_id, "focus_session", 15)
        .await
        .map_err(internal_error)?;

    Ok((StatusCode::CREATED, Json(item)))
}

pub async fn update_focus_session(
    auth: AuthUser,
    State(state): State<AppState>,
    Path(session_id): Path<Uuid>,
    Json(payload): Json<UpdateFocusSessionPayload>,
) -> Result<Json<FocusSessionItem>, ApiError> {
    let existing = sqlx::query_as::<_, FocusSessionItem>(
        "SELECT id, user_id, topic, category, duration_minutes, completed_at FROM focus_sessions WHERE id = $1 AND user_id = $2",
    )
    .bind(session_id)
    .bind(auth.user_id)
    .fetch_optional(&state.db)
    .await
    .map_err(internal_error)?;

    let Some(existing) = existing else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Sesi fokus tidak ditemukan" })),
        ));
    };

    let topic = payload
        .topic
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or(existing.topic);
    let category = payload
        .category
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or(existing.category);
    let duration_minutes = payload
        .duration_minutes
        .unwrap_or(existing.duration_minutes)
        .max(1);

    let updated = sqlx::query_as::<_, FocusSessionItem>(
        r#"
        UPDATE focus_sessions
        SET topic = $1, category = $2, duration_minutes = $3
        WHERE id = $4 AND user_id = $5
        RETURNING id, user_id, topic, category, duration_minutes, completed_at
        "#,
    )
    .bind(&topic)
    .bind(&category)
    .bind(duration_minutes)
    .bind(session_id)
    .bind(auth.user_id)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    Ok(Json(updated))
}

pub async fn delete_focus_session(
    auth: AuthUser,
    State(state): State<AppState>,
    Path(session_id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let result = sqlx::query("DELETE FROM focus_sessions WHERE id = $1 AND user_id = $2")
        .bind(session_id)
        .bind(auth.user_id)
        .execute(&state.db)
        .await
        .map_err(internal_error)?;

    if result.rows_affected() == 0 {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Sesi fokus tidak ditemukan" })),
        ));
    }

    Ok(StatusCode::NO_CONTENT)
}

// --- WORKOUTS (+20 XP saat dicatat) ---

pub async fn list_workouts(
    auth: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<Vec<WorkoutLogItem>>, ApiError> {
    let items = sqlx::query_as::<_, WorkoutLogItem>(
        r#"
        SELECT id, user_id, external_id, workout_type, duration_minutes, calories, source, workout_date, note, created_at
        FROM workout_logs
        WHERE user_id = $1
        ORDER BY workout_date DESC, created_at DESC
        "#,
    )
    .bind(auth.user_id)
    .fetch_all(&state.db)
    .await
    .map_err(internal_error)?;

    Ok(Json(items))
}

pub async fn create_workout(
    auth: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<CreateWorkoutPayload>,
) -> Result<(StatusCode, Json<WorkoutLogItem>), ApiError> {
    let workout_type = payload.workout_type.trim();
    if workout_type.is_empty() {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Jenis workout tidak boleh kosong" })),
        ));
    }

    let duration_minutes = payload.duration_minutes.unwrap_or(0).max(0);
    let calories = payload.calories.unwrap_or(0).max(0);
    let source = payload
        .source
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("manual");
    let workout_date: NaiveDate = payload.workout_date.unwrap_or_else(gamification::today_wib);
    let note = payload.note.unwrap_or_default().trim().to_string();

    let item = sqlx::query_as::<_, WorkoutLogItem>(
        r#"
        INSERT INTO workout_logs (user_id, workout_type, duration_minutes, calories, source, workout_date, note)
        VALUES ($1, $2, $3, $4, $5, $6, $7)
        RETURNING id, user_id, external_id, workout_type, duration_minutes, calories, source, workout_date, note, created_at
        "#,
    )
    .bind(auth.user_id)
    .bind(workout_type)
    .bind(duration_minutes)
    .bind(calories)
    .bind(source)
    .bind(workout_date)
    .bind(&note)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    gamification::apply_xp_and_streak(&state.db, auth.user_id, "workout", 20)
        .await
        .map_err(internal_error)?;

    Ok((StatusCode::CREATED, Json(item)))
}

pub async fn sync_workouts(
    auth: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<SyncWorkoutsPayload>,
) -> Result<Json<SyncWorkoutsResponse>, ApiError> {
    let items = match payload {
        SyncWorkoutsPayload::List(list) => list,
        SyncWorkoutsPayload::Wrapped { workouts } => workouts,
    };

    let mut inserted_workouts = Vec::new();
    let mut skipped_count = 0usize;

    for raw in items {
        let external_id = raw.external_id.trim();
        let workout_type = raw.workout_type.trim();
        if external_id.is_empty() || workout_type.is_empty() {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(json!({ "error": "external_id dan workout_type wajib diisi saat sinkronisasi" })),
            ));
        }

        let duration_minutes = raw.duration_minutes.unwrap_or(0).max(0);
        let calories = raw.calories.unwrap_or(0).max(0);
        let source = raw
            .source
            .as_deref()
            .map(str::trim)
            .filter(|s| !s.is_empty())
            .unwrap_or("health_connect");
        let workout_date = raw.workout_date.unwrap_or_else(gamification::today_wib);
        let note = raw.note.unwrap_or_default().trim().to_string();

        // Klausa WHERE di ON CONFLICT wajib menyamai partial unique index agar PostgreSQL bisa melakukan dedup.
        let inserted = sqlx::query_as::<_, WorkoutLogItem>(
            r#"
            INSERT INTO workout_logs (user_id, external_id, workout_type, duration_minutes, calories, source, workout_date, note)
            VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
            ON CONFLICT (user_id, external_id) WHERE external_id IS NOT NULL DO NOTHING
            RETURNING id, user_id, external_id, workout_type, duration_minutes, calories, source, workout_date, note, created_at
            "#,
        )
        .bind(auth.user_id)
        .bind(external_id)
        .bind(workout_type)
        .bind(duration_minutes)
        .bind(calories)
        .bind(source)
        .bind(workout_date)
        .bind(&note)
        .fetch_optional(&state.db)
        .await
        .map_err(internal_error)?;

        match inserted {
            Some(row) => inserted_workouts.push(row),
            None => skipped_count += 1,
        }
    }

    let xp_earned = (inserted_workouts.len() as i32) * 20;
    if xp_earned > 0 {
        gamification::apply_xp_and_streak(&state.db, auth.user_id, "workout_sync", xp_earned)
            .await
            .map_err(internal_error)?;
    }

    Ok(Json(SyncWorkoutsResponse {
        inserted_count: inserted_workouts.len(),
        skipped_count,
        xp_earned,
        workouts: inserted_workouts,
    }))
}

pub async fn update_workout(
    auth: AuthUser,
    State(state): State<AppState>,
    Path(workout_id): Path<Uuid>,
    Json(payload): Json<UpdateWorkoutPayload>,
) -> Result<Json<WorkoutLogItem>, ApiError> {
    let existing = sqlx::query_as::<_, WorkoutLogItem>(
        "SELECT id, user_id, external_id, workout_type, duration_minutes, calories, source, workout_date, note, created_at FROM workout_logs WHERE id = $1 AND user_id = $2",
    )
    .bind(workout_id)
    .bind(auth.user_id)
    .fetch_optional(&state.db)
    .await
    .map_err(internal_error)?;

    let Some(existing) = existing else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Catatan workout tidak ditemukan" })),
        ));
    };

    let workout_type = payload
        .workout_type
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or(existing.workout_type);
    let duration_minutes = payload
        .duration_minutes
        .unwrap_or(existing.duration_minutes)
        .max(0);
    let calories = payload.calories.unwrap_or(existing.calories).max(0);
    let source = payload
        .source
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .unwrap_or(existing.source);
    let workout_date = payload.workout_date.unwrap_or(existing.workout_date);
    let note = payload
        .note
        .map(|s| s.trim().to_string())
        .unwrap_or(existing.note);

    let updated = sqlx::query_as::<_, WorkoutLogItem>(
        r#"
        UPDATE workout_logs
        SET workout_type = $1, duration_minutes = $2, calories = $3, source = $4, workout_date = $5, note = $6
        WHERE id = $7 AND user_id = $8
        RETURNING id, user_id, external_id, workout_type, duration_minutes, calories, source, workout_date, note, created_at
        "#,
    )
    .bind(&workout_type)
    .bind(duration_minutes)
    .bind(calories)
    .bind(&source)
    .bind(workout_date)
    .bind(&note)
    .bind(workout_id)
    .bind(auth.user_id)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    Ok(Json(updated))
}

pub async fn delete_workout(
    auth: AuthUser,
    State(state): State<AppState>,
    Path(workout_id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let result = sqlx::query("DELETE FROM workout_logs WHERE id = $1 AND user_id = $2")
        .bind(workout_id)
        .bind(auth.user_id)
        .execute(&state.db)
        .await
        .map_err(internal_error)?;

    if result.rows_affected() == 0 {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Catatan workout tidak ditemukan" })),
        ));
    }

    Ok(StatusCode::NO_CONTENT)
}
