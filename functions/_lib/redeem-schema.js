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
      max_per_user INTEGER NOT NULL DEFAULT 1,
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
      created_at TEXT NOT NULL
    )`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_redeem_claims_user ON redeem_claims(user_id, created_at DESC)`),
    db.prepare(`CREATE INDEX IF NOT EXISTS idx_redeem_claims_code_user ON redeem_claims(code_id, user_id)`),
  ]);

  // 兼容旧版预览库：补充 max_per_user 列
  const codeCols = await db.prepare(`PRAGMA table_info(redeem_codes)`).all();
  const hasMaxPerUser = (codeCols.results || []).some((c) => c.name === "max_per_user");
  if (!hasMaxPerUser) {
    await db.prepare(`ALTER TABLE redeem_codes ADD COLUMN max_per_user INTEGER NOT NULL DEFAULT 1`).run();
  }

  // 兼容旧版预览库：移除 redeem_claims 上的 UNIQUE(code_id, user_id) 约束，支持单人多次使用
  const claimSchema = await db
    .prepare(`SELECT sql FROM sqlite_master WHERE type='table' AND name='redeem_claims'`)
    .first();
  if (claimSchema?.sql && /UNIQUE\s*\(\s*code_id\s*,\s*user_id\s*\)/i.test(claimSchema.sql)) {
    await db.batch([
      db.prepare(`CREATE TABLE redeem_claims_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        code_id INTEGER NOT NULL,
        code TEXT NOT NULL,
        user_id INTEGER NOT NULL,
        user_name TEXT NOT NULL DEFAULT '',
        user_email TEXT NOT NULL DEFAULT '',
        reward_snap TEXT NOT NULL DEFAULT '',
        status TEXT NOT NULL DEFAULT 'claimed',
        created_at TEXT NOT NULL
      )`),
      db.prepare(`INSERT INTO redeem_claims_new (id, code_id, code, user_id, user_name, user_email, reward_snap, status, created_at)
        SELECT id, code_id, code, user_id, user_name, user_email, reward_snap, status, created_at FROM redeem_claims`),
      db.prepare(`DROP TABLE redeem_claims`),
      db.prepare(`ALTER TABLE redeem_claims_new RENAME TO redeem_claims`),
      db.prepare(`CREATE INDEX IF NOT EXISTS idx_redeem_claims_user ON redeem_claims(user_id, created_at DESC)`),
      db.prepare(`CREATE INDEX IF NOT EXISTS idx_redeem_claims_code_user ON redeem_claims(code_id, user_id)`),
    ]);
  }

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

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export function applyRedeemRowToQuote(quote, row) {
  const type = row.reward_type || "gift";
  const val = Number(row.reward_value) || 0;
  let finalPrice = Number(quote.final_price) || 0;
  let finalGuarantee = Number(quote.final_guarantee_w) || 0;
  const breakdown = [...(quote.breakdown || [])];
  let rewardLabel = formatRewardSummary(row);

  if (type === "discount" && val > 0 && quote.is_numeric_price) {
    const cut = round2(Math.min(finalPrice, val));
    finalPrice = round2(Math.max(0, finalPrice - cut));
    breakdown.push({ label: `兑换码立减 (${row.code})`, price_delta: -cut, guarantee_delta_w: 0 });
    rewardLabel = `立减 ¥${cut}`;
  } else if (type === "percent" && val > 0 && val < 10 && quote.is_numeric_price) {
    const discounted = round2(finalPrice * (val / 10));
    const cut = round2(finalPrice - discounted);
    finalPrice = discounted;
    breakdown.push({ label: `兑换码 ${val} 折 (${row.code})`, price_delta: -cut, guarantee_delta_w: 0 });
    rewardLabel = `${val} 折（省 ¥${cut}）`;
  } else if (type === "guarantee" && val > 0) {
    finalGuarantee = round2(finalGuarantee + val);
    breakdown.push({ label: `兑换码加保底 (${row.code})`, price_delta: 0, guarantee_delta_w: val });
    rewardLabel = `额外保底 +${val}W`;
  } else {
    breakdown.push({ label: `兑换码福利 (${row.code} · ${rewardLabel})`, price_delta: 0, guarantee_delta_w: 0 });
  }

  return {
    ...quote,
    final_price: finalPrice,
    price_display: quote.is_numeric_price ? String(finalPrice) : quote.price_display,
    final_guarantee_w: finalGuarantee,
    breakdown,
    redeem_result: {
      ok: true,
      code: row.code,
      title: row.title || "",
      label: rewardLabel,
      error: "",
    },
  };
}

/**
 * 校验兑换码总次数上限（max_uses，0=不限）与单人次数上限（max_per_user，0=不限）
 */
export async function checkRedeemQuota(db, row, userId, { allowExistingClaim = false } = {}) {
  if (allowExistingClaim && userId && userId > 0) {
    const existingClaim = await db
      .prepare(
        `SELECT * FROM redeem_claims WHERE code_id = ? AND user_id = ? AND status = 'claimed' ORDER BY id ASC LIMIT 1`
      )
      .bind(row.id, userId)
      .first();
    if (existingClaim) {
      return { ok: true, existingClaim, userUsedCount: null };
    }
  }

  const maxUses = Number(row.max_uses) || 0;
  const usedCount = Number(row.used_count) || 0;
  if (maxUses > 0 && usedCount >= maxUses) {
    return { ok: false, error: "该兑换码已达总使用次数上限" };
  }

  const maxPerUser = row.max_per_user === undefined || row.max_per_user === null ? 1 : Number(row.max_per_user) || 0;
  let userUsedCount = 0;
  if (userId && userId > 0) {
    const cntRow = await db
      .prepare(`SELECT COUNT(*) AS cnt FROM redeem_claims WHERE code_id = ? AND user_id = ?`)
      .bind(row.id, userId)
      .first();
    userUsedCount = Number(cntRow?.cnt || 0);
    if (maxPerUser > 0 && userUsedCount >= maxPerUser) {
      return {
        ok: false,
        error:
          maxPerUser === 1
            ? "该兑换码每人限用 1 次，你已经使用过了"
            : `该兑换码每人限用 ${maxPerUser} 次，你已达到上限`,
      };
    }
  }

  return { ok: true, existingClaim: null, userUsedCount };
}

export async function consumeRedeemCodeAtomic(db, row, now) {
  const maxUses = Number(row.max_uses) || 0;
  const sql =
    maxUses > 0
      ? `UPDATE redeem_codes SET used_count = used_count + 1, updated_at = ? WHERE id = ? AND used_count < max_uses AND status = 'active'`
      : `UPDATE redeem_codes SET used_count = used_count + 1, updated_at = ? WHERE id = ? AND status = 'active'`;
  const upd = await db.prepare(sql).bind(now, row.id).run();
  return !!(upd.meta && upd.meta.changes > 0);
}

export async function lookupValidRedeemForOrder(db, rawCode, userId, todayStr) {
  const code = normalizeRedeemCode(rawCode);
  if (!code) return { empty: true };
  await ensureRedeemSchema(db);

  const row = await db.prepare(`SELECT * FROM redeem_codes WHERE code = ?`).bind(code).first();
  if (!row) return { ok: false, code, error: "兑换码不存在" };
  if (row.status !== "active") return { ok: false, code, error: "该兑换码已停用" };
  if (row.expires_at && row.expires_at < todayStr) {
    return { ok: false, code, error: `该兑换码已于 ${row.expires_at} 过期` };
  }

  const quota = await checkRedeemQuota(db, row, userId, { allowExistingClaim: true });
  if (!quota.ok) {
    return { ok: false, code, error: quota.error };
  }

  return { ok: true, code, row, existingClaim: quota.existingClaim };
}
