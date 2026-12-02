import { json, err, readJson } from "../../_lib/http.js";
import { isValidEmail, cleanEmail, nowIso } from "../../_lib/validate.js";
import { randomDigits, randomHex, sha256Hex } from "../../_lib/crypto.js";
import { sendMail } from "../../_lib/smtp.js";

export async function onRequestPost({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库 (DB)", 500);
  let body;
  try {
    body = await readJson(request, 8192);
  } catch (e) {
    return err(e.message, e.status || 400);
  }

  const email = cleanEmail(body.email);
  const purpose = ["register", "login", "reset"].includes(body.purpose) ? body.purpose : "login";
  if (!isValidEmail(email)) return err("请输入有效的邮箱地址", 400);

  const now = Date.now();
  const nowStr = new Date(now).toISOString();

  // 60 秒频控
  const recent = await env.DB.prepare(
    `SELECT created_at FROM email_tokens WHERE email = ? AND purpose = ? ORDER BY id DESC LIMIT 1`
  )
    .bind(email, purpose)
    .first();
  if (recent && now - Date.parse(recent.created_at) < 60 * 1000) {
    return err("发送太频繁，请 60 秒后再试", 429);
  }

  const existingUser = await env.DB.prepare(`SELECT id, status FROM users WHERE email = ?`).bind(email).first();
  if (purpose === "register" && existingUser) {
    return err("该邮箱已注册，请直接登录", 409);
  }
  if ((purpose === "login" || purpose === "reset") && !existingUser) {
    return err("该邮箱尚未注册，请先注册账号", 404);
  }
  if (existingUser && existingUser.status !== "active") {
    return err("该账号已被停用，请联系管理员", 403);
  }

  const code = randomDigits(6);
  const magicToken = randomHex(24);
  const [codeHash, tokenHash] = await Promise.all([sha256Hex(code), sha256Hex(magicToken)]);
  const expiresAt = new Date(now + 10 * 60 * 1000).toISOString();

  await env.DB.prepare(
    `INSERT INTO email_tokens (email, purpose, code_hash, token_hash, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(email, purpose, codeHash, tokenHash, expiresAt, nowStr)
    .run();

  const origin = new URL(request.url).origin;
  const magicUrl = `${origin}/api/auth/magic?token=${encodeURIComponent(magicToken)}&email=${encodeURIComponent(email)}`;
  const label = purpose === "register" ? "注册验证" : purpose === "reset" ? "重置密码" : "快捷登录";

  try {
    await sendMail(env, {
      to: email,
      subject: `[棍母电竞] ${label}验证码：${code}`,
      text: `你的${label}验证码是：${code}（10 分钟内有效）。\n\n${purpose === "login" ? `也可以直接点击免密登录链接：\n${magicUrl}\n` : ""}如非本人操作请忽略。`,
      html: `<div style="font-family:sans-serif;line-height:1.7;color:#1f2329">
        <h2 style="margin:0 0 8px">棍母电竞 · ${label}</h2>
        <p>你的 6 位验证码为：<strong style="font-size:22px;letter-spacing:3px;color:#2f7cf6">${code}</strong>（10 分钟内有效）</p>
        ${purpose === "login" ? `<p><a href="${magicUrl}" style="display:inline-block;padding:10px 18px;background:#2f7cf6;color:#fff;text-decoration:none;border-radius:8px">点击一键登录</a></p>` : ""}
        <p style="font-size:12px;color:#8a919c">如非本人操作，请忽略此邮件。</p>
      </div>`,
    });
  } catch (e) {
    return err("邮件发送失败：" + (e?.message || "SMTP 错误"), 502);
  }

  return json({ ok: true, message: "验证码已发送，请查收邮箱（注意检查垃圾箱）" });
}
