CREATE OR REPLACE SQL SECURITY INVOKER VIEW v_members AS
SELECT id,username,email,profile->>'$.name' AS full_name,profile->>'$.height' AS height_cm,profile->>'$.weight' AS weight_kg,profile->>'$.days' AS days_per_week FROM accounts;
CREATE OR REPLACE SQL SECURITY INVOKER VIEW v_schedule AS
SELECT a.id user_id,a.username,p.* FROM accounts a, JSON_TABLE(a.profile,'$.plan[*]' COLUMNS(workout_date DATE PATH '$.date',workout_type VARCHAR(20) PATH '$.type',workout_status VARCHAR(20) PATH '$.status')) p;
CREATE OR REPLACE SQL SECURITY INVOKER VIEW v_workouts AS
SELECT a.id user_id,a.username,p.* FROM accounts a, JSON_TABLE(a.profile,'$.logs[*]' COLUMNS(workout_date DATE PATH '$.date',workout_type VARCHAR(20) PATH '$.type',meters DECIMAL(10,2) PATH '$.meters',minutes DECIMAL(9,2) PATH '$.minutes',feedback VARCHAR(500) PATH '$.feedback')) p;
CREATE OR REPLACE SQL SECURITY INVOKER VIEW v_exercise_logs AS
SELECT a.id user_id,a.username,p.* FROM accounts a, JSON_TABLE(a.profile,'$.logs[*]' COLUMNS(workout_date DATE PATH '$.date',NESTED PATH '$.rows[*]' COLUMNS(exercise VARCHAR(100) PATH '$.name',sets_done INT PATH '$.sets',reps INT PATH '$.reps',kg DECIMAL(9,2) PATH '$.kg',rpe INT PATH '$.rpe'))) p;
CREATE OR REPLACE SQL SECURITY INVOKER VIEW v_metrics AS
SELECT a.id user_id,a.username,p.* FROM accounts a, JSON_TABLE(a.profile,'$.metrics[*]' COLUMNS(measured DATE PATH '$.date',height_cm DECIMAL(7,2) PATH '$.height',weight_kg DECIMAL(7,2) PATH '$.weight')) p;
CREATE OR REPLACE SQL SECURITY INVOKER VIEW v_notifications AS
SELECT a.id user_id,a.username,p.* FROM accounts a, JSON_TABLE(a.profile,'$.notes[*]' COLUMNS(sent_date DATE PATH '$.date',message_text VARCHAR(1000) PATH '$.text')) p;
