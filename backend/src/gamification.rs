use chrono::{Duration, FixedOffset, NaiveDate, Utc};
use sqlx::{FromRow, PgPool};
use uuid::Uuid;

pub fn today_wib() -> NaiveDate {
    let wib = FixedOffset::east_opt(7 * 3600).unwrap();
    Utc::now().with_timezone(&wib).date_naive()
}

pub struct XpStreakResult {
    pub total_xp: i32,
    pub current_streak: i32,
    pub longest_streak: i32,
    pub streak_freezes: i32,
}

#[derive(FromRow)]
struct UserStreakState {
    total_xp: i32,
    current_streak: i32,
    longest_streak: i32,
    streak_freezes: i32,
    last_active_date: Option<NaiveDate>,
}

// Menjalankan update XP + streak dalam satu transaksi database;
// FOR UPDATE mengunci baris user agar dua check-in bersamaan tetap akurat.
pub async fn apply_xp_and_streak(
    pool: &PgPool,
    user_id: Uuid,
    source_type: &str,
    amount: i32,
) -> Result<XpStreakResult, sqlx::Error> {
    let mut tx = pool.begin().await?;
    let today = today_wib();

    let row = sqlx::query_as::<_, UserStreakState>(
        r#"
        SELECT total_xp, current_streak, longest_streak, streak_freezes, last_active_date
        FROM users
        WHERE id = $1
        FOR UPDATE
        "#,
    )
    .bind(user_id)
    .fetch_one(&mut *tx)
    .await?;

    let new_xp = (row.total_xp + amount).max(0);
    let mut current_streak = row.current_streak;
    let mut longest_streak = row.longest_streak;
    let mut streak_freezes = row.streak_freezes;
    let mut last_active_date = row.last_active_date;

    if amount > 0 {
        match row.last_active_date {
            Some(prev) if prev == today => {}
            Some(prev) if prev == today - Duration::days(1) => {
                current_streak += 1;
            }
            Some(prev) if prev == today - Duration::days(2) && streak_freezes > 0 => {
                streak_freezes -= 1;
                current_streak += 1;
            }
            _ => {
                current_streak = 1;
            }
        }
        longest_streak = longest_streak.max(current_streak);
        last_active_date = Some(today);
    }

    sqlx::query(
        r#"
        UPDATE users
        SET total_xp = $1,
            current_streak = $2,
            longest_streak = $3,
            streak_freezes = $4,
            last_active_date = $5
        WHERE id = $6
        "#,
    )
    .bind(new_xp)
    .bind(current_streak)
    .bind(longest_streak)
    .bind(streak_freezes)
    .bind(last_active_date)
    .bind(user_id)
    .execute(&mut *tx)
    .await?;

    sqlx::query("INSERT INTO xp_logs (user_id, source_type, amount) VALUES ($1, $2, $3)")
        .bind(user_id)
        .bind(source_type)
        .bind(amount)
        .execute(&mut *tx)
        .await?;

    tx.commit().await?;

    Ok(XpStreakResult {
        total_xp: new_xp,
        current_streak,
        longest_streak,
        streak_freezes,
    })
}
