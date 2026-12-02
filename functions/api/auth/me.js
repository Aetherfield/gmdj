import { json, err, readJson } from "../../_lib/http.js";
import { getSessionUser } from "../../_lib/rbac.js";
import { nowIso } from "../../_lib/validate.js";

export async function onRequestGet({ request, env }) {
  const user = await getSessionUser(request, env);
  if (!user) return json({ user: null });
  let member = null;
  let unread = 0;
  if (env.DB && user.id > 0) {
    member = await env.DB.prepare(`SELECT id, game_id, dep, asm FROM members WHERE user_id = ? AND is_active = 1`).bind(user.id).first();
    const uRow = await env.DB.prepare(
      `SELECT COUNT(*) AS c FROM messages
       WHERE is_read = 0 AND (recipient_user_id = ? OR (recipient_user_id IS NULL AND recipient_role = ?))`
    )
      .bind(user.id, user.role)
      .first();
    unread = uRow ? uRow.c : 0;
  }
  return json({ user, member, unread_messages: unread });
}

export async function onRequestPatch({ request, env }) {
  const user = await getSessionUser(request, env);
  if (!user || user.id <= 0) return err("请先登录", 401);
  let body;
  try {
    body = await readJson(request, 4096);
  } catch (e) {
    return err(e.message, e.status || 400);
  }
  const name = String(body.display_name || "").trim().slice(0, 32);
  if (!name) return err("昵称不能为空", 400);
  await env.DB.prepare(`UPDATE users SET display_name = ?, updated_at = ? WHERE id = ?`)
    .bind(name, nowIso(), user.id)
    .run();
  return json({ ok: true, display_name: name });
}
