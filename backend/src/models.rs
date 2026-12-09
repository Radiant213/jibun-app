use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct User {
    pub id: Uuid,
    pub name: String,
    pub email: String,
    pub avatar_url: Option<String>,
    pub total_xp: i32,
    pub current_streak: i32,
    pub longest_streak: i32,
    pub streak_freezes: i32,
    pub last_active_date: Option<NaiveDate>,
    pub created_at: DateTime<Utc>,
}

// Struct internal untuk query login agar password_hash tidak ikut terkirim di response JSON.
#[derive(Debug, sqlx::FromRow)]
pub struct UserRow {
    pub id: Uuid,
    pub name: String,
    pub email: String,
    pub password_hash: Option<String>,
    pub avatar_url: Option<String>,
    pub total_xp: i32,
    pub current_streak: i32,
    pub longest_streak: i32,
    pub streak_freezes: i32,
    pub last_active_date: Option<NaiveDate>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
pub struct RegisterPayload {
    pub name: String,
    pub email: String,
    pub password: String,
}

#[derive(Debug, Deserialize)]
pub struct LoginPayload {
    pub email: String,
    pub password: String,
}

#[derive(Debug, Deserialize)]
pub struct GoogleAuthPayload {
    pub code: String,
}

#[derive(Debug, Deserialize)]
pub struct ForgotPasswordPayload {
    pub email: String,
}

#[derive(Debug, Deserialize)]
pub struct ResetPasswordPayload {
    pub email: String,
    pub otp_code: String,
    pub new_password: String,
}

#[derive(Debug, Serialize)]
pub struct AuthResponse {
    pub token: String,
    pub user: User,
}

#[derive(Debug, Serialize)]
pub struct CalendarEvent {
    pub id: String,
    pub summary: String,
    pub start: String,
    pub end: String,
    pub location: Option<String>,
    pub html_link: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct CalendarTodayResponse {
    pub connected: bool,
    pub events: Vec<CalendarEvent>,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct Habit {
    pub id: Uuid,
    pub user_id: Uuid,
    pub title: String,
    pub category: String,
    pub target_frequency: i32,
    pub created_at: DateTime<Utc>,
    pub completed_today: bool,
}

#[derive(Debug, Deserialize)]
pub struct CreateHabitPayload {
    pub title: String,
    pub category: String,
    pub target_frequency: Option<i32>,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct HabitLog {
    pub id: Uuid,
    pub habit_id: Uuid,
    pub user_id: Uuid,
    pub completed_date: NaiveDate,
    pub note: Option<String>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize, Default)]
pub struct CheckinPayload {
    pub note: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct CheckinResponse {
    pub habit_id: Uuid,
    pub completed_date: NaiveDate,
    pub checked_in: bool,
    pub log: Option<HabitLog>,
    pub total_xp: i32,
    pub current_streak: i32,
    pub longest_streak: i32,
    pub streak_freezes: i32,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct ProtocolItem {
    pub id: Uuid,
    pub user_id: Uuid,
    pub mode: String,
    pub title: String,
    pub is_mandatory: bool,
    pub sort_order: i32,
    pub created_at: DateTime<Utc>,
    pub completed_today: bool,
}

#[derive(Debug, Serialize)]
pub struct ProtocolsResponse {
    pub today_mode: String,
    pub play_unlocked: bool,
    pub mandatory_total: usize,
    pub mandatory_done: usize,
    pub items: Vec<ProtocolItem>,
}

#[derive(Debug, Deserialize)]
pub struct CreateProtocolPayload {
    pub mode: String,
    pub title: String,
    pub is_mandatory: Option<bool>,
    pub sort_order: Option<i32>,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct HomeResetItem {
    pub id: Uuid,
    pub user_id: Uuid,
    pub title: String,
    pub schedule_label: String,
    pub created_at: DateTime<Utc>,
    pub completed_today: bool,
}

#[derive(Debug, Deserialize)]
pub struct CreateHomeResetPayload {
    pub title: String,
    pub schedule_label: Option<String>,
}

#[derive(Debug, Serialize)]
pub struct ToggleStatusResponse {
    pub id: Uuid,
    pub completed_today: bool,
    pub total_xp: i32,
    pub current_streak: i32,
    pub longest_streak: i32,
    pub streak_freezes: i32,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct UrgeLog {
    pub id: Uuid,
    pub user_id: Uuid,
    pub trigger_tag: String,
    pub action_taken: String,
    pub survived: bool,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
pub struct FocusShieldResponse {
    pub id: Uuid,
    pub label: String,
    pub started_at: DateTime<Utc>,
    pub current_days: i64,
    pub best_days: i32,
    pub recent_urges: Vec<UrgeLog>,
}

#[derive(Debug, Deserialize, Default)]
pub struct ResetFocusShieldPayload {
    pub label: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct CreateUrgePayload {
    pub trigger_tag: String,
    pub action_taken: String,
    pub survived: Option<bool>,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct DailyCheckin {
    pub id: Uuid,
    pub user_id: Uuid,
    pub checkin_date: NaiveDate,
    pub sleep_hours: f32,
    pub steps: i32,
    pub workout_minutes: i32,
    pub mood_score: i32,
    pub energy_score: i32,
    pub youtube_minutes: i32,
    pub heart_rate_avg: Option<i32>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
pub struct UpsertHealthPayload {
    pub checkin_date: Option<NaiveDate>,
    pub sleep_hours: Option<f32>,
    pub steps: Option<i32>,
    pub workout_minutes: Option<i32>,
    pub mood_score: Option<i32>,
    pub energy_score: Option<i32>,
    pub youtube_minutes: Option<i32>,
    pub heart_rate_avg: Option<i32>,
}

#[derive(Debug, Serialize)]
pub struct HealthSummaryResponse {
    pub today: Option<DailyCheckin>,
    pub history: Vec<DailyCheckin>,
}
