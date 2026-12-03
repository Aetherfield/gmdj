let redeemInitialized = false;

export async function ensureRedeemSchema(db) {
  if (!db || redeemInitialized) return;
  await db.batch([
    db.prepare(`CREATE TABLE IF NOT EXISTS redeem_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL DEFAULT '',
      reward_type TEXT NOT NULL DEFAULT 'discount',
      reward_value REAL NOT NULL DEFAULT 0,
      reward_note TEXT NOT NULL DEFAULT '',
      max_uses INTEGER NOT NULL DEFAULT 1,
      used_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active',
      expires_at TEXT NOT NULL DEFAULT '',
      batch_tag TEXT NOT NULL DEFAULT '',
      created_by_email TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_redeem_batch ON redeem_codes(batch_tag, status)`),
    db.prepare(`CREATE TABLE IF NOT EXISTS redeem_claims (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      code_id INTEGER NOT NULL,
      code TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      user_name TEXT NOT NULL DEFAULT '',
      user_email TEXT NOT NULL DEFAULT '',
      reward_snap TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'claimed',
      created_at TEXT NOT NULL,
      UNIQUE(code_id, user_id)
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_redeem_claims_user ON redeem_claims(user_id, created_at DESC)`),
  ]);
  redeemInitialized = true;
}

// 大写字母 + 数字（去掉易混淆的 0/O/1/I）
const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateRedeemCode(length = 8, prefix = "") {
  const len = Math.max(4, Math.min(20, parseInt(length, 10) || 8));
  const cleanPrefix = String(prefix || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 12);
  const bytes = new Uint8Array(len);
  crypto.getRandomValues(bytes);
  let body = "";
  for (let i = 0; i < len; i++) {
    body += ALPHABET[bytes[i] % ALPHABET.length];
  }
  return cleanPrefix ? `${cleanPrefix}${body}` : body;
}

export function normalizeRedeemCode(raw) {
  return String(raw || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, "")
    .slice(0, 32);
}

export function formatRewardSummary(c) {
  const type = c.reward_type || "gift";
  const val = Number(c.reward_value) || 0;
  let head = "";
  if (type === "discount" && val > 0) head = `立减 ¥${val}`;
  else if (type === "percent" && val > 0) head = `${val} 折优惠`;
  else if (type === "guarantee" && val > 0) head = `额外保底 +${val}W`;
  else head = c.title || "专属福利";
  return c.reward_note ? `${head}（${c.reward_note}）` : head;
}
