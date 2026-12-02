import { json, err, readJson, buildCookie } from "../../_lib/http.js";
import { cleanEmail, isValidEmail, nowIso } from "../../_lib/validate.js";
import { verifyPassword, sha256Hex, randomHex, signSessionToken, sameSecret } from "../../_lib/crypto.js";
import { SESSION_COOKIE, getSessionSecret } from "../../_lib/rbac.js";

export async function onRequestPost({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库 (DB)", 500);
  let body;
  try {
    body = await readJson(request, 8192);
  } catch (e) {
    return err(e.message, e.status || 400);
  }

  // 支持旧版管理员应急口令登录（无邮箱时使用）
  if (!body.email && body.admin_password) {
    if (env.ADMIN_PASSWORD && (await sameSecret(body.admin_password, env.ADMIN_PASSWORD))) {
      return json({
        ok: true,
        user: { id: 0, email: "admin@local", display_name: "超管(应急口令)", role: "superadmin", status: "active" },
        via: "bearer",
      });
    }
    return err("管理员密码错误", 401);
  }

  const email = cleanEmail(body.email);
  if (!isValidEmail(email)) return err("请输入有效邮箱", 400);

  const user = await env.DB.prepare(
    `SELECT id, email, display_name, password_hash, role, status, email_verified FROM users WHERE email = ?`
  )
    .bind(email)
    .first();

  if (!user) return err("账号不存在", 401);
  if (user.status !== "active") return err("该账号已被停用", 403);

  const now = nowIso();
  if (body.code) {
    const codeHash = await sha256Hex(String(body.code).trim());
    const tok = await env.DB.prepare(
      `SELECT id, expires_at, used_at FROM email_tokens
       WHERE email = ? AND purpose = 'login' AND code_hash = ?
       ORDER BY id DESC LIMIT 1`
    )
      .bind(email, codeHash)
      .first();
    if (!tok || tok.used_at || tok.expires_at <= now) {
      return err("验证码无效或已过期", 401);
    }
    await env.DB.prepare(`UPDATE email_tokens SET used_at = ? WHERE id = ?`).bind(now, tok.id).run();
  } else {
    const ok = await verifyPassword(String(body.password || ""), user.password_hash);
    if (!ok) return err("邮箱或密码错误", 401);
  }

  const sid = randomHex(24);
  const exp = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
  await env.DB.prepare(`INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)`)
    .bind(sid, user.id, exp, now)
    .run();

  const signed = await signSessionToken(sid, getSessionSecret(env));
  return json(
    {
      ok: true,
      user: {
        id: user.id,
        email: user.email,
        display_name: user.display_name,
        role: user.role,
        status: user.status,
        email_verified: !!user.email_verified,
      },
    },
    200,
    { "Set-Cookie": buildCookie(SESSION_COOKIE, signed, 30 * 24 * 3600, request) }
  );
}
