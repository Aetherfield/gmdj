-- 兑换码与核销记录表（用于 B 站宣传、粉丝福利、立减/加保底口令）
-- max_uses: 0=不限总次数, >0=全站总可用次数上限
-- max_per_user: 0=不限单人次数, >0=每个用户可用次数上限
CREATE TABLE IF NOT EXISTS redeem_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL DEFAULT '',
  reward_type TEXT NOT NULL DEFAULT 'discount', -- discount | percent | guarantee | gift
  reward_value REAL NOT NULL DEFAULT 0,
  reward_note TEXT NOT NULL DEFAULT '',
  max_uses INTEGER NOT NULL DEFAULT 1,
  max_per_user INTEGER NOT NULL DEFAULT 1,
  used_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'active', -- active | disabled
  expires_at TEXT NOT NULL DEFAULT '',
  batch_tag TEXT NOT NULL DEFAULT '',
  created_by_email TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_redeem_batch ON redeem_codes(batch_tag, status);

CREATE TABLE IF NOT EXISTS redeem_claims (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code_id INTEGER NOT NULL,
  code TEXT NOT NULL,
  user_id INTEGER NOT NULL,
  user_name TEXT NOT NULL DEFAULT '',
  user_email TEXT NOT NULL DEFAULT '',
  reward_snap TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'claimed', -- claimed | used
  created_at TEXT NOT NULL,
  FOREIGN KEY (code_id) REFERENCES redeem_codes(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_redeem_claims_user ON redeem_claims(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_redeem_claims_code_user ON redeem_claims(code_id, user_id);
