-- Script seed idempotent khusus akun galangmaruff1@gmail.com.
-- Aman dijalankan berulang kali tanpa menduplikasi data yang sudah ada.

DO $$
DECLARE
    v_user_id UUID;
BEGIN
    SELECT id INTO v_user_id
    FROM users
    WHERE email = 'galangmaruff1@gmail.com'
    LIMIT 1;

    IF v_user_id IS NULL THEN
        RAISE NOTICE 'User galangmaruff1@gmail.com belum ditemukan di tabel users — seed dilewati.';
        RETURN;
    END IF;

    -- 1. After-PKL Protocol (weekday)
    INSERT INTO protocols (user_id, mode, title, is_mandatory, sort_order)
    SELECT v_user_id, p.mode, p.title, p.is_mandatory, p.sort_order
    FROM (
        VALUES
            ('weekday', 'Ganti baju & taruh cucian kotor ke keranjang', TRUE, 1),
            ('weekday', 'Makan & langsung cuci alat makan', TRUE, 2),
            ('weekday', 'Istirahat 20 menit tanpa YouTube Shorts', TRUE, 3),
            ('weekday', 'Sesi fokus pribadi 30 menit sebelum main game', TRUE, 4),
            ('weekend', 'Bangun pagi, minum air, & olahraga (lari / push-up & plank)', TRUE, 1),
            ('weekend', 'Bereskan kamar & cuci baju mingguan', TRUE, 2),
            ('weekend', '1 sesi fokus produktif 45 menit', TRUE, 3)
    ) AS p(mode, title, is_mandatory, sort_order)
    WHERE NOT EXISTS (
        SELECT 1
        FROM protocols existing
        WHERE existing.user_id = v_user_id
          AND existing.mode = p.mode
          AND existing.title = p.title
    );

    -- 2. Home Reset
    INSERT INTO home_resets (user_id, title, schedule_label)
    SELECT v_user_id, hr.title, hr.schedule_label
    FROM (
        VALUES
            ('Cuci alat makan langsung habis makan', 'Harian'),
            ('Cuci & jemur baju kotor', 'Rabu & Sabtu'),
            ('Reset meja & kamar 5 menit sebelum tidur', 'Harian')
    ) AS hr(title, schedule_label)
    WHERE NOT EXISTS (
        SELECT 1
        FROM home_resets existing
        WHERE existing.user_id = v_user_id
          AND existing.title = hr.title
    );

    -- 3. Habits
    INSERT INTO habits (user_id, title, category, target_frequency)
    SELECT v_user_id, h.title, h.category, 1
    FROM (
        VALUES
            ('Tidur sebelum jam 22:30', 'Kesehatan'),
            ('Workout harian (push-up / plank / lari)', 'Kesehatan'),
            ('Belajar mandiri minimal 20 menit', 'Pengembangan'),
            ('Zero YouTube Shorts hari ini', 'Fokus')
    ) AS h(title, category)
    WHERE NOT EXISTS (
        SELECT 1
        FROM habits existing
        WHERE existing.user_id = v_user_id
          AND existing.title = h.title
    );

    -- 4. Focus Shield Trackers
    INSERT INTO focus_shields (user_id, label)
    SELECT v_user_id, fs.label
    FROM (
        VALUES
            ('No Visual Trigger'),
            ('Full Clean Streak')
    ) AS fs(label)
    WHERE NOT EXISTS (
        SELECT 1
        FROM focus_shields existing
        WHERE existing.user_id = v_user_id
          AND existing.label = fs.label
    );

    RAISE NOTICE 'Seed data Jibun untuk user % selesai tanpa duplikasi.', v_user_id;
END $$;
