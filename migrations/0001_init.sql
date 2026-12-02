-- 棍母电竞 D1 初始化表结构
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL UNIQUE,
  display_name TEXT NOT NULL,
  password_hash TEXT,
  role TEXT NOT NULL DEFAULT 'boss', -- superadmin | cs | hitter | boss
  status TEXT NOT NULL DEFAULT 'active', -- active | disabled
  email_verified INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

CREATE TABLE IF NOT EXISTS sessions (
  id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_sessions_exp ON sessions(expires_at);

CREATE TABLE IF NOT EXISTS email_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT NOT NULL,
  purpose TEXT NOT NULL, -- register | login | reset
  code_hash TEXT NOT NULL,
  token_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_email_tokens_lookup ON email_tokens(email, purpose, created_at);

CREATE TABLE IF NOT EXISTS packages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  tag TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  price TEXT NOT NULL DEFAULT '面议',
  old_price TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'on', -- on | off
  img TEXT NOT NULL DEFAULT '',
  rules TEXT NOT NULL DEFAULT '',
  base_guarantee_w REAL NOT NULL DEFAULT 0,
  bomb_add_w REAL NOT NULL DEFAULT 0,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS members (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game_id TEXT NOT NULL,
  user_id INTEGER,
  title TEXT NOT NULL DEFAULT '',
  plat TEXT NOT NULL DEFAULT '', -- 端游 | 手游 | 双端 | ""
  dep TEXT NOT NULL DEFAULT 'unpaid', -- paid | unpaid | exempt
  asm TEXT NOT NULL DEFAULT 'none', -- pass | none | fail | exempt
  asm_video TEXT NOT NULL DEFAULT '',
  ops TEXT NOT NULL DEFAULT '',
  kd_n REAL NOT NULL DEFAULT 0,
  kd_c REAL NOT NULL DEFAULT 0,
  kd_t REAL NOT NULL DEFAULT 0,
  loss TEXT NOT NULL DEFAULT '',
  evac REAL NOT NULL DEFAULT 0,
  avatar TEXT NOT NULL DEFAULT '',
  shots_json TEXT NOT NULL DEFAULT '[]',
  updated_date TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_members_active ON members(is_active, sort_order);

CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_code TEXT NOT NULL UNIQUE,
  package_id INTEGER,
  package_title_snap TEXT NOT NULL,
  price_snap TEXT NOT NULL,
  boss_user_id INTEGER NOT NULL,
  boss_contact TEXT NOT NULL DEFAULT '',
  hitter_member_id INTEGER,
  hitter_name_snap TEXT NOT NULL DEFAULT '',
  base_guarantee_w REAL NOT NULL DEFAULT 0,
  bomb_add_w REAL NOT NULL DEFAULT 0,
  bomb_count INTEGER NOT NULL DEFAULT 0,
  current_guarantee_w REAL NOT NULL DEFAULT 0,
  extracted_w REAL NOT NULL DEFAULT 0,
  payment_status TEXT NOT NULL DEFAULT 'unpaid', -- unpaid | paid_offline | refunded
  payment_note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending_pay', -- pending_pay | pending_assign | in_progress | completed | bombed | refunded | cancelled
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  FOREIGN KEY (package_id) REFERENCES packages(id) ON DELETE SET NULL,
  FOREIGN KEY (boss_user_id) REFERENCES users(id),
  FOREIGN KEY (hitter_member_id) REFERENCES members(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_orders_code ON orders(order_code);
CREATE INDEX IF NOT EXISTS idx_orders_boss ON orders(boss_user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status, created_at);

CREATE TABLE IF NOT EXISTS order_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  order_id INTEGER NOT NULL,
  actor_user_id INTEGER,
  actor_role TEXT NOT NULL,
  actor_name TEXT NOT NULL DEFAULT '',
  event_type TEXT NOT NULL, -- created | paid | assigned | run | bomb | evidence | status | note
  delta_extracted_w REAL NOT NULL DEFAULT 0,
  is_bomb INTEGER NOT NULL DEFAULT 0,
  summary TEXT NOT NULL DEFAULT '',
  bilibili_url TEXT NOT NULL DEFAULT '',
  screenshot_url TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_order_events_order ON order_events(order_id, created_at);

CREATE TABLE IF NOT EXISTS messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  sender_user_id INTEGER,
  sender_name TEXT NOT NULL DEFAULT '',
  recipient_user_id INTEGER, -- NULL when broadcast to role
  recipient_role TEXT, -- cs | hitter | boss | superadmin
  order_id INTEGER,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  FOREIGN KEY (sender_user_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (recipient_user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL
);
CREATE INDEX IF NOT EXISTS idx_messages_recipient ON messages(recipient_user_id, is_read, created_at);
CREATE INDEX IF NOT EXISTS idx_messages_role ON messages(recipient_role, created_at);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  actor_user_id INTEGER,
  actor_email TEXT NOT NULL DEFAULT '',
  actor_role TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  detail_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at);
