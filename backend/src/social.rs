use axum::{
    body::Bytes,
    extract::{Path, Query, State},
    http::StatusCode,
    Json,
};
use serde::Deserialize;
use serde_json::json;
use uuid::Uuid;

use crate::{
    auth::AuthUser,
    db::AppState,
    handlers::{internal_error, ApiError},
    models::{
        FriendRequestPayload, FriendshipItem, LeaderboardEntry, NudgeInboxItem, NudgeRecord,
        PublicUserSummary, SocialOverviewResponse,
    },
};

#[derive(Debug, Deserialize)]
pub struct SearchUserQuery {
    pub q: Option<String>,
}

#[derive(Debug, Deserialize, Default)]
struct NudgeBody {
    message: Option<String>,
}

pub async fn search_users(
    auth: AuthUser,
    State(state): State<AppState>,
    Query(query): Query<SearchUserQuery>,
) -> Result<Json<Vec<PublicUserSummary>>, ApiError> {
    let raw = query.q.unwrap_or_default();
    let term = raw.trim().trim_start_matches('@').to_lowercase();

    if term.len() < 2 {
        return Ok(Json(vec![]));
    }

    let pattern = format!("%{}%", term);
    let users = sqlx::query_as::<_, PublicUserSummary>(
        r#"
        SELECT id, name, username, avatar_url, bio, current_streak, total_xp
        FROM users
        WHERE id <> $1
          AND username IS NOT NULL
          AND LOWER(username) LIKE $2
        ORDER BY current_streak DESC, total_xp DESC
        LIMIT 15
        "#,
    )
    .bind(auth.user_id)
    .bind(&pattern)
    .fetch_all(&state.db)
    .await
    .map_err(internal_error)?;

    Ok(Json(users))
}

pub async fn request_friend(
    auth: AuthUser,
    State(state): State<AppState>,
    Json(payload): Json<FriendRequestPayload>,
) -> Result<(StatusCode, Json<FriendshipItem>), ApiError> {
    let target = if let Some(uid) = payload.user_id {
        sqlx::query_as::<_, PublicUserSummary>(
            "SELECT id, name, username, avatar_url, bio, current_streak, total_xp FROM users WHERE id = $1",
        )
        .bind(uid)
        .fetch_optional(&state.db)
        .await
        .map_err(internal_error)?
    } else if let Some(uname) = payload.username {
        let clean = uname.trim().trim_start_matches('@').to_lowercase();
        if clean.is_empty() {
            return Err((
                StatusCode::BAD_REQUEST,
                Json(json!({ "error": "Username atau user_id wajib diisi" })),
            ));
        }
        sqlx::query_as::<_, PublicUserSummary>(
            "SELECT id, name, username, avatar_url, bio, current_streak, total_xp FROM users WHERE LOWER(username) = $1",
        )
        .bind(&clean)
        .fetch_optional(&state.db)
        .await
        .map_err(internal_error)?
    } else {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Username atau user_id wajib diisi" })),
        ));
    };

    let Some(target) = target else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Pengguna tidak ditemukan" })),
        ));
    };

    if target.id == auth.user_id {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Tidak bisa menambahkan diri sendiri sebagai teman" })),
        ));
    }

    let existing: Option<(Uuid, Uuid, String)> = sqlx::query_as(
        r#"
        SELECT id, requester_id, status
        FROM friendships
        WHERE (requester_id = $1 AND addressee_id = $2)
           OR (requester_id = $2 AND addressee_id = $1)
        LIMIT 1
        "#,
    )
    .bind(auth.user_id)
    .bind(target.id)
    .fetch_optional(&state.db)
    .await
    .map_err(internal_error)?;

    if let Some((existing_id, requester_id, status)) = existing {
        if status == "accepted" {
            return Err((
                StatusCode::CONFLICT,
                Json(json!({ "error": "Kalian sudah berteman" })),
            ));
        }
        // Jika target sebelumnya sudah mengirim request ke user ini, langsung terima otomatis.
        if requester_id == target.id {
            let accepted = sqlx::query_as::<_, (Uuid, String, chrono::DateTime<chrono::Utc>)>(
                "UPDATE friendships SET status = 'accepted' WHERE id = $1 RETURNING id, status, created_at",
            )
            .bind(existing_id)
            .fetch_one(&state.db)
            .await
            .map_err(internal_error)?;

            return Ok((
                StatusCode::OK,
                Json(FriendshipItem {
                    id: accepted.0,
                    status: accepted.1,
                    created_at: accepted.2,
                    friend_id: target.id,
                    name: target.name,
                    username: target.username,
                    avatar_url: target.avatar_url,
                    bio: target.bio,
                    current_streak: target.current_streak,
                    total_xp: target.total_xp,
                }),
            ));
        }

        return Err((
            StatusCode::CONFLICT,
            Json(json!({ "error": "Permintaan pertemanan sudah dikirim sebelumnya" })),
        ));
    }

    let created = sqlx::query_as::<_, (Uuid, String, chrono::DateTime<chrono::Utc>)>(
        r#"
        INSERT INTO friendships (requester_id, addressee_id, status)
        VALUES ($1, $2, 'pending')
        RETURNING id, status, created_at
        "#,
    )
    .bind(auth.user_id)
    .bind(target.id)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    Ok((
        StatusCode::CREATED,
        Json(FriendshipItem {
            id: created.0,
            status: created.1,
            created_at: created.2,
            friend_id: target.id,
            name: target.name,
            username: target.username,
            avatar_url: target.avatar_url,
            bio: target.bio,
            current_streak: target.current_streak,
            total_xp: target.total_xp,
        }),
    ))
}

pub async fn accept_friend(
    auth: AuthUser,
    State(state): State<AppState>,
    Path(friendship_id): Path<Uuid>,
) -> Result<Json<FriendshipItem>, ApiError> {
    let row = sqlx::query_as::<_, FriendshipItem>(
        r#"
        UPDATE friendships f
        SET status = 'accepted'
        FROM users u
        WHERE f.id = $1
          AND f.addressee_id = $2
          AND f.status = 'pending'
          AND u.id = f.requester_id
        RETURNING
            f.id, f.status, f.created_at,
            u.id AS friend_id, u.name, u.username, u.avatar_url, u.bio, u.current_streak, u.total_xp
        "#,
    )
    .bind(friendship_id)
    .bind(auth.user_id)
    .fetch_optional(&state.db)
    .await
    .map_err(internal_error)?;

    let Some(item) = row else {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Permintaan pertemanan tidak ditemukan" })),
        ));
    };

    Ok(Json(item))
}

pub async fn delete_friend(
    auth: AuthUser,
    State(state): State<AppState>,
    Path(friendship_id): Path<Uuid>,
) -> Result<StatusCode, ApiError> {
    let result = sqlx::query(
        "DELETE FROM friendships WHERE id = $1 AND (requester_id = $2 OR addressee_id = $2)",
    )
    .bind(friendship_id)
    .bind(auth.user_id)
    .execute(&state.db)
    .await
    .map_err(internal_error)?;

    if result.rows_affected() == 0 {
        return Err((
            StatusCode::NOT_FOUND,
            Json(json!({ "error": "Data pertemanan tidak ditemukan" })),
        ));
    }

    Ok(StatusCode::NO_CONTENT)
}

pub async fn social_overview(
    auth: AuthUser,
    State(state): State<AppState>,
) -> Result<Json<SocialOverviewResponse>, ApiError> {
    let friends = sqlx::query_as::<_, FriendshipItem>(
        r#"
        SELECT
            f.id, f.status, f.created_at,
            u.id AS friend_id, u.name, u.username, u.avatar_url, u.bio, u.current_streak, u.total_xp
        FROM friendships f
        JOIN users u
          ON u.id = CASE WHEN f.requester_id = $1 THEN f.addressee_id ELSE f.requester_id END
        WHERE (f.requester_id = $1 OR f.addressee_id = $1)
          AND f.status = 'accepted'
        ORDER BY u.current_streak DESC, u.total_xp DESC
        "#,
    )
    .bind(auth.user_id)
    .fetch_all(&state.db)
    .await
    .map_err(internal_error)?;

    let incoming_requests = sqlx::query_as::<_, FriendshipItem>(
        r#"
        SELECT
            f.id, f.status, f.created_at,
            u.id AS friend_id, u.name, u.username, u.avatar_url, u.bio, u.current_streak, u.total_xp
        FROM friendships f
        JOIN users u ON u.id = f.requester_id
        WHERE f.addressee_id = $1 AND f.status = 'pending'
        ORDER BY f.created_at DESC
        "#,
    )
    .bind(auth.user_id)
    .fetch_all(&state.db)
    .await
    .map_err(internal_error)?;

    let outgoing_requests = sqlx::query_as::<_, FriendshipItem>(
        r#"
        SELECT
            f.id, f.status, f.created_at,
            u.id AS friend_id, u.name, u.username, u.avatar_url, u.bio, u.current_streak, u.total_xp
        FROM friendships f
        JOIN users u ON u.id = f.addressee_id
        WHERE f.requester_id = $1 AND f.status = 'pending'
        ORDER BY f.created_at DESC
        "#,
    )
    .bind(auth.user_id)
    .fetch_all(&state.db)
    .await
    .map_err(internal_error)?;

    let nudges = sqlx::query_as::<_, NudgeInboxItem>(
        r#"
        SELECT
            n.id, n.sender_id,
            u.name AS sender_name,
            u.username AS sender_username,
            u.avatar_url AS sender_avatar,
            n.message, n.is_read, n.created_at
        FROM nudges n
        JOIN users u ON u.id = n.sender_id
        WHERE n.receiver_id = $1
        ORDER BY n.created_at DESC
        LIMIT 20
        "#,
    )
    .bind(auth.user_id)
    .fetch_all(&state.db)
    .await
    .map_err(internal_error)?;

    // Leaderboard XP 7 hari terakhir hanya memakai xp_logs & profil publik (tanpa data privat lain).
    let leaderboard = sqlx::query_as::<_, LeaderboardEntry>(
        r#"
        SELECT
            u.id AS user_id,
            u.name,
            u.username,
            u.avatar_url,
            u.bio,
            u.current_streak,
            u.total_xp,
            COALESCE(SUM(GREATEST(x.amount, 0)), 0)::BIGINT AS xp_7d,
            (u.id = $1) AS is_me
        FROM users u
        LEFT JOIN xp_logs x
          ON x.user_id = u.id
         AND x.created_at >= NOW() - INTERVAL '7 days'
        WHERE u.id = $1
           OR u.id IN (
               SELECT CASE WHEN f.requester_id = $1 THEN f.addressee_id ELSE f.requester_id END
               FROM friendships f
               WHERE (f.requester_id = $1 OR f.addressee_id = $1)
                 AND f.status = 'accepted'
           )
        GROUP BY u.id
        ORDER BY xp_7d DESC, u.current_streak DESC, u.name ASC
        "#,
    )
    .bind(auth.user_id)
    .fetch_all(&state.db)
    .await
    .map_err(internal_error)?;

    Ok(Json(SocialOverviewResponse {
        friends,
        incoming_requests,
        outgoing_requests,
        nudges,
        leaderboard,
    }))
}

pub async fn nudge_friend(
    auth: AuthUser,
    State(state): State<AppState>,
    Path(friend_id): Path<Uuid>,
    body: Bytes,
) -> Result<(StatusCode, Json<NudgeRecord>), ApiError> {
    if friend_id == auth.user_id {
        return Err((
            StatusCode::BAD_REQUEST,
            Json(json!({ "error": "Tidak bisa mencolek diri sendiri" })),
        ));
    }

    let is_friend: bool = sqlx::query_scalar(
        r#"
        SELECT EXISTS (
            SELECT 1 FROM friendships
            WHERE status = 'accepted'
              AND ((requester_id = $1 AND addressee_id = $2)
                OR (requester_id = $2 AND addressee_id = $1))
        )
        "#,
    )
    .bind(auth.user_id)
    .bind(friend_id)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    if !is_friend {
        return Err((
            StatusCode::FORBIDDEN,
            Json(json!({ "error": "Kamu hanya bisa mencolek teman yang sudah terhubung" })),
        ));
    }

    let recently_nudged: bool = sqlx::query_scalar(
        r#"
        SELECT EXISTS (
            SELECT 1 FROM nudges
            WHERE sender_id = $1
              AND receiver_id = $2
              AND created_at > NOW() - INTERVAL '6 hours'
        )
        "#,
    )
    .bind(auth.user_id)
    .bind(friend_id)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    if recently_nudged {
        return Err((
            StatusCode::TOO_MANY_REQUESTS,
            Json(json!({ "error": "Batas colek: maksimal 1x setiap 6 jam untuk teman yang sama" })),
        ));
    }

    let parsed = if body.is_empty() {
        NudgeBody::default()
    } else {
        serde_json::from_slice::<NudgeBody>(&body).unwrap_or_default()
    };

    let message = parsed
        .message
        .as_deref()
        .map(str::trim)
        .filter(|s| !s.is_empty())
        .unwrap_or("Colek! Jangan lupa jaga streakmu hari ini.")
        .to_string();

    let nudge = sqlx::query_as::<_, NudgeRecord>(
        r#"
        INSERT INTO nudges (sender_id, receiver_id, message)
        VALUES ($1, $2, $3)
        RETURNING id, sender_id, receiver_id, message, is_read, created_at
        "#,
    )
    .bind(auth.user_id)
    .bind(friend_id)
    .bind(&message)
    .fetch_one(&state.db)
    .await
    .map_err(internal_error)?;

    // Pengiriman push berjalan di background agar kegagalan jaringan ke Expo tidak menggagalkan response API.
    if let Ok((Some(push_token), sender_label)) = sqlx::query_as::<_, (Option<String>, Option<String>)>(
        r#"
        SELECT
            (SELECT expo_push_token FROM users WHERE id = $1),
            (SELECT COALESCE('@' || NULLIF(username, ''), name) FROM users WHERE id = $2)
        "#,
    )
    .bind(friend_id)
    .bind(auth.user_id)
    .fetch_one(&state.db)
    .await
    {
        let clean_token = push_token.trim().to_string();
        if !clean_token.is_empty() {
            let title = format!(
                "Colekan dari {}!",
                sender_label.unwrap_or_else(|| "temanmu".to_string())
            );
            let http = state.http.clone();
            let nudge_body = message.clone();
            tokio::spawn(async move {
                let payload = json!({
                    "to": clean_token,
                    "title": title,
                    "body": nudge_body,
                    "sound": "default",
                    "channelId": "jibun-reminders",
                    "priority": "high",
                });
                match http
                    .post("https://exp.host/--/api/v2/push/send")
                    .header("Accept", "application/json")
                    .json(&payload)
                    .send()
                    .await
                {
                    Ok(resp) if !resp.status().is_success() => {
                        let status = resp.status();
                        let text = resp.text().await.unwrap_or_default();
                        eprintln!(
                            "Warning: Expo push gagal (status {}) untuk user {}: {}",
                            status, friend_id, text
                        );
                    }
                    Err(err) => {
                        eprintln!(
                            "Warning: gagal mengirim push notification ke user {}: {}",
                            friend_id, err
                        );
                    }
                    Ok(_) => {}
                }
            });
        }
    }

    Ok((StatusCode::CREATED, Json(nudge)))
}
