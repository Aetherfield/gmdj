import { json, err, readJson } from "../_lib/http.js";
import {
  canGrantPerms,
  ensureRbacSchema,
  getRoleByKey,
  getSessionUser,
  hasAnyPerm,
  hasPerm,
  parsePermList,
  resolveEffectivePerms,
  writeAuditLog,
} from "../_lib/rbac.js";
import { cleanEmail, isValidEmail, nowIso } from "../_lib/validate.js";
import { hashPassword } from "../_lib/crypto.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  await ensureRbacSchema(env.DB);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);

  if (hasPerm(user, "users:read")) {
    const res = await env.DB.prepare(
      `SELECT u.id, u.email, u.display_name, u.role, u.status, u.created_at,
              u.perms_grant_json, u.perms_deny_json,
              r.name AS role_name, r.perms_json AS role_perms_json,
              m.id AS member_id, m.game_id AS member_game_id
       FROM users u
       LEFT JOIN roles r ON r.key = u.role
       LEFT JOIN members m ON m.user_id = u.id AND m.is_active = 1
       ORDER BY u.id DESC LIMIT 200`
    ).all();
    const users = (res.results || []).map((u) => {
      const grant = parsePermList(u.perms_grant_json);
      const deny = parsePermList(u.perms_deny_json);
      const rolePerms = parsePermList(u.role_perms_json);
      return {
        id: u.id,
        email: u.email,
        display_name: u.display_name,
        role: u.role,
        role_name: u.role_name || u.role,
        status: u.status,
        created_at: u.created_at,
        member_id: u.member_id,
        member_game_id: u.member_game_id,
        perms_grant: grant,
        perms_deny: deny,
        effective_perms_count: resolveEffectivePerms({
          role: u.role,
          rolePerms,
          grantPerms: grant,
          denyPerms: deny,
        }).length,
      };
    });
    return json({ users });
  }

  if (hasAnyPerm(user, ["orders:assign", "orders:create_on_behalf", "members:bind_user", "messages:broadcast_role"])) {
    const res = await env.DB.prepare(
      `SELECT u.id, u.display_name, u.role, r.name AS role_name
       FROM users u LEFT JOIN roles r ON r.key = u.role
       WHERE u.status = 'active' ORDER BY u.id DESC LIMIT 200`
    ).all();
    return json({ users: res.results || [] });
  }

  return err("无权查看用户列表", 403);
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  await ensureRbacSchema(env.DB);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);
  if (!hasPerm(user, "users:create")) return err("缺少「后台创建用户」权限", 403);

  let b;
  try {
    b = await readJson(request, 8192);
  } catch (e) {
    return err(e.message, e.status || 400);
  }

  const email = cleanEmail(b.email);
  const password = String(b.password || "");
  const displayName = String(b.display_name || "").trim().slice(0, 32) || email.split("@")[0];
  const roleKey = String(b.role || "boss").trim().toLowerCase();
  const status = b.status === "disabled" ? "disabled" : "active";

  if (!isValidEmail(email)) return err("请输入有效的邮箱地址", 400);
  if (password.length < 6 || password.length > 72) return err("密码长度需在 6～72 位之间", 400);

  const roleRow = await getRoleByKey(env.DB, roleKey);
  if (!roleRow) return err(`无效的角色：${roleKey}`, 400);
  if (roleKey === "superadmin" && user.role !== "superadmin") {
    return err("仅超管可创建超管账号", 403);
  }
  if (!canGrantPerms(user, roleRow.perms)) {
    return err("不可创建拥有超出自身权限的角色账号", 403);
  }

  const existing = await env.DB.prepare(`SELECT id FROM users WHERE email = ?`).bind(email).first();
  if (existing) return err("该邮箱已被注册", 409);

  const pwHash = await hashPassword(password);
  const now = nowIso();
  const res = await env.DB.prepare(
    `INSERT INTO users (email, display_name, password_hash, role, status, email_verified, perms_grant_json, perms_deny_json, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 1, '[]', '[]', ?, ?)`
  )
    .bind(email, displayName, pwHash, roleKey, status, now, now)
    .run();

  const newId = res.meta.last_row_id;
  await writeAuditLog(env.DB, user, "user_create", "user", newId, { email, display_name: displayName, role: roleKey, status });
  return json({ ok: true, id: newId }, 201);
}

export async function onRequestPatch({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  await ensureRbacSchema(env.DB);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);
  if (
    !hasAnyPerm(user, [
      "users:edit_profile",
      "users:edit_role",
      "users:toggle_status",
      "users:reset_password",
      "users:edit_perms",
    ])
  ) {
    return err("无权修改用户信息", 403);
  }

  let b;
  try {
    b = await readJson(request, 32768);
  } catch (e) {
    return err(e.message, e.status || 400);
  }
  const targetId = parseInt(b.id, 10);
  if (!targetId) return err("缺少用户 ID", 400);

  const target = await env.DB.prepare(`SELECT * FROM users WHERE id = ?`).bind(targetId).first();
  if (!target) return err("用户不存在", 404);

  const nextName =
    b.display_name !== undefined ? String(b.display_name || "").trim().slice(0, 32) || target.display_name : target.display_name;
  const nextRole = b.role !== undefined ? String(b.role || "").trim().toLowerCase() : target.role;
  const nextStatus = b.status !== undefined && ["active", "disabled"].includes(b.status) ? b.status : target.status;
  const newPassword = b.password !== undefined ? String(b.password) : "";

  const curGrant = parsePermList(target.perms_grant_json);
  const curDeny = parsePermList(target.perms_deny_json);
  const nextGrant = b.perms_grant !== undefined ? parsePermList(b.perms_grant) : curGrant;
  const nextDeny = b.perms_deny !== undefined ? parsePermList(b.perms_deny) : curDeny;
  // 互斥清理：若同时在 grant 和 deny，保留在 deny
  const denySet = new Set(nextDeny);
  const cleanGrant = nextGrant.filter((p) => !denySet.has(p));

  const nameChanged = nextName !== target.display_name;
  const roleChanged = nextRole !== target.role;
  const statusChanged = nextStatus !== target.status;
  const permsChanged =
    JSON.stringify([...cleanGrant].sort()) !== JSON.stringify([...curGrant].sort()) ||
    JSON.stringify([...nextDeny].sort()) !== JSON.stringify([...curDeny].sort());

  if (nameChanged && !hasPerm(user, "users:edit_profile")) return err("缺少「修改用户资料」权限", 403);
  if (roleChanged && !hasPerm(user, "users:edit_role")) return err("缺少「变更用户角色」权限", 403);
  if (statusChanged && !hasPerm(user, "users:toggle_status")) return err("缺少「启停用户账号」权限", 403);
  if (newPassword && !hasPerm(user, "users:reset_password")) return err("缺少「重置他人密码」权限", 403);
  if (permsChanged && !hasPerm(user, "users:edit_perms")) return err("缺少「配置单人细权限」权限", 403);

  if (target.role === "superadmin" && user.role !== "superadmin") {
    return err("仅超管可修改超管账号", 403);
  }

  if (targetId === user.id && (nextStatus === "disabled" || (roleChanged && nextRole !== "superadmin"))) {
    return err("不能停用或降级当前正在操作的账号", 400);
  }

  if (target.role === "superadmin" && (nextStatus === "disabled" || (roleChanged && nextRole !== "superadmin"))) {
    const cnt = await env.DB.prepare(`SELECT COUNT(*) AS c FROM users WHERE role = 'superadmin' AND status = 'active'`).first();
    if (Number(cnt?.c || 0) <= 1) {
      return err("不能停用或降级全站最后一个活跃超管", 400);
    }
  }

  if (roleChanged) {
    const roleRow = await getRoleByKey(env.DB, nextRole);
    if (!roleRow) return err(`无效的角色：${nextRole}`, 400);
    if (nextRole === "superadmin" && user.role !== "superadmin") {
      return err("仅超管可授予超管角色", 403);
    }
    if (!canGrantPerms(user, roleRow.perms)) {
      return err("不可分配拥有超出自身权限的角色", 403);
    }
  }

  if (permsChanged) {
    if (nextRole === "superadmin") {
      return err("超管恒定拥有全部权限，无需单独配置覆写", 400);
    }
    const newlyGranted = cleanGrant.filter((p) => !curGrant.includes(p));
    if (!canGrantPerms(user, newlyGranted)) {
      return err("不可授予超出自身拥有的权限", 403);
    }
  }

  if (newPassword && (newPassword.length < 6 || newPassword.length > 72)) {
    return err("新密码长度需在 6～72 位之间", 400);
  }

  const now = nowIso();
  const stmts = [];
  if (newPassword) {
    const pwHash = await hashPassword(newPassword);
    stmts.push(
      env.DB.prepare(
        `UPDATE users SET display_name = ?, role = ?, status = ?, password_hash = ?, perms_grant_json = ?, perms_deny_json = ?, updated_at = ? WHERE id = ?`
      ).bind(
        nextName,
        nextRole,
        nextStatus,
        pwHash,
        JSON.stringify(cleanGrant),
        JSON.stringify(nextDeny),
        now,
        targetId
      )
    );
    if (targetId !== user.id) {
      stmts.push(env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(targetId));
    }
  } else {
    stmts.push(
      env.DB.prepare(
        `UPDATE users SET display_name = ?, role = ?, status = ?, perms_grant_json = ?, perms_deny_json = ?, updated_at = ? WHERE id = ?`
      ).bind(
        nextName,
        nextRole,
        nextStatus,
        JSON.stringify(cleanGrant),
        JSON.stringify(nextDeny),
        now,
        targetId
      )
    );
  }
  if (nextStatus === "disabled") {
    stmts.push(env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(targetId));
  }
  await env.DB.batch(stmts);

  const action = permsChanged
    ? "user_perms_update"
    : newPassword
      ? "user_password_update"
      : "user_role_update";
  await writeAuditLog(env.DB, user, action, "user", targetId, {
    email: target.email,
    before: { role: target.role, status: target.status, grant: curGrant.length, deny: curDeny.length },
    after: { role: nextRole, status: nextStatus, grant: cleanGrant.length, deny: nextDeny.length },
    password_changed: !!newPassword,
  });

  return json({ ok: true });
}
