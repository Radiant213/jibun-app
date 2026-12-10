use sqlx::{postgres::PgPoolOptions, PgPool};

// Clone memungkinkan AppState dibagikan ke banyak request secara paralel;
// PgPool dan reqwest::Client di dalamnya sudah memakai Arc.
#[derive(Clone)]
pub struct AppState {
    pub db: PgPool,
    pub jwt_secret: String,
    pub public_origin: String,
    pub google_client_id: String,
    pub google_client_secret: String,
    pub smtp_email: String,
    pub smtp_app_password: String,
    pub http: reqwest::Client,
}

pub async fn init_db(database_url: &str) -> Result<PgPool, sqlx::Error> {
    let pool = PgPoolOptions::new()
        .max_connections(5)
        .connect(database_url)
        .await?;

    // Menjalankan file SQL di folder migrations/ otomatis saat server start.
    sqlx::migrate!("./migrations").run(&pool).await?;

    Ok(pool)
}
