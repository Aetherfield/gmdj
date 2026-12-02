import { json, err, readJson } from "../../_lib/http.js";
import { cleanEmail, isValidEmail, nowIso } from "../../_lib/validate.js";
import { sha256Hex, hashPassword } from "../../_lib/crypto.js";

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
  const newPassword = String(body.password || "");
  if (!isValidEmail(email)) return err("邮箱格式不正确", 400);
  if (!/^\d{6}$/.test(code)) return err("请输入 6 位数字验证码", 400);
  if (newPassword.length < 6 || newPassword.length > 72) return err("新密码长度需在 6～72 位之间", 400);

  const user = await env.DB.prepare(`SELECT id FROM users WHERE email = ?`).bind(email).first();
  if (!user) return err("账号不存在", 404);

  const codeHash = await sha256Hex(code);
  const now = nowIso();
  const tok = await env.DB.prepare(
    `SELECT id, expires_at, used_at FROM email_tokens
     WHERE email = ? AND purpose = 'reset' AND code_hash = ?
     ORDER BY id DESC LIMIT 1`
  )
    .bind(email, codeHash)
    .first();

  if (!tok || tok.used_at || tok.expires_at <= now) {
    return err("验证码无效或已过期", 400);
  }

  const pwHash = await hashPassword(newPassword);
  await env.DB.batch([
    env.DB.prepare(`UPDATE email_tokens SET used_at = ? WHERE id = ?`).bind(now, tok.id),
    env.DB.prepare(`UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`).bind(pwHash, now, user.id),
    env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(user.id),
  ]);

  return json({ ok: true, message: "密码已重置，请使用新密码登录" });
}
