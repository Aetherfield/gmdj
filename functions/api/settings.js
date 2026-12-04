import { json, err, readJson } from "../_lib/http.js";
import { getSessionUser, hasAnyPerm, hasPerm, writeAuditLog } from "../_lib/rbac.js";
import { cleanImgUrl, nowIso } from "../_lib/validate.js";

const TEXT_KEYS = ["slogan", "notice", "rules", "wechat", "about"];
const MEDIA_KEYS = ["banner", "qr"];
const ALLOWED_KEYS = [...TEXT_KEYS, ...MEDIA_KEYS];

export async function onRequestPut({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);
  if (!hasAnyPerm(user, ["settings:edit_text", "settings:edit_media"])) {
    return err("无权修改站点设置", 403);
  }

  let body;
  try {
    body = await readJson(request, 500000);
  } catch (e) {
    return err(e.message, e.status || 400);
  }

  const canText = hasPerm(user, "settings:edit_text");
  const canMedia = hasPerm(user, "settings:edit_media");

  const curRows = await env.DB.prepare(`SELECT key, value FROM settings`).all();
  const curMap = Object.fromEntries((curRows.results || []).map((r) => [r.key, r.value]));

  const now = nowIso();
  const stmts = [];
  const changedKeys = [];
  for (const k of ALLOWED_KEYS) {
    if (body[k] === undefined) continue;
    const isMedia = MEDIA_KEYS.includes(k);
    let val = String(body[k] ?? "");
    if (isMedia) val = val ? cleanImgUrl(val) : "";
    if (val === String(curMap[k] ?? "")) continue;

    if (isMedia && !canMedia) return err("缺少「编辑站点图片」权限，无法修改头图或二维码", 403);
    if (!isMedia && !canText) return err("缺少「编辑站点文案」权限，无法修改站点文字配置", 403);

    changedKeys.push(k);
    stmts.push(
      env.DB.prepare(`INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)`).bind(k, val, now)
    );
  }
  if (stmts.length > 0) {
    await env.DB.batch(stmts);
    await writeAuditLog(env.DB, user, "settings_update", "settings", "global", { keys: changedKeys });
  }
  return json({ ok: true });
}
