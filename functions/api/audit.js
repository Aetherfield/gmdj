import { json, err } from "../_lib/http.js";
import { getSessionUser, hasPerm } from "../_lib/rbac.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);
  if (!hasPerm(user, "audit:read")) return err("仅超管可查看审计日志", 403);

  const res = await env.DB.prepare(`SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100`).all();
  return json({ logs: res.results || [] });
}
