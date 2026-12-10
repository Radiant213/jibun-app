use chrono::{DateTime, NaiveDate, Utc};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use uuid::Uuid;

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct User {
    pub id: Uuid,
    pub name: String,
    pub email: String,
    pub username: Option<String>,
    pub google_email: Option<String>,
    pub google_connected: bool,
    pub avatar_url: Option<String>,
    pub bio: Option<String>,
    pub has_password: bool,
    pub preferences: Value,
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
    pub username: Option<String>,
    pub google_email: Option<String>,
    pub google_connected: bool,
    pub avatar_url: Option<String>,
    pub bio: Option<String>,
    pub has_password: bool,
    pub preferences: Value,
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
pub struct UpdateProfilePayload {
    pub name: Option<String>,
    pub username: Option<String>,
    pub bio: Option<String>,
    pub preferences: Option<Value>,
}

#[derive(Debug, Deserialize)]
pub struct ChangePasswordPayload {
    pub current_password: Option<String>,
    pub new_password: String,
}

#[derive(Debug, Deserialize)]
pub struct PushTokenPayload {
    pub token: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct GoogleAuthPayload {
    pub code: String,
}

#[derive(Debug, Deserialize)]
pub struct GoogleMobileCallbackQuery {
    pub code: Option<String>,
    pub error: Option<String>,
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

#[derive(Debug, Deserialize)]
pub struct CalendarRangeQuery {
    pub start: Option<NaiveDate>,
    pub end: Option<NaiveDate>,
}

#[derive(Debug, Serialize)]
pub struct UnifiedCalendarEvent {
    pub id: String,
    pub source: String,
    pub title: String,
    pub date: NaiveDate,
    pub start_time: Option<String>,
    pub end_time: Option<String>,
    pub start: String,
    pub end: String,
    pub location_or_note: Option<String>,
    pub html_link: Option<String>,
    pub google_synced: bool,
}

#[derive(Debug, Serialize)]
pub struct CalendarEventsResponse {
    pub google_connected: bool,
    pub events: Vec<UnifiedCalendarEvent>,
}

// --- HABITS ---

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

// --- PROTOCOLS & HOME RESET ---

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

// --- FOCUS SHIELD ---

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
pub struct FocusShieldTracker {
    pub id: Uuid,
    pub label: String,
    pub started_at: DateTime<Utc>,
    pub current_days: i64,
    pub best_days: i32,
}

#[derive(Debug, Serialize)]
pub struct FocusShieldListResponse {
    pub trackers: Vec<FocusShieldTracker>,
    pub recent_urges: Vec<UrgeLog>,
}

#[derive(Debug, Deserialize)]
pub struct CreateFocusShieldPayload {
    pub label: String,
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

// --- HEALTH ---

#[derive(Debug, Clone, Serialize, sqlx::FromRow)]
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
    pub sleep_bedtime: Option<String>,
    pub sleep_waketime: Option<String>,
    pub sleep_deep_min: Option<i32>,
    pub sleep_light_min: Option<i32>,
    pub sleep_rem_min: Option<i32>,
    pub sleep_awake_min: Option<i32>,
    pub sleep_stages: Option<Value>,
    pub hr_min: Option<i32>,
    pub hr_max: Option<i32>,
    pub hr_resting: Option<i32>,
    pub hr_last: Option<i32>,
    pub hr_last_time: Option<String>,
    pub hr_samples: Option<Value>,
    pub calories_kcal: Option<i32>,
    pub distance_km: Option<f64>,
    pub spo2_avg: Option<f64>,
    pub spo2_min: Option<f64>,
    pub weight_kg: Option<f64>,
    pub body_temp_c: Option<f64>,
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
    pub sleep_bedtime: Option<String>,
    pub sleep_waketime: Option<String>,
    pub sleep_deep_min: Option<i32>,
    pub sleep_light_min: Option<i32>,
    pub sleep_rem_min: Option<i32>,
    pub sleep_awake_min: Option<i32>,
    pub sleep_stages: Option<Value>,
    pub hr_min: Option<i32>,
    pub hr_max: Option<i32>,
    pub hr_resting: Option<i32>,
    pub hr_last: Option<i32>,
    pub hr_last_time: Option<String>,
    pub hr_samples: Option<Value>,
    pub calories_kcal: Option<i32>,
    pub distance_km: Option<f64>,
    pub spo2_avg: Option<f64>,
    pub spo2_min: Option<f64>,
    pub weight_kg: Option<f64>,
    pub body_temp_c: Option<f64>,
}

#[derive(Debug, Deserialize)]
pub struct HealthSummaryQuery {
    pub date: Option<NaiveDate>,
}

#[derive(Debug, Serialize)]
pub struct HealthSummaryResponse {
    pub today: Option<DailyCheckin>,
    pub selected_date: NaiveDate,
    pub history: Vec<DailyCheckin>,
}

// --- FULL MODULES (TASKS, GOALS, SCHEDULES, NOTES, TRANSACTIONS, FOCUS SESSIONS, WORKOUTS) ---

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct TaskItem {
    pub id: Uuid,
    pub user_id: Uuid,
    pub title: String,
    pub description: String,
    pub due_date: Option<NaiveDate>,
    pub priority: String,
    pub is_completed: bool,
    pub completed_at: Option<DateTime<Utc>>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
pub struct CreateTaskPayload {
    pub title: String,
    pub description: Option<String>,
    pub due_date: Option<NaiveDate>,
    pub priority: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateTaskPayload {
    pub title: Option<String>,
    pub description: Option<String>,
    pub due_date: Option<NaiveDate>,
    pub clear_due_date: Option<bool>,
    pub priority: Option<String>,
    pub is_completed: Option<bool>,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct GoalItem {
    pub id: Uuid,
    pub user_id: Uuid,
    pub title: String,
    pub category: String,
    pub target_value: i32,
    pub current_value: i32,
    pub unit: String,
    pub deadline: Option<NaiveDate>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
pub struct CreateGoalPayload {
    pub title: String,
    pub category: Option<String>,
    pub target_value: Option<i32>,
    pub current_value: Option<i32>,
    pub unit: Option<String>,
    pub deadline: Option<NaiveDate>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateGoalPayload {
    pub title: Option<String>,
    pub category: Option<String>,
    pub target_value: Option<i32>,
    pub current_value: Option<i32>,
    pub unit: Option<String>,
    pub deadline: Option<NaiveDate>,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct ScheduleItem {
    pub id: Uuid,
    pub user_id: Uuid,
    pub title: String,
    pub event_date: NaiveDate,
    pub start_time: Option<String>,
    pub end_time: Option<String>,
    pub location_or_note: String,
    pub google_event_id: Option<String>,
    pub google_synced: bool,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
pub struct CreateSchedulePayload {
    pub title: String,
    pub event_date: NaiveDate,
    pub start_time: Option<String>,
    pub end_time: Option<String>,
    pub location_or_note: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateSchedulePayload {
    pub title: Option<String>,
    pub event_date: Option<NaiveDate>,
    pub start_time: Option<String>,
    pub end_time: Option<String>,
    pub location_or_note: Option<String>,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct NoteItem {
    pub id: Uuid,
    pub user_id: Uuid,
    pub title: String,
    pub content: String,
    pub tag: String,
    pub is_pinned: bool,
    pub updated_at: DateTime<Utc>,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
pub struct CreateNotePayload {
    pub title: String,
    pub content: Option<String>,
    pub tag: Option<String>,
    pub is_pinned: Option<bool>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateNotePayload {
    pub title: Option<String>,
    pub content: Option<String>,
    pub tag: Option<String>,
    pub is_pinned: Option<bool>,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct TransactionItem {
    pub id: Uuid,
    pub user_id: Uuid,
    pub tx_type: String,
    pub amount: i64,
    pub category: String,
    pub note: String,
    pub tx_date: NaiveDate,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
pub struct CreateTransactionPayload {
    pub tx_type: String,
    pub amount: i64,
    pub category: Option<String>,
    pub note: Option<String>,
    pub tx_date: Option<NaiveDate>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateTransactionPayload {
    pub tx_type: Option<String>,
    pub amount: Option<i64>,
    pub category: Option<String>,
    pub note: Option<String>,
    pub tx_date: Option<NaiveDate>,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct FocusSessionItem {
    pub id: Uuid,
    pub user_id: Uuid,
    pub topic: String,
    pub category: String,
    pub duration_minutes: i32,
    pub completed_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
pub struct CreateFocusSessionPayload {
    pub topic: String,
    pub category: Option<String>,
    pub duration_minutes: i32,
    pub completed_at: Option<DateTime<Utc>>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateFocusSessionPayload {
    pub topic: Option<String>,
    pub category: Option<String>,
    pub duration_minutes: Option<i32>,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct WorkoutLogItem {
    pub id: Uuid,
    pub user_id: Uuid,
    pub external_id: Option<String>,
    pub workout_type: String,
    pub duration_minutes: i32,
    pub calories: i32,
    pub source: String,
    pub workout_date: NaiveDate,
    pub note: String,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Deserialize)]
pub struct SyncWorkoutItem {
    pub external_id: String,
    pub workout_type: String,
    pub duration_minutes: Option<i32>,
    pub calories: Option<i32>,
    pub source: Option<String>,
    pub workout_date: Option<NaiveDate>,
    pub note: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(untagged)]
pub enum SyncWorkoutsPayload {
    List(Vec<SyncWorkoutItem>),
    Wrapped { workouts: Vec<SyncWorkoutItem> },
}

#[derive(Debug, Serialize)]
pub struct SyncWorkoutsResponse {
    pub inserted_count: usize,
    pub skipped_count: usize,
    pub xp_earned: i32,
    pub workouts: Vec<WorkoutLogItem>,
}

#[derive(Debug, Deserialize)]
pub struct CreateWorkoutPayload {
    pub workout_type: String,
    pub duration_minutes: Option<i32>,
    pub calories: Option<i32>,
    pub source: Option<String>,
    pub workout_date: Option<NaiveDate>,
    pub note: Option<String>,
}

#[derive(Debug, Deserialize)]
pub struct UpdateWorkoutPayload {
    pub workout_type: Option<String>,
    pub duration_minutes: Option<i32>,
    pub calories: Option<i32>,
    pub source: Option<String>,
    pub workout_date: Option<NaiveDate>,
    pub note: Option<String>,
}

// --- SOCIAL ---

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct PublicUserSummary {
    pub id: Uuid,
    pub name: String,
    pub username: Option<String>,
    pub avatar_url: Option<String>,
    pub bio: Option<String>,
    pub current_streak: i32,
    pub total_xp: i32,
}

#[derive(Debug, Deserialize)]
pub struct FriendRequestPayload {
    pub username: Option<String>,
    pub user_id: Option<Uuid>,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct FriendshipItem {
    pub id: Uuid,
    pub status: String,
    pub created_at: DateTime<Utc>,
    pub friend_id: Uuid,
    pub name: String,
    pub username: Option<String>,
    pub avatar_url: Option<String>,
    pub bio: Option<String>,
    pub current_streak: i32,
    pub total_xp: i32,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct LeaderboardEntry {
    pub user_id: Uuid,
    pub name: String,
    pub username: Option<String>,
    pub avatar_url: Option<String>,
    pub bio: Option<String>,
    pub current_streak: i32,
    pub total_xp: i32,
    pub xp_7d: i64,
    pub is_me: bool,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct NudgeInboxItem {
    pub id: Uuid,
    pub sender_id: Uuid,
    pub sender_name: String,
    pub sender_username: Option<String>,
    pub sender_avatar: Option<String>,
    pub message: String,
    pub is_read: bool,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize, sqlx::FromRow)]
pub struct NudgeRecord {
    pub id: Uuid,
    pub sender_id: Uuid,
    pub receiver_id: Uuid,
    pub message: String,
    pub is_read: bool,
    pub created_at: DateTime<Utc>,
}

#[derive(Debug, Serialize)]
pub struct SocialOverviewResponse {
    pub friends: Vec<FriendshipItem>,
    pub incoming_requests: Vec<FriendshipItem>,
    pub outgoing_requests: Vec<FriendshipItem>,
    pub nudges: Vec<NudgeInboxItem>,
    pub leaderboard: Vec<LeaderboardEntry>,
}
