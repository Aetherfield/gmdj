import { json, err, readJson } from "../_lib/http.js";
import { getSessionUser, hasPerm } from "../_lib/rbac.js";
import { ROLES, nowIso } from "../_lib/validate.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);
  if (!hasPerm(user, "messages:read")) return err("无权查看站内信", 403);

  const res = await env.DB.prepare(
    `SELECT m.*, o.order_code
     FROM messages m LEFT JOIN orders o ON o.id = m.order_id
     WHERE m.recipient_user_id = ?
        OR (m.recipient_user_id IS NULL AND m.recipient_role = ?)
        OR m.sender_user_id = ?
     ORDER BY m.id DESC LIMIT 100`
  )
    .bind(user.id, user.role, user.id)
    .all();

  return json({ messages: res.results || [] });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);
  if (!hasPerm(user, "messages:send")) return err("无权发送站内信", 403);

  let b;
  try {
    b = await readJson(request, 16384);
  } catch (e) {
    return err(e.message, e.status || 400);
  }

  const title = String(b.title || "").trim().slice(0, 80);
  const body = String(b.body || "").trim().slice(0, 1500);
  if (!title || !body) return err("标题和内容不能为空", 400);

  let recipientUserId = b.recipient_user_id ? parseInt(b.recipient_user_id, 10) : null;
  let recipientRole = ROLES.includes(b.recipient_role) ? b.recipient_role : null;

  // 非客服/超管用户默认只能给客服发送站内信
  if (!hasPerm(user, "orders:manage")) {
    recipientUserId = null;
    recipientRole = "cs";
  }
  if (!recipientUserId && !recipientRole) {
    recipientRole = "cs";
  }

  const orderId = b.order_id ? parseInt(b.order_id, 10) : null;
  const res = await env.DB.prepare(
    `INSERT INTO messages (sender_user_id, sender_name, recipient_user_id, recipient_role, order_id, title, body, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
  )
    .bind(user.id || null, user.display_name || user.email, recipientUserId, recipientRole, orderId, title, body, nowIso())
    .run();

  return json({ ok: true, id: res.meta.last_row_id }, 201);
}

export async function onRequestPatch({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);

  let b;
  try {
    b = await readJson(request, 4096);
  } catch (e) {
    return err(e.message, e.status || 400);
  }
  if (b.all) {
    await env.DB.prepare(
      `UPDATE messages SET is_read = 1
       WHERE is_read = 0 AND (recipient_user_id = ? OR (recipient_user_id IS NULL AND recipient_role = ?))`
    )
      .bind(user.id, user.role)
      .run();
  } else if (b.id) {
    await env.DB.prepare(
      `UPDATE messages SET is_read = 1
       WHERE id = ? AND (recipient_user_id = ? OR (recipient_user_id IS NULL AND recipient_role = ?))`
    )
      .bind(parseInt(b.id, 10), user.id, user.role)
      .run();
  }
  return json({ ok: true });
}
