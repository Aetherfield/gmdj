export const ROLES = ["superadmin", "cs", "hitter", "boss"];
export const DEP_STATES = ["paid", "unpaid", "exempt"];
export const ASM_STATES = ["pass", "none", "fail", "exempt"];
export const ORDER_STATUSES = [
  "pending_pay",
  "pending_assign",
  "in_progress",
  "completed",
  "bombed",
  "refunded",
  "cancelled",
];
export const PAY_STATUSES = ["unpaid", "paid_offline", "refunded"];

export function isValidEmail(email) {
  const s = String(email || "").trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s) && s.length <= 160;
}

export function cleanEmail(email) {
  return String(email || "").trim().toLowerCase();
}

/**
 * 仅提取 B 站 BV 号并规范化为 https://www.bilibili.com/video/BVxxxxxxxxxx
 * 严格丢弃 ?p=、?t= 等分 P 和时间戳参数。
 */
export function normalizeBilibiliUrl(raw) {
  const s = String(raw || "").trim();
  if (!s) return { ok: true, url: "" };
  // 允许直接输入 BV 号，或包含 bilibili.com 域名且含 BV 号的 http(s) 链接
  const directBv = /^(BV[0-9A-Za-z]{10})$/.exec(s);
  if (directBv) {
    return { ok: true, url: `https://www.bilibili.com/video/${directBv[1]}` };
  }
  let u;
  try {
    u = new URL(s);
  } catch {
    return { ok: false, error: "请输入有效的 B 站视频链接或 BV 号" };
  }
  if (u.protocol !== "https:" && u.protocol !== "http:") {
    return { ok: false, error: "链接必须以 http(s) 开头" };
  }
  const host = u.hostname.toLowerCase();
  if (!/(^|\.)bilibili\.com$/.test(host)) {
    return { ok: false, error: "仅支持 B 站正式视频链接（bilibili.com），请勿使用短链或站外链接" };
  }
  const m = /\/(BV[0-9A-Za-z]{10})(?:\/|$|\?|#)/.exec(u.pathname);
  if (!m) {
    return { ok: false, error: "未能从 B 站链接中提取到 BV 号" };
  }
  return { ok: true, url: `https://www.bilibili.com/video/${m[1]}` };
}

export function cleanImgUrl(raw) {
  const s = String(raw || "").trim();
  if (!s) return "";
  if (/^\/api\/img\/[0-9a-f]{20}$/.test(s)) return s;
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(s) && s.length < 350000) return s;
  return "";
}

export function nowIso() {
  return new Date().toISOString();
}

export function todayCst() {
  return new Date(Date.now() + 8 * 3600 * 1000).toISOString().slice(0, 10);
}
