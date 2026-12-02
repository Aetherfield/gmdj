-- Discourse 风格站内信讨论串表结构（支持多用户、多用户组、自由回复、按人独立已读）
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS message_threads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  creator_user_id INTEGER,
  creator_name TEXT NOT NULL DEFAULT '',
  order_id INTEGER,
  status TEXT NOT NULL DEFAULT 'open', -- open | closed
  post_count INTEGER NOT NULL DEFAULT 1,
  last_post_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (creator_user_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_msg_threads_last ON message_threads(last_post_at DESC);

CREATE TABLE IF NOT EXISTS message_participants (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  thread_id INTEGER NOT NULL,
  user_id INTEGER,
  role_group TEXT, -- superadmin | cs | hitter | boss
  added_by_user_id INTEGER,
  created_at TEXT NOT NULL,
  FOREIGN KEY (thread_id) REFERENCES message_threads(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_msg_part_thread ON message_participants(thread_id);
CREATE INDEX IF NOT EXISTS idx_msg_part_user ON message_participants(user_id);
CREATE INDEX IF NOT EXISTS idx_msg_part_role ON message_participants(role_group);

CREATE TABLE IF NOT EXISTS message_posts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  thread_id INTEGER NOT NULL,
  author_user_id INTEGER,
  author_name TEXT NOT NULL DEFAULT '',
  author_role TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (thread_id) REFERENCES message_threads(id) ON DELETE CASCADE,
  FOREIGN KEY (author_user_id) REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_msg_posts_thread ON message_posts(thread_id, id ASC);

CREATE TABLE IF NOT EXISTS message_reads (
  thread_id INTEGER NOT NULL,
  user_id INTEGER NOT NULL,
  last_read_post_id INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (thread_id, user_id),
  FOREIGN KEY (thread_id) REFERENCES message_threads(id) ON DELETE CASCADE
);
