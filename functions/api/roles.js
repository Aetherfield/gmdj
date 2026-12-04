import { json, err, readJson } from "../_lib/http.js";
import {
  ALL_PERMISSIONS,
  PERMISSION_GROUPS,
  canGrantPerms,
  ensureRbacSchema,
  getRoleByKey,
  getSessionUser,
  hasAnyPerm,
  hasPerm,
  listRoles,
  parsePermList,
  writeAuditLog,
} from "../_lib/rbac.js";
import { nowIso } from "../_lib/validate.js";

function cleanRoleKey(raw) {
  return String(raw || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "")
    .slice(0, 32);
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);
  if (!hasAnyPerm(user, ["roles:manage", "users:read", "users:edit_role", "users:edit_perms"])) {
    return err("无权查看角色与权限字典", 403);
  }
  const roles = await listRoles(env.DB);
  return json({
    roles,
    permission_groups: PERMISSION_GROUPS,
    all_permissions: ALL_PERMISSIONS,
  });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  await ensureRbacSchema(env.DB);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);
  if (!hasPerm(user, "roles:manage")) return err("无权新建角色组", 403);

  let b;
  try {
    b = await readJson(request, 32768);
  } catch (e) {
    return err(e.message, e.status || 400);
  }

  const key = cleanRoleKey(b.key);
  const name = String(b.name || "").trim().slice(0, 24);
  const description = String(b.description || "").trim().slice(0, 120);
  const perms = parsePermList(b.perms);

  if (!key || key.length < 2) return err("角色标识需为 2~32 位小写字母、数字、- 或 _", 400);
  if (!name) return err("请填写角色名称", 400);
  if (!canGrantPerms(user, perms)) return err("不可授予超出自身拥有的权限", 403);

  const exists = await getRoleByKey(env.DB, key);
  if (exists) return err(`角色标识 ${key} 已存在`, 409);

  const now = nowIso();
  await env.DB.prepare(
    `INSERT INTO roles (key, name, description, is_system, perms_json, created_at, updated_at)
     VALUES (?, ?, ?, 0, ?, ?, ?)`
  )
    .bind(key, name, description, JSON.stringify(perms), now, now)
    .run();

  await writeAuditLog(env.DB, user, "role_create", "role", key, { name, perm_count: perms.length });
  return json({ ok: true, key }, 201);
}

export async function onRequestPatch({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  await ensureRbacSchema(env.DB);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);
  if (!hasPerm(user, "roles:manage")) return err("无权编辑角色组", 403);

  let b;
  try {
    b = await readJson(request, 32768);
  } catch (e) {
    return err(e.message, e.status || 400);
  }

  const key = cleanRoleKey(b.key);
  if (!key) return err("缺少角色标识", 400);
  if (key === "superadmin") return err("超管默认拥有全站最高权限，不可削减", 400);

  const cur = await getRoleByKey(env.DB, key);
  if (!cur) return err("角色不存在", 404);

  const nextName = b.name !== undefined ? String(b.name).trim().slice(0, 24) : cur.name;
  const nextDesc = b.description !== undefined ? String(b.description).trim().slice(0, 120) : cur.description;
  const nextPerms = b.perms !== undefined ? parsePermList(b.perms) : cur.perms;

  if (!nextName) return err("角色名称不能为空", 400);
  if (b.perms !== undefined) {
    const added = nextPerms.filter((p) => !cur.perms.includes(p));
    if (!canGrantPerms(user, added)) {
      return err("不可授予超出自身拥有的权限", 403);
    }
  }

  const now = nowIso();
  await env.DB.prepare(
    `UPDATE roles SET name = ?, description = ?, perms_json = ?, updated_at = ? WHERE key = ?`
  )
    .bind(nextName, nextDesc, JSON.stringify(nextPerms), now, key)
    .run();

  await writeAuditLog(env.DB, user, "role_update", "role", key, {
    name: nextName,
    before_count: cur.perms.length,
    after_count: nextPerms.length,
  });
  return json({ ok: true });
}

export async function onRequestDelete({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  await ensureRbacSchema(env.DB);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);
  if (!hasPerm(user, "roles:manage")) return err("无权删除角色组", 403);

  const url = new URL(request.url);
  const key = cleanRoleKey(url.searchParams.get("key") || "");
  if (!key) return err("缺少角色标识", 400);

  const cur = await getRoleByKey(env.DB, key);
  if (!cur) return err("角色不存在", 404);
  if (cur.is_system) return err("内置系统角色不可删除", 400);

  const used = await env.DB.prepare(`SELECT COUNT(*) AS cnt FROM users WHERE role = ?`).bind(key).first();
  if (used && Number(used.cnt) > 0) {
    return err(`仍有 ${used.cnt} 个用户属于该角色，请先调整这些用户的角色后再删除`, 409);
  }

  await env.DB.prepare(`DELETE FROM roles WHERE key = ? AND is_system = 0`).bind(key).run();
  await writeAuditLog(env.DB, user, "role_delete", "role", key, { name: cur.name });
  return json({ ok: true });
}
