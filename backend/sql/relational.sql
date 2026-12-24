CREATE TABLE IF NOT EXISTS users(
 id VARCHAR(64) PRIMARY KEY,username VARCHAR(64) NOT NULL UNIQUE,email VARCHAR(180) NOT NULL UNIQUE,
 full_name VARCHAR(100), phone VARCHAR(24),height_cm DOUBLE,weight_kg DOUBLE,days_per_week INTEGER,max_kg DOUBLE,
 workout_time VARCHAR(5),city VARCHAR(90),remind INTEGER,blocked INTEGER,
 password_hash VARCHAR(160),salt VARCHAR(64),session_version INTEGER,automation_state TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS body_metrics(
 user_id VARCHAR(64),seq INTEGER,measured DATE,height_cm DOUBLE,weight_kg DOUBLE,
 PRIMARY KEY(user_id,seq),FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS muscle_groups(name VARCHAR(160) PRIMARY KEY,seq INTEGER);
CREATE TABLE IF NOT EXISTS equipment(name VARCHAR(160) PRIMARY KEY,seq INTEGER);
CREATE TABLE IF NOT EXISTS exercises(
 id BIGINT PRIMARY KEY,name VARCHAR(100),kind VARCHAR(20),muscle VARCHAR(160),sets_goal INTEGER,reps_goal INTEGER,
 rest_sec INTEGER,kg DOUBLE,guide TEXT,active INTEGER,image_data MEDIUMTEXT,
 FOREIGN KEY(muscle) REFERENCES muscle_groups(name)
);
CREATE TABLE IF NOT EXISTS exercise_equipment(
 exercise_id BIGINT,item VARCHAR(160),seq INTEGER,PRIMARY KEY(exercise_id,item),
 FOREIGN KEY(exercise_id) REFERENCES exercises(id) ON DELETE CASCADE,
 FOREIGN KEY(item) REFERENCES equipment(name)
);
CREATE TABLE IF NOT EXISTS user_equipment(
 user_id VARCHAR(64),item VARCHAR(160),PRIMARY KEY(user_id,item),
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,FOREIGN KEY(item) REFERENCES equipment(name)
);
CREATE TABLE IF NOT EXISTS workout_schedules(
 user_id VARCHAR(64),workout_date DATE,workout_type VARCHAR(20),workout_status VARCHAR(20),
 PRIMARY KEY(user_id,workout_date),FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS workout_logs(
 user_id VARCHAR(64),workout_date DATE,workout_type VARCHAR(20),title VARCHAR(120),
 PRIMARY KEY(user_id,workout_date),FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS workout_details(
 user_id VARCHAR(64),workout_date DATE,seq INTEGER,exercise_id BIGINT,exercise_name VARCHAR(120),
 sets_done INTEGER,reps INTEGER,kg DOUBLE,rpe INTEGER,sets_goal INTEGER,reps_goal INTEGER,
 PRIMARY KEY(user_id,workout_date,seq),FOREIGN KEY(user_id,workout_date) REFERENCES workout_logs(user_id,workout_date) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS swimming_logs(
 user_id VARCHAR(64),workout_date DATE,meters DOUBLE,minutes DOUBLE,
 PRIMARY KEY(user_id,workout_date),FOREIGN KEY(user_id,workout_date) REFERENCES workout_logs(user_id,workout_date) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS feedback(
 user_id VARCHAR(64),workout_date DATE,comment_text TEXT,reviewed INTEGER,
 PRIMARY KEY(user_id,workout_date),FOREIGN KEY(user_id,workout_date) REFERENCES workout_logs(user_id,workout_date) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS notifications(
 user_id VARCHAR(64),seq INTEGER,sent_date DATE,message_text TEXT,
 PRIMARY KEY(user_id,seq),FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS telegram_history(
 user_id VARCHAR(64),seq INTEGER,attempted VARCHAR(25),message_text TEXT,successful INTEGER,attempt_no INTEGER,
 PRIMARY KEY(user_id,seq),FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS weather_logs(
 user_id VARCHAR(64),seq INTEGER,observed VARCHAR(25),city VARCHAR(120),provider VARCHAR(60),temperature DOUBLE,rain INTEGER,
 PRIMARY KEY(user_id,seq),FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS cronjob_rules(id INTEGER PRIMARY KEY,weather INTEGER,auto_shift INTEGER,progress INTEGER,cold DOUBLE,swim_text TEXT,patterns TEXT);
CREATE TABLE IF NOT EXISTS articles(seq INTEGER PRIMARY KEY,content TEXT);
