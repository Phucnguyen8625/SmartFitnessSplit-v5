CREATE TABLE IF NOT EXISTS community_push_devices (
 token VARCHAR(255) PRIMARY KEY, user_id VARCHAR(64) NOT NULL,
 session_version INTEGER NOT NULL, updated_at VARCHAR(24) NOT NULL,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS community_posts (
 id VARCHAR(36) PRIMARY KEY, user_id VARCHAR(64) NOT NULL,
 body VARCHAR(1800) NOT NULL, media_type VARCHAR(32), media_bytes INTEGER NOT NULL DEFAULT 0,
 created_at VARCHAR(24) NOT NULL, hidden INTEGER NOT NULL DEFAULT 0,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS community_likes (
 post_id VARCHAR(36), user_id VARCHAR(64), PRIMARY KEY(post_id,user_id),
 FOREIGN KEY(post_id) REFERENCES community_posts(id) ON DELETE CASCADE,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS community_comments (
 id VARCHAR(36) PRIMARY KEY, post_id VARCHAR(36) NOT NULL, user_id VARCHAR(64) NOT NULL,
 body VARCHAR(500) NOT NULL, created_at VARCHAR(24) NOT NULL,
 FOREIGN KEY(post_id) REFERENCES community_posts(id) ON DELETE CASCADE,
 FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS community_comment_replies (
 comment_id VARCHAR(36) PRIMARY KEY, root_id VARCHAR(36) NOT NULL, parent_id VARCHAR(36),
 FOREIGN KEY(comment_id) REFERENCES community_comments(id) ON DELETE CASCADE,
 FOREIGN KEY(root_id) REFERENCES community_comments(id) ON DELETE CASCADE,
 FOREIGN KEY(parent_id) REFERENCES community_comments(id) ON DELETE SET NULL
);
CREATE TABLE IF NOT EXISTS community_follows (
 follower_id VARCHAR(64), following_id VARCHAR(64), PRIMARY KEY(follower_id,following_id),
 FOREIGN KEY(follower_id) REFERENCES users(id) ON DELETE CASCADE,
 FOREIGN KEY(following_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS community_reports (
 post_id VARCHAR(36), reporter_id VARCHAR(64), reason VARCHAR(240) NOT NULL, created_at VARCHAR(24) NOT NULL,
 PRIMARY KEY(post_id,reporter_id), FOREIGN KEY(post_id) REFERENCES community_posts(id) ON DELETE CASCADE,
 FOREIGN KEY(reporter_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS community_member_reports (
 target_id VARCHAR(64) NOT NULL, reporter_id VARCHAR(64) NOT NULL,
 post_id VARCHAR(36), reason VARCHAR(240) NOT NULL,
 created_at VARCHAR(24) NOT NULL, reviewed_at VARCHAR(24),
 PRIMARY KEY(target_id,reporter_id),
 FOREIGN KEY(target_id) REFERENCES users(id) ON DELETE CASCADE,
 FOREIGN KEY(reporter_id) REFERENCES users(id) ON DELETE CASCADE,
 FOREIGN KEY(post_id) REFERENCES community_posts(id) ON DELETE SET NULL,
 CHECK (target_id <> reporter_id)
);
CREATE TABLE IF NOT EXISTS community_messages (
 id VARCHAR(36) PRIMARY KEY, sender_id VARCHAR(64) NOT NULL, recipient_id VARCHAR(64) NOT NULL,
 body VARCHAR(2000) NOT NULL, created_at VARCHAR(24) NOT NULL, is_read INTEGER NOT NULL DEFAULT 0,
 FOREIGN KEY(sender_id) REFERENCES users(id) ON DELETE CASCADE,
 FOREIGN KEY(recipient_id) REFERENCES users(id) ON DELETE CASCADE,
 CHECK (sender_id <> recipient_id)
);
CREATE TABLE IF NOT EXISTS community_notifications (
 id VARCHAR(36) PRIMARY KEY, recipient_id VARCHAR(64) NOT NULL, actor_id VARCHAR(64) NOT NULL,
 kind VARCHAR(16) NOT NULL, post_id VARCHAR(36), comment_id VARCHAR(36),
 created_at VARCHAR(24) NOT NULL, is_read INTEGER NOT NULL DEFAULT 0,
 FOREIGN KEY(recipient_id) REFERENCES users(id) ON DELETE CASCADE,
 FOREIGN KEY(actor_id) REFERENCES users(id) ON DELETE CASCADE,
 FOREIGN KEY(post_id) REFERENCES community_posts(id) ON DELETE CASCADE,
 FOREIGN KEY(comment_id) REFERENCES community_comments(id) ON DELETE CASCADE
);
