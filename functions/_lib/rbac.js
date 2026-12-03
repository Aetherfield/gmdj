import { parseCookies } from "./http.js";
import { verifySessionToken, sameSecret } from "./crypto.js";

export const SESSION_COOKIE = "gmdj_session";

// 集中式权限表：新增权限只改这里
const ROLE_PERMS = {
  superadmin: new Set([
    "settings:write",
    "packages:write",
    "members:write_all",
    "members:write_dep_asm",
    "members:ascend",
    "orders:create",
    "orders:read_all",
    "orders:manage",
    "orders:event_write",
    "messages:read",
    "messages:send",
    "users:manage",
    "audit:read",
    "redeem:manage",
    "img:upload",
  ]),
  cs: new Set([
    "packages:write",
    "members:write_all",
    "members:write_dep_asm",
    "orders:create",
    "orders:read_all",
    "orders:manage",
    "orders:event_write",
    "messages:read",
    "messages:send",
    "img:upload",
    "redeem:manage",
  ]),
  hitter: new Set([
    "members:write_own",
    "orders:read_assigned",
    "orders:event_write",
    "messages:read",
    "messages:send",
    "img:upload",
  ]),
  boss: new Set([
    "orders:create",
    "orders:read_own",
    "messages:read",
    "messages:send",
  ]),
};

export function hasPerm(user, perm) {
  if (!user || user.status !== "active") return false;
  const set = ROLE_PERMS[user.role];
  return !!(set && set.has(perm));
}

export function getSessionSecret(env) {
  return env.SESSION_SECRET || env.ADMIN_PASSWORD || "";
}

export async function getSessionUser(request, env) {
  // 1. 优先检查 Session Cookie
  const cookies = parseCookies(request);
  const token = cookies[SESSION_COOKIE];
  const secret = getSessionSecret(env);
  if (token && secret && env.DB) {
    const sid = await verifySessionToken(token, secret);
    if (sid) {
      const row = await env.DB.prepare(
        `SELECT u.id, u.email, u.display_name, u.role, u.status, u.email_verified, s.expires_at
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         WHERE s.id = ?`
      )
        .bind(sid)
        .first();
      if (row && row.status === "active" && row.expires_at > new Date().toISOString()) {
        return {
          id: row.id,
          email: row.email,
          display_name: row.display_name,
          role: row.role,
          status: row.status,
          email_verified: !!row.email_verified,
          session_id: sid,
          via: "session",
        };
      }
    }
  }

  // 2. 兼容旧版 Bearer ADMIN_PASSWORD（作为超管应急通道）
  const auth = request.headers.get("Authorization") || "";
  const m = /^Bearer (.+)$/.exec(auth);
  if (m && env.ADMIN_PASSWORD && (await sameSecret(m[1], env.ADMIN_PASSWORD))) {
    return {
      id: 0,
      email: "admin@local",
      display_name: "超管(应急口令)",
      role: "superadmin",
      status: "active",
      email_verified: true,
      via: "bearer",
    };
  }

  return null;
}

export async function writeAuditLog(db, actor, action, targetType, targetId, detailObj) {
  if (!db) return;
  await db
    .prepare(
      `INSERT INTO audit_logs (actor_user_id, actor_email, actor_role, action, target_type, target_id, detail_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .bind(
      actor?.id || null,
      actor?.email || "",
      actor?.role || "",
      action,
      targetType,
      String(targetId),
      JSON.stringify(detailObj || {}),
      new Date().toISOString()
    )
    .run();
}
