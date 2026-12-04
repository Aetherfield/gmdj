import { json, err, readJson } from "../_lib/http.js";
import { getSessionUser, hasAnyPerm, hasPerm, writeAuditLog } from "../_lib/rbac.js";
import { cleanImgUrl, nowIso } from "../_lib/validate.js";
import { ensureDynamicPackageSchema, seedCatalogV2 } from "../_lib/pricing.js";

export async function onRequestPost({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  await ensureDynamicPackageSchema(env.DB);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);

  let b;
  try {
    b = await readJson(request, 120000);
  } catch (e) {
    return err(e.message, e.status || 400);
  }

  if (b.action === "reset_catalog_v2") {
    if (!hasPerm(user, "packages:create") || !hasPerm(user, "packages:script_edit")) {
      return err("重置价目表需要「新建套餐」与「编辑脚本」权限", 403);
    }
    await seedCatalogV2(env.DB);
    await writeAuditLog(env.DB, user, "package_catalog_reset", "package", "all", { catalog: "v3_scripts" });
    return json({ ok: true, message: "已重置为新版 +10 元脚本价目表" });
  }

  if (!hasPerm(user, "packages:create")) return err("缺少「新建套餐」权限", 403);

  const title = String(b.title || "").trim();
  if (!title) return err("套餐名称不能为空", 400);
  const now = nowIso();
  const scriptOnce = String(b.script_once || "").slice(0, 12000);
  const scriptChanged = String(b.script_changed || "").slice(0, 12000);
  if ((scriptOnce.trim() || scriptChanged.trim()) && !hasPerm(user, "packages:script_edit")) {
    return err("缺少「编辑脚本」权限，新建套餐时请留空脚本", 403);
  }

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
  if (
    !hasAnyPerm(user, [
      "packages:edit_basic",
      "packages:edit_price",
      "packages:toggle_status",
      "packages:script_edit",
    ])
  ) {
    return err("无权编辑套餐", 403);
  }

  let b;
  try {
    b = await readJson(request, 120000);
  } catch (e) {
    return err(e.message, e.status || 400);
  }
  const id = parseInt(b.id, 10);
  if (!id) return err("缺少套餐 ID", 400);

  const cur = await env.DB.prepare(`SELECT * FROM packages WHERE id = ?`).bind(id).first();
  if (!cur) return err("套餐不存在", 404);

  const nextTitle = b.title !== undefined ? String(b.title || "").trim() : cur.title;
  if (!nextTitle) return err("套餐名称不能为空", 400);
  const nextTag = b.tag !== undefined ? String(b.tag || "").trim() : cur.tag;
  const nextDesc =
    b.desc !== undefined || b.description !== undefined
      ? String(b.desc ?? b.description ?? "").trim()
      : cur.description;
  const nextImg = b.img !== undefined ? cleanImgUrl(b.img || "") : cur.img;
  const nextRules = b.rules !== undefined ? String(b.rules || "") : cur.rules;
  const nextSort = b.sort_order !== undefined ? parseInt(b.sort_order, 10) || 0 : cur.sort_order;

  const nextPrice = b.price !== undefined ? String(b.price ?? "面议").trim() : cur.price;
  const nextOld =
    b.old !== undefined || b.old_price !== undefined
      ? String(b.old ?? b.old_price ?? "").trim()
      : cur.old_price;
  const nextBaseW = b.base_guarantee_w !== undefined ? parseFloat(b.base_guarantee_w) || 0 : cur.base_guarantee_w;
  const nextBombW = b.bomb_add_w !== undefined ? parseFloat(b.bomb_add_w) || 0 : cur.bomb_add_w;

  const nextStatus = b.status !== undefined ? (b.status === "off" ? "off" : "on") : cur.status;
  const nextOnce = b.script_once !== undefined ? String(b.script_once || "").slice(0, 12000) : cur.script_once || "";
  const nextChanged =
    b.script_changed !== undefined ? String(b.script_changed || "").slice(0, 12000) : cur.script_changed || "";

  const basicChanged =
    nextTitle !== cur.title ||
    nextTag !== cur.tag ||
    nextDesc !== cur.description ||
    nextImg !== cur.img ||
    nextRules !== cur.rules ||
    nextSort !== cur.sort_order;
  const priceChanged =
    nextPrice !== cur.price ||
    nextOld !== cur.old_price ||
    nextBaseW !== cur.base_guarantee_w ||
    nextBombW !== cur.bomb_add_w;
  const statusChanged = nextStatus !== cur.status;
  const scriptChanged = nextOnce !== (cur.script_once || "") || nextChanged !== (cur.script_changed || "");

  if (basicChanged && !hasPerm(user, "packages:edit_basic")) return err("缺少「编辑套餐基础信息」权限", 403);
  if (priceChanged && !hasPerm(user, "packages:edit_price")) return err("缺少「编辑套餐价格保底」权限", 403);
  if (statusChanged && !hasPerm(user, "packages:toggle_status")) return err("缺少「上下架套餐」权限", 403);
  if (scriptChanged && !hasPerm(user, "packages:script_edit")) return err("缺少「编辑计价脚本」权限", 403);

  await env.DB.prepare(
    `UPDATE packages SET title=?, tag=?, description=?, price=?, old_price=?, status=?, img=?, rules=?, base_guarantee_w=?, bomb_add_w=?, sort_order=?, script_once=?, script_changed=?, updated_at=? WHERE id=?`
  )
    .bind(
      nextTitle,
      nextTag,
      nextDesc,
      nextPrice,
      nextOld,
      nextStatus,
      nextImg,
      nextRules,
      nextBaseW,
      nextBombW,
      nextSort,
      nextOnce,
      nextChanged,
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
  if (!hasPerm(user, "packages:delete")) return err("缺少「删除套餐」权限", 403);

  const id = parseInt(new URL(request.url).searchParams.get("id") || "", 10);
  if (!id) return err("缺少套餐 ID", 400);
  await env.DB.prepare(`DELETE FROM packages WHERE id = ?`).bind(id).run();
  await writeAuditLog(env.DB, user, "package_delete", "package", id, {});
  return json({ ok: true });
}
