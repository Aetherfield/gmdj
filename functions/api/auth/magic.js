import { buildCookie } from "../../_lib/http.js";
import { cleanEmail, nowIso } from "../../_lib/validate.js";
import { sha256Hex, randomHex, signSessionToken } from "../../_lib/crypto.js";
import { SESSION_COOKIE, getSessionSecret } from "../../_lib/rbac.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return new Response("DB not bound", { status: 500 });
  const u = new URL(request.url);
  const token = u.searchParams.get("token") || "";
  const email = cleanEmail(u.searchParams.get("email") || "");
  if (!token || !email) {
    return new Response("链接参数不完整", { status: 400 });
  }

  const tokenHash = await sha256Hex(token);
  const now = nowIso();
  const tok = await env.DB.prepare(
    `SELECT id, expires_at, used_at FROM email_tokens
     WHERE email = ? AND purpose = 'login' AND token_hash = ?
     ORDER BY id DESC LIMIT 1`
  )
    .bind(email, tokenHash)
    .first();

  if (!tok || tok.used_at || tok.expires_at <= now) {
    return new Response("登录链接已失效或已被使用，请重新发送。", {
      status: 400,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const user = await env.DB.prepare(`SELECT id, status FROM users WHERE email = ?`).bind(email).first();
  if (!user || user.status !== "active") {
    return new Response("账号不存在或已停用", { status: 403 });
  }

  const sid = randomHex(24);
  const exp = new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString();
  await env.DB.batch([
    env.DB.prepare(`UPDATE email_tokens SET used_at = ? WHERE id = ?`).bind(now, tok.id),
    env.DB.prepare(`INSERT INTO sessions (id, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)`).bind(sid, user.id, exp, now),
  ]);

  const signed = await signSessionToken(sid, getSessionSecret(env));
  return new Response(null, {
    status: 302,
    headers: {
      Location: `${u.origin}/#me`,
      "Set-Cookie": buildCookie(SESSION_COOKIE, signed, 30 * 24 * 3600, request),
    },
  });
}
