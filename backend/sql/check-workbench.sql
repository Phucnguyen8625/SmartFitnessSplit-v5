USE smart_fitness;
SELECT * FROM v_members;
SELECT * FROM v_schedule ORDER BY workout_date;
SELECT * FROM v_workouts ORDER BY workout_date DESC;
SELECT * FROM v_exercise_logs ORDER BY workout_date DESC;
SELECT * FROM v_metrics ORDER BY measured DESC;
SELECT * FROM v_notifications ORDER BY sent_date DESC;

SELECT COUNT(*) AS so_tai_khoan FROM users;
SELECT * FROM body_metrics ORDER BY measured DESC;
SELECT * FROM workout_schedules ORDER BY workout_date;
SELECT * FROM swimming_logs;
SELECT * FROM telegram_history ORDER BY attempted DESC;
SELECT * FROM weather_logs ORDER BY observed DESC;

SELECT id,user_id,body,media_type,media_bytes,created_at,hidden FROM community_posts ORDER BY created_at DESC;
SELECT * FROM community_likes;
SELECT * FROM community_comments;
SELECT * FROM community_follows;
SELECT * FROM community_reports;
