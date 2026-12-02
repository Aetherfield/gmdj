import { json, err, readJson, buildCookie } from "../../_lib/http.js";
import { isValidEmail, cleanEmail, nowIso } from "../../_lib/validate.js";
import { hashPassword, sha256Hex, randomHex, signSessionToken, sameSecret } from "../../_lib/crypto.js";
import { SESSION_COOKIE, getSessionSecret } from "../../_lib/rbac.js";

export async function onRequestPost({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库 (DB)", 500);
  let body;
  try {
    body = await readJson(request, 8192);
  } catch (e) {
    return err(e.message, e.status || 400);
  }

  const email = cleanEmail(body.email);
  const code = String(body.code || "").trim();
  const password = String(body.password || "");
  const displayName = String(body.display_name || "").trim().slice(0, 32) || email.split("@")[0];

  if (!isValidEmail(email)) return err("邮箱格式不正确", 400);
  if (!/^\d{6}$/.test(code)) return err("请输入 6 位数字验证码", 400);
  if (password.length < 6 || password.length > 72) return err("密码长度需在 6～72 位之间", 400);

  const existing = await env.DB.prepare(`SELECT id FROM users WHERE email = ?`).bind(email).first();
  if (existing) return err("该邮箱已注册", 409);

  const codeHash = await sha256Hex(code);
  const now = nowIso();
  const tok = await env.DB.prepare(
    `SELECT id, expires_at, used_at FROM email_tokens
     WHERE email = ? AND purpose = 'register' AND code_hash = ?
     ORDER BY id DESC LIMIT 1`
  )
    .bind(email, codeHash)
    .first();

  if (!tok || tok.used_at || tok.expires_at <= now) {
    return err("验证码无效或已过期", 400);
  }

  // 若尚无超管且传入了正确的 ADMIN_PASSWORD，则直接激活为首位超管
  let role = "boss";
  if (body.admin_password && env.ADMIN_PASSWORD && (await sameSecret(body.admin_password, env.ADMIN_PASSWORD))) {
    const adminCnt = await env.DB.prepare(`SELECT COUNT(*) AS c FROM users WHERE role = 'superadmin'`).first();
    if (!adminCnt || adminCnt.c === 0) role = "superadmin";
  }

  const pwHash = await hashPassword(password);
  const sid = randomHex(24);
  const exp = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();

  await env.DB.prepare(`UPDATE email_tokens SET used_at = ? WHERE id = ?`).bind(now, tok.id).run();
  const ins = await env.DB.prepare(
    `INSERT INTO users (email, display_name, password_hash, role, status, email_verified, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'active', 1, ?, ?)`
  )
    .bind(email, displayName, pwHash, role, now, now)
    .run();

  const userId = ins.meta.last_row_id;
  await env.DB.prepare(`INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)`)
    .bind(sid, userId, exp, now)
    .run();

  const secret = getSessionSecret(env);
  const signed = await signSessionToken(sid, secret);
  return json(
    {
      ok: true,
      user: { id: userId, email, display_name: displayName, role, status: "active", email_verified: true },
    },
    201,
    { "Set-Cookie": buildCookie(SESSION_COOKIE, signed, 30 * 24 * 3600, request) }
  );
}
