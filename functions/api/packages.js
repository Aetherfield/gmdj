import { json, err, readJson } from "../_lib/http.js";
import { getSessionUser, hasPerm, writeAuditLog } from "../_lib/rbac.js";
import { cleanImgUrl, nowIso } from "../_lib/validate.js";
import { ensureDynamicPackageSchema, seedCatalogV2 } from "../_lib/pricing.js";

export async function onRequestPost({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  await ensureDynamicPackageSchema(env.DB);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);
  if (!hasPerm(user, "packages:write")) return err("无权编辑套餐", 403);

  let b;
  try {
    b = await readJson(request, 120000);
  } catch (e) {
    return err(e.message, e.status || 400);
  }

  if (b.action === "reset_catalog_v2") {
    await seedCatalogV2(env.DB);
    await writeAuditLog(env.DB, user, "package_catalog_reset", "package", "all", { catalog: "v3_scripts" });
    return json({ ok: true, message: "已重置为新版 +10 元脚本价目表" });
  }

  const title = String(b.title || "").trim();
  if (!title) return err("套餐名称不能为空", 400);
  const now = nowIso();
  const scriptOnce = String(b.script_once || "").slice(0, 12000);
  const scriptChanged = String(b.script_changed || "").slice(0, 12000);

  const res = await env.DB.prepare(
    `INSERT INTO packages (title, tag, description, price, old_price, status, img, rules, base_guarantee_w, bomb_add_w, sort_order, script_once, script_changed, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      title,
      String(b.tag || "").trim(),
      String(b.desc || b.description || "").trim(),
      String(b.price ?? "面议").trim(),
      String(b.old || b.old_price || "").trim(),
      b.status === "off" ? "off" : "on",
      cleanImgUrl(b.img || ""),
      String(b.rules || ""),
      parseFloat(b.base_guarantee_w) || 0,
      parseFloat(b.bomb_add_w) || 0,
      parseInt(b.sort_order, 10) || 0,
      scriptOnce,
      scriptChanged,
      now,
      now
    )
    .run();

  await writeAuditLog(env.DB, user, "package_create", "package", res.meta.last_row_id, { title });
  return json({ ok: true, id: res.meta.last_row_id }, 201);
}

export async function onRequestPut({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  await ensureDynamicPackageSchema(env.DB);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);
  if (!hasPerm(user, "packages:write")) return err("无权编辑套餐", 403);

  let b;
  try {
    b = await readJson(request, 120000);
  } catch (e) {
    return err(e.message, e.status || 400);
  }
  const id = parseInt(b.id, 10);
  if (!id) return err("缺少套餐 ID", 400);
  const title = String(b.title || "").trim();
  if (!title) return err("套餐名称不能为空", 400);
  const scriptOnce = String(b.script_once || "").slice(0, 12000);
  const scriptChanged = String(b.script_changed || "").slice(0, 12000);

  await env.DB.prepare(
    `UPDATE packages SET title=?, tag=?, description=?, price=?, old_price=?, status=?, img=?, rules=?, base_guarantee_w=?, bomb_add_w=?, sort_order=?, script_once=?, script_changed=?, updated_at=? WHERE id=?`
  )
    .bind(
      title,
      String(b.tag || "").trim(),
      String(b.desc || b.description || "").trim(),
      String(b.price ?? "面议").trim(),
      String(b.old || b.old_price || "").trim(),
      b.status === "off" ? "off" : "on",
      cleanImgUrl(b.img || ""),
      String(b.rules || ""),
      parseFloat(b.base_guarantee_w) || 0,
      parseFloat(b.bomb_add_w) || 0,
      parseInt(b.sort_order, 10) || 0,
      scriptOnce,
      scriptChanged,
      nowIso(),
      id
    )
    .run();

  return json({ ok: true });
}

export async function onRequestDelete({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);
  if (!hasPerm(user, "packages:write")) return err("无权删除套餐", 403);

  const id = parseInt(new URL(request.url).searchParams.get("id") || "", 10);
  if (!id) return err("缺少套餐 ID", 400);
  await env.DB.prepare(`DELETE FROM packages WHERE id = ?`).bind(id).run();
  await writeAuditLog(env.DB, user, "package_delete", "package", id, {});
  return json({ ok: true });
}
