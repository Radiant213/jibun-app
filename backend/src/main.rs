mod auth;
mod db;
mod email;
mod gamification;
mod handlers;
mod models;
mod wellness;

use axum::{
    http::{header, HeaderValue, Method},
    routing::{delete, get, post},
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

    let state = db::AppState {
        db: pool,
        jwt_secret,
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
        .allow_methods([Method::GET, Method::POST, Method::DELETE, Method::OPTIONS])
        .allow_headers([header::CONTENT_TYPE, header::AUTHORIZATION]);

    let app = Router::new()
        .route("/api/health", get(handlers::health_check))
        // Auth & Google Calendar
        .route("/api/auth/register", post(handlers::register))
        .route("/api/auth/login", post(handlers::login))
        .route("/api/auth/google", post(handlers::google_auth))
        .route("/api/auth/forgot-password", post(handlers::forgot_password))
        .route("/api/auth/reset-password", post(handlers::reset_password))
        .route("/api/auth/me", get(handlers::me))
        .route("/api/calendar/today", get(handlers::calendar_today))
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
        // Focus Shield
        .route("/api/focus-shield", get(wellness::get_focus_shield))
        .route(
            "/api/focus-shield/reset",
            post(wellness::reset_focus_shield),
        )
        .route("/api/focus-shield/urge", post(wellness::log_focus_urge))
        // Health & Daily Check-in
        .route("/api/health/summary", get(wellness::get_health_summary))
        .route("/api/health/checkin", post(wellness::upsert_health_checkin))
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
