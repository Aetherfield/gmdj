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

  let existingClaim = null;
  if (userId && userId > 0) {
    existingClaim = await db
      .prepare(`SELECT * FROM redeem_claims WHERE code_id = ? AND user_id = ?`)
      .bind(row.id, userId)
      .first();
    if (existingClaim && existingClaim.status === "used") {
      return { ok: false, code, error: "你已经在其他订单使用过这个兑换码" };
    }
  }

  if (!existingClaim && row.used_count >= row.max_uses) {
    return { ok: false, code, error: "该兑换码已被领完" };
  }

  return { ok: true, code, row, existingClaim };
}
