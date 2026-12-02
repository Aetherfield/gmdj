import { json, err, readJson } from "../_lib/http.js";
import { getSessionUser, hasPerm, writeAuditLog } from "../_lib/rbac.js";
import { cleanImgUrl, nowIso } from "../_lib/validate.js";

const ALLOWED_KEYS = ["slogan", "notice", "rules", "wechat", "about", "banner", "qr"];

export async function onRequestPut({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);
  if (!hasPerm(user, "settings:write")) return err("仅超管可修改站点设置", 403);

  let body;
  try {
    body = await readJson(request, 500000);
  } catch (e) {
    return err(e.message, e.status || 400);
  }

  const now = nowIso();
  const stmts = [];
  for (const k of ALLOWED_KEYS) {
    if (body[k] === undefined) continue;
    let val = String(body[k] ?? "");
    if (k === "banner" || k === "qr") {
      val = val ? cleanImgUrl(val) : "";
    }
    stmts.push(
      env.DB.prepare(`INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)`).bind(k, val, now)
    );
  }
  if (stmts.length > 0) {
    await env.DB.batch(stmts);
    await writeAuditLog(env.DB, user, "settings_update", "settings", "global", { keys: Object.keys(body) });
  }
  return json({ ok: true });
}
