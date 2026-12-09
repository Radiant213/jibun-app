ALTER TABLE users
    ADD COLUMN IF NOT EXISTS expo_push_token TEXT NULL;

ALTER TABLE workout_logs
    ADD COLUMN IF NOT EXISTS external_id VARCHAR(128) NULL;

-- Unique index parsial agar sinkronisasi ulang dari Health Connect tidak membuat duplikat,
-- sekaligus tetap mengizinkan input workout manual tanpa external_id (NULL).
CREATE UNIQUE INDEX IF NOT EXISTS idx_workout_logs_user_external_id
    ON workout_logs (user_id, external_id)
    WHERE external_id IS NOT NULL;
