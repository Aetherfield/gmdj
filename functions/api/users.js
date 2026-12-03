import { json, err, readJson } from "../_lib/http.js";
import { getSessionUser, hasPerm, writeAuditLog } from "../_lib/rbac.js";
import { ROLES, cleanEmail, isValidEmail, nowIso } from "../_lib/validate.js";
import { hashPassword } from "../_lib/crypto.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);

  if (hasPerm(user, "users:manage")) {
    const res = await env.DB.prepare(
      `SELECT u.id, u.email, u.display_name, u.role, u.status, u.created_at, m.id AS member_id, m.game_id AS member_game_id
       FROM users u LEFT JOIN members m ON m.user_id = u.id AND m.is_active = 1
       ORDER BY u.id DESC LIMIT 200`
    ).all();
    return json({ users: res.results || [] });
  }

  if (hasPerm(user, "orders:manage")) {
    const res = await env.DB.prepare(
      `SELECT id, display_name, role FROM users WHERE status = 'active' ORDER BY id DESC LIMIT 200`
    ).all();
    return json({ users: res.results || [] });
  }

  return err("无权查看用户列表", 403);
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);
  if (!hasPerm(user, "users:manage")) return err("仅超管可创建用户", 403);

  let b;
  try {
    b = await readJson(request, 8192);
  } catch (e) {
    return err(e.message, e.status || 400);
  }

  const email = cleanEmail(b.email);
  const password = String(b.password || "");
  const displayName = String(b.display_name || "").trim().slice(0, 32) || email.split("@")[0];
  const role = ROLES.includes(b.role) ? b.role : "boss";
  const status = b.status === "disabled" ? "disabled" : "active";

  if (!isValidEmail(email)) return err("请输入有效的邮箱地址", 400);
  if (password.length < 6 || password.length > 72) return err("密码长度需在 6～72 位之间", 400);

  const existing = await env.DB.prepare(`SELECT id FROM users WHERE email = ?`).bind(email).first();
  if (existing) return err("该邮箱已被注册", 409);

  const pwHash = await hashPassword(password);
  const now = nowIso();
  const res = await env.DB.prepare(
    `INSERT INTO users (email, display_name, password_hash, role, status, email_verified, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 1, ?, ?)`
  )
    .bind(email, displayName, pwHash, role, status, now, now)
    .run();

  const newId = res.meta.last_row_id;
  await writeAuditLog(env.DB, user, "user_create", "user", newId, { email, display_name: displayName, role, status });
  return json({ ok: true, id: newId }, 201);
}

export async function onRequestPatch({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);
  if (!hasPerm(user, "users:manage")) return err("仅超管可管理用户角色与状态", 403);

  let b;
  try {
    b = await readJson(request, 8192);
  } catch (e) {
    return err(e.message, e.status || 400);
  }
  const targetId = parseInt(b.id, 10);
  if (!targetId) return err("缺少用户 ID", 400);
  if (targetId === user.id && (b.status === "disabled" || (b.role && b.role !== "superadmin"))) {
    return err("不能停用或降级当前正在操作的超管账号", 400);
  }

  const target = await env.DB.prepare(`SELECT * FROM users WHERE id = ?`).bind(targetId).first();
  if (!target) return err("用户不存在", 404);

  const newRole = ROLES.includes(b.role) ? b.role : target.role;
  const newStatus = ["active", "disabled"].includes(b.status) ? b.status : target.status;
  const newPassword = b.password !== undefined ? String(b.password) : "";
  if (newPassword && (newPassword.length < 6 || newPassword.length > 72)) {
    return err("新密码长度需在 6～72 位之间", 400);
  }
  const now = nowIso();

  const stmts = [];
  if (newPassword) {
    const pwHash = await hashPassword(newPassword);
    stmts.push(
      env.DB.prepare(`UPDATE users SET role = ?, status = ?, password_hash = ?, updated_at = ? WHERE id = ?`).bind(
        newRole,
        newStatus,
        pwHash,
        now,
        targetId
      )
    );
    if (targetId !== user.id) {
      stmts.push(env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(targetId));
    }
  } else {
    stmts.push(
      env.DB.prepare(`UPDATE users SET role = ?, status = ?, updated_at = ? WHERE id = ?`).bind(
        newRole,
        newStatus,
        now,
        targetId
      )
    );
  }
  if (newStatus === "disabled") {
    stmts.push(env.DB.prepare(`DELETE FROM sessions WHERE user_id = ?`).bind(targetId));
  }
  await env.DB.batch(stmts);

  await writeAuditLog(env.DB, user, newPassword ? "user_password_update" : "user_role_update", "user", targetId, {
    email: target.email,
    before: { role: target.role, status: target.status },
    after: { role: newRole, status: newStatus },
    password_changed: !!newPassword,
  });

  return json({ ok: true });
}
