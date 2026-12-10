mod auth;
mod db;
mod email;
mod gamification;
mod handlers;
mod models;
mod modules;
mod social;
mod wellness;

use axum::{
    extract::DefaultBodyLimit,
    http::{header, HeaderValue, Method},
    routing::{delete, get, patch, post},
    Router,
};
use tower_http::cors::CorsLayer;

#[tokio::main]
async fn main() {
    dotenvy::dotenv().ok();

    let database_url =
        std::env::var("DATABASE_URL").expect("DATABASE_URL harus diisi di file .env");
    let jwt_secret = std::env::var("JWT_SECRET").expect("JWT_SECRET harus diisi di file .env");
    let google_client_id = std::env::var("GOOGLE_CLIENT_ID").unwrap_or_default();
    let google_client_secret = std::env::var("GOOGLE_CLIENT_SECRET").unwrap_or_default();
    let smtp_email = std::env::var("SMTP_EMAIL").unwrap_or_default();
    let smtp_app_password = std::env::var("SMTP_APP_PASSWORD").unwrap_or_default();
    let cors_origin =
        std::env::var("CORS_ORIGIN").unwrap_or_else(|_| "http://localhost:5173".to_string());
    let port = std::env::var("PORT").unwrap_or_else(|_| "8080".to_string());

    let pool = db::init_db(&database_url)
        .await
        .expect("Gagal koneksi atau menjalankan migrasi database");

    let raw_origins: Vec<String> = cors_origin
        .split(',')
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.trim_end_matches('/').to_string())
        .collect();
    let public_origin = raw_origins
        .first()
        .cloned()
        .unwrap_or_else(|| "http://localhost:8080".to_string());

    let state = db::AppState {
        db: pool,
        jwt_secret,
        public_origin,
        google_client_id,
        google_client_secret,
        smtp_email,
        smtp_app_password,
        http: reqwest::Client::new(),
    };

    let allowed_origins: Vec<HeaderValue> = cors_origin
        .split(',')
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .map(|s| s.parse::<HeaderValue>().expect("CORS_ORIGIN tidak valid"))
        .collect();

    let cors = CorsLayer::new()
        .allow_origin(allowed_origins)
        .allow_methods([
            Method::GET,
            Method::POST,
            Method::PUT,
            Method::PATCH,
            Method::DELETE,
            Method::OPTIONS,
        ])
        .allow_headers([header::CONTENT_TYPE, header::AUTHORIZATION]);

    let app = Router::new()
        .route("/api/health", get(handlers::health_check))
        // Auth, Profile & Google Calendar
        .route("/api/auth/register", post(handlers::register))
        .route("/api/auth/login", post(handlers::login))
        .route("/api/auth/google", post(handlers::google_auth))
        .route(
            "/api/auth/google/mobile-start",
            get(handlers::google_mobile_start),
        )
        .route(
            "/api/auth/google/mobile-callback",
            get(handlers::google_mobile_callback),
        )
        .route("/api/auth/forgot-password", post(handlers::forgot_password))
        .route("/api/auth/reset-password", post(handlers::reset_password))
        .route("/api/auth/me", get(handlers::me))
        .route("/api/auth/profile", patch(handlers::update_profile))
        .route("/api/auth/change-password", post(handlers::change_password))
        .route(
            "/api/auth/avatar",
            post(handlers::upload_avatar).layer(DefaultBodyLimit::max(4 * 1024 * 1024)),
        )
        .route("/api/uploads/avatars/:filename", get(handlers::serve_avatar))
        .route("/api/auth/push-token", post(handlers::save_push_token))
        .route("/api/calendar/connect", post(handlers::connect_google_calendar))
        .route("/api/calendar/today", get(handlers::calendar_today))
        .route("/api/calendar/events", get(handlers::calendar_events))
        // Habits
        .route(
            "/api/habits",
            get(handlers::list_habits).post(handlers::create_habit),
        )
        .route("/api/habits/:id", delete(handlers::delete_habit))
        .route("/api/habits/:id/checkin", post(handlers::toggle_checkin))
        // Daily Protocol
        .route(
            "/api/protocols",
            get(wellness::list_protocols).post(wellness::create_protocol),
        )
        .route("/api/protocols/:id", delete(wellness::delete_protocol))
        .route("/api/protocols/:id/toggle", post(wellness::toggle_protocol))
        // Home Reset
        .route(
            "/api/home-resets",
            get(wellness::list_home_resets).post(wellness::create_home_reset),
        )
        .route("/api/home-resets/:id", delete(wellness::delete_home_reset))
        .route(
            "/api/home-resets/:id/toggle",
            post(wellness::toggle_home_reset),
        )
        // Focus Shield (Multi-Tracker)
        .route(
            "/api/focus-shield",
            get(wellness::get_focus_shields).post(wellness::create_focus_shield),
        )
        .route(
            "/api/focus-shield/:id",
            delete(wellness::delete_focus_shield),
        )
        .route(
            "/api/focus-shield/:id/reset",
            post(wellness::reset_focus_shield_by_id),
        )
        .route("/api/focus-shield/urge", post(wellness::log_focus_urge))
        // Health & Daily Check-in
        .route("/api/health/summary", get(wellness::get_health_summary))
        .route("/api/health/checkin", post(wellness::upsert_health_checkin))
        // Tasks, Goals, Schedules, Notes, Transactions, Focus Sessions, Workouts
        .route(
            "/api/tasks",
            get(modules::list_tasks).post(modules::create_task),
        )
        .route(
            "/api/tasks/:id",
            patch(modules::update_task)
                .put(modules::update_task)
                .delete(modules::delete_task),
        )
        .route(
            "/api/goals",
            get(modules::list_goals).post(modules::create_goal),
        )
        .route(
            "/api/goals/:id",
            patch(modules::update_goal)
                .put(modules::update_goal)
                .delete(modules::delete_goal),
        )
        .route(
            "/api/schedules",
            get(modules::list_schedules).post(modules::create_schedule),
        )
        .route(
            "/api/schedules/:id",
            patch(modules::update_schedule)
                .put(modules::update_schedule)
                .delete(modules::delete_schedule),
        )
        .route(
            "/api/notes",
            get(modules::list_notes).post(modules::create_note),
        )
        .route(
            "/api/notes/:id",
            patch(modules::update_note)
                .put(modules::update_note)
                .delete(modules::delete_note),
        )
        .route(
            "/api/transactions",
            get(modules::list_transactions).post(modules::create_transaction),
        )
        .route(
            "/api/transactions/:id",
            patch(modules::update_transaction)
                .put(modules::update_transaction)
                .delete(modules::delete_transaction),
        )
        .route(
            "/api/focus-sessions",
            get(modules::list_focus_sessions).post(modules::create_focus_session),
        )
        .route(
            "/api/focus-sessions/:id",
            patch(modules::update_focus_session)
                .put(modules::update_focus_session)
                .delete(modules::delete_focus_session),
        )
        .route(
            "/api/workouts",
            get(modules::list_workouts).post(modules::create_workout),
        )
        .route("/api/workouts/sync", post(modules::sync_workouts))
        .route(
            "/api/workouts/:id",
            patch(modules::update_workout)
                .put(modules::update_workout)
                .delete(modules::delete_workout),
        )
        // Social
        .route("/api/social/search", get(social::search_users))
        .route("/api/social/friends/request", post(social::request_friend))
        .route(
            "/api/social/friends/:id/accept",
            post(social::accept_friend),
        )
        .route("/api/social/friends/:id", delete(social::delete_friend))
        .route("/api/social/overview", get(social::social_overview))
        .route("/api/social/nudge/:friend_id", post(social::nudge_friend))
        .with_state(state)
        .layer(cors);

    let addr = format!("0.0.0.0:{}", port);
    let listener = tokio::net::TcpListener::bind(&addr)
        .await
        .expect("Gagal bind ke alamat server");

    println!("Jibun backend berjalan di http://localhost:{}", port);
    axum::serve(listener, app)
        .await
        .expect("Server berhenti karena error");
}
