import { parseCookies } from "./http.js";
import { verifySessionToken, sameSecret } from "./crypto.js";

export const SESSION_COOKIE = "gmdj_session";

// === 8 大模块 · 56 个原子权限点字典（前后端共用元数据） ===
export const PERMISSION_GROUPS = [
  {
    key: "orders",
    label: "订单与财务",
    perms: [
      { key: "orders:read_all", label: "查看全站订单", desc: "查看所有老板的订单列表与进度" },
      { key: "orders:read_assigned", label: "查看指派订单", desc: "查看派给自己的打手订单" },
      { key: "orders:read_own", label: "查看本人订单", desc: "查看自己下单的订单记录" },
      { key: "orders:read_contact", label: "查看老板联系方式", desc: "查看订单中的老板微信/邮箱等联系信息" },
      { key: "orders:create", label: "前台下单", desc: "在前台选购在售套餐并下单" },
      { key: "orders:create_on_behalf", label: "代客/下架套餐下单", desc: "代指定老板下单或下已下架套餐" },
      { key: "orders:assign", label: "指派/更换打手", desc: "为订单分配或调整 1 号/2 号打手" },
      { key: "orders:status", label: "修改订单状态", desc: "推进订单状态（待派单/进行中/已完成/取消等）" },
      { key: "orders:payment", label: "修改收款/退款", desc: "修改收款状态、退款状态与收款备注" },
      { key: "orders:event_write", label: "记录打单进度", desc: "填写撤离金额、B站录像与战绩截图" },
      { key: "orders:bomb_write", label: "登记炸单加保底", desc: "记录炸单事件并自动叠加保底" },
      { key: "orders:aff_read", label: "查看 AFF 推广信息", desc: "查看订单关联的 AFF 推广人及证明材料" },
      { key: "orders:aff_write", label: "编辑 AFF 推广信息", desc: "登记或修改 AFF 推广人及文本/图片证明" },
      { key: "orders:settlement_read", label: "查看内部分账抽成", desc: "查看平台 10%、AFF 5% 与打手 50-50 分成明细" },
    ],
  },
  {
    key: "members",
    label: "打手与成员",
    perms: [
      { key: "members:create", label: "新增打手档案", desc: "在后台新增打手成员卡片" },
      { key: "members:edit_basic", label: "编辑打手基础资料", desc: "改游戏 ID、头衔、端、常玩干员与排序" },
      { key: "members:edit_stats", label: "编辑打手战绩数据", desc: "改绝密/机密 KD、战损比与撤离率" },
      { key: "members:edit_media", label: "编辑打手头像截图", desc: "修改打手头像和战绩截图列表" },
      { key: "members:edit_dep", label: "修改押金状态", desc: "改未缴/已缴/免押状态" },
      { key: "members:edit_asm", label: "修改考核状态", desc: "改考核结果与考核录像链接" },
      { key: "members:bind_user", label: "绑定站内账号", desc: "将打手档案关联或解绑站内登录账号" },
      { key: "members:edit_own", label: "自助编辑本人档案", desc: "打手修改自己绑定的打手资料与战绩" },
      { key: "members:delete", label: "删除/下架打手", desc: "软删除打手档案" },
      { key: "members:ascend", label: "一键飞升（双清）", desc: "一键设为免押且免考" },
    ],
  },
  {
    key: "packages",
    label: "套餐与脚本",
    perms: [
      { key: "packages:create", label: "新建套餐", desc: "新增新的代肝/护航套餐" },
      { key: "packages:edit_basic", label: "编辑套餐基础信息", desc: "改标题、标签、简介、封面、规则与排序" },
      { key: "packages:edit_price", label: "编辑套餐价格保底", desc: "改基础价格、原价、基础保底与炸单加保底" },
      { key: "packages:toggle_status", label: "上下架套餐", desc: "切换套餐在售/下架状态" },
      { key: "packages:script_read", label: "查看计价脚本", desc: "查看套餐的 once/changed 动态脚本源码" },
      { key: "packages:script_edit", label: "编辑脚本与试算", desc: "修改 once/changed 动态脚本并运行草稿试算" },
      { key: "packages:delete", label: "删除套餐", desc: "永久删除套餐记录" },
    ],
  },
  {
    key: "redeem",
    label: "兑换码",
    perms: [
      { key: "redeem:read_codes", label: "查看兑换码列表", desc: "查看后台兑换码、批次与剩余次数" },
      { key: "redeem:read_claims", label: "查看核销记录", desc: "查看全站用户的领取与核销历史" },
      { key: "redeem:create_single", label: "手写/单个创建", desc: "通过手写或粘贴创建兑换码" },
      { key: "redeem:create_batch", label: "批量生成/导入TXT", desc: "自动批量生成或导入 TXT 兑换码" },
      { key: "redeem:export", label: "多选导出/复制", desc: "导出选中兑换码为 TXT/CSV 或批量复制" },
      { key: "redeem:toggle_code", label: "启停兑换码", desc: "启用或停用单个/批量兑换码" },
      { key: "redeem:mark_claim", label: "标记/撤回核销", desc: "手动切换用户兑换记录的核销状态" },
      { key: "redeem:delete", label: "删除兑换码", desc: "单个或批量删除兑换码" },
    ],
  },
  {
    key: "users",
    label: "用户与角色",
    perms: [
      { key: "users:read", label: "查看用户列表", desc: "查看全站注册用户、邮箱与绑定状态" },
      { key: "users:create", label: "后台创建用户", desc: "直接创建新账号并指定角色与密码" },
      { key: "users:edit_profile", label: "修改用户资料", desc: "修改他人昵称等基础信息" },
      { key: "users:edit_role", label: "变更用户角色", desc: "修改用户的所属角色组" },
      { key: "users:toggle_status", label: "启停用户账号", desc: "启用或禁用用户并强制下线" },
      { key: "users:reset_password", label: "重置他人密码", desc: "后台直接重设他人登录密码" },
      { key: "users:edit_perms", label: "配置单人细权限", desc: "对单个用户额外授予或收回指定权限" },
      { key: "roles:manage", label: "管理角色组", desc: "新建、编辑、删除自定义角色组及默认权限" },
    ],
  },
  {
    key: "messages",
    label: "站内信",
    perms: [
      { key: "messages:read", label: "查看本人会话", desc: "查看自己参与的站内信会话" },
      { key: "messages:read_all", label: "查看全站会话", desc: "审计查看任意用户的站内信会话" },
      { key: "messages:send", label: "发送与回复站内信", desc: "发起私信或在会话中回复" },
      { key: "messages:broadcast_role", label: "按角色组群发", desc: "向全体客服、全体打手等角色组群发消息" },
      { key: "messages:manage_thread", label: "管理任意会话", desc: "关闭/重开会话、增删会话参与者" },
    ],
  },
  {
    key: "settings",
    label: "站点设置",
    perms: [
      { key: "settings:edit_text", label: "编辑站点文案", desc: "修改口号、公告、规则、关于我们与微信号" },
      { key: "settings:edit_media", label: "编辑站点图片", desc: "修改首页头图 Banner 与客服二维码" },
    ],
  },
  {
    key: "system",
    label: "媒体与审计",
    perms: [
      { key: "img:upload", label: "上传图片资源", desc: "上传头像、截图、封面、AFF 证明图等" },
      { key: "audit:read", label: "查看审计日志", desc: "查看后台所有敏感操作审计记录" },
    ],
  },
];

export const ALL_PERMISSIONS = PERMISSION_GROUPS.flatMap((g) => g.perms.map((p) => p.key));
export const ALL_PERMISSION_SET = new Set(ALL_PERMISSIONS);

// 拥有其中任意一项即可进入 /#/admin 后台
export const ADMIN_PANEL_PERMS = [
  "packages:create",
  "packages:edit_basic",
  "packages:edit_price",
  "packages:toggle_status",
  "packages:script_read",
  "packages:script_edit",
  "packages:delete",
  "members:create",
  "members:edit_basic",
  "members:edit_stats",
  "members:edit_media",
  "members:edit_dep",
  "members:edit_asm",
  "members:bind_user",
  "members:delete",
  "members:ascend",
  "redeem:read_codes",
  "redeem:read_claims",
  "redeem:create_single",
  "redeem:create_batch",
  "users:read",
  "users:create",
  "roles:manage",
  "settings:edit_text",
  "settings:edit_media",
  "audit:read",
];

// 内置 4 个系统角色默认权限包（兼容现有角色行为）
export const DEFAULT_SYSTEM_ROLES = [
  {
    key: "superadmin",
    name: "超管",
    description: "系统最高管理员，默认拥有全部细粒度权限",
    is_system: 1,
    perms: [...ALL_PERMISSIONS],
  },
  {
    key: "cs",
    name: "客服",
    description: "日常接单、派单、打手管理、套餐与兑换码运营",
    is_system: 1,
    perms: [
      "orders:read_all",
      "orders:read_contact",
      "orders:create",
      "orders:create_on_behalf",
      "orders:assign",
      "orders:status",
      "orders:payment",
      "orders:event_write",
      "orders:bomb_write",
      "orders:aff_read",
      "orders:aff_write",
      "orders:settlement_read",
      "members:create",
      "members:edit_basic",
      "members:edit_stats",
      "members:edit_media",
      "members:edit_dep",
      "members:edit_asm",
      "members:bind_user",
      "members:delete",
      "packages:create",
      "packages:edit_basic",
      "packages:edit_price",
      "packages:toggle_status",
      "packages:script_read",
      "packages:script_edit",
      "packages:delete",
      "redeem:read_codes",
      "redeem:read_claims",
      "redeem:create_single",
      "redeem:create_batch",
      "redeem:export",
      "redeem:toggle_code",
      "redeem:mark_claim",
      "redeem:delete",
      "messages:read",
      "messages:send",
      "messages:broadcast_role",
      "messages:manage_thread",
      "img:upload",
    ],
  },
  {
    key: "hitter",
    name: "打手",
    description: "查看指派给自己的订单、记录打单进度与自助维护本人档案",
    is_system: 1,
    perms: [
      "orders:read_assigned",
      "orders:event_write",
      "orders:bomb_write",
      "orders:settlement_read",
      "members:edit_own",
      "messages:read",
      "messages:send",
      "img:upload",
    ],
  },
  {
    key: "boss",
    name: "老板",
    description: "前台下单、查看自己订单与收发站内信",
    is_system: 1,
    perms: ["orders:create", "orders:read_own", "messages:read", "messages:send"],
  },
];

const DEFAULT_ROLE_MAP = new Map(DEFAULT_SYSTEM_ROLES.map((r) => [r.key, r]));

export function parsePermList(raw) {
  if (Array.isArray(raw)) {
    return [...new Set(raw.filter((x) => typeof x === "string" && ALL_PERMISSION_SET.has(x)))];
  }
  if (typeof raw === "string" && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return [...new Set(parsed.filter((x) => typeof x === "string" && ALL_PERMISSION_SET.has(x)))];
      }
    } catch {
      // Ignore malformed JSON
    }
  }
  return [];
}

/**
 * 纯函数：计算最终生效权限集合
 * 规则：superadmin 恒定全权限；其他角色 = (rolePerms ∪ grantPerms) \ denyPerms
 */
export function resolveEffectivePerms({ role, rolePerms = [], grantPerms = [], denyPerms = [] }) {
  if (role === "superadmin") {
    return [...ALL_PERMISSIONS];
  }
  const set = new Set(parsePermList(rolePerms));
  for (const p of parsePermList(grantPerms)) set.add(p);
  for (const p of parsePermList(denyPerms)) set.delete(p);
  return [...set];
}

let rbacInitialized = false;

export async function ensureRbacSchema(db) {
  if (!db || rbacInitialized) return;
  await db
    .prepare(
      `CREATE TABLE IF NOT EXISTS roles (
        key TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL DEFAULT '',
        is_system INTEGER NOT NULL DEFAULT 0,
        perms_json TEXT NOT NULL DEFAULT '[]',
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`
    )
    .run();

  const userCols = await db.prepare(`PRAGMA table_info(users)`).all();
  const colNames = new Set((userCols.results || []).map((c) => c.name));
  if (!colNames.has("perms_grant_json")) {
    await db.prepare(`ALTER TABLE users ADD COLUMN perms_grant_json TEXT NOT NULL DEFAULT '[]'`).run();
  }
  if (!colNames.has("perms_deny_json")) {
    await db.prepare(`ALTER TABLE users ADD COLUMN perms_deny_json TEXT NOT NULL DEFAULT '[]'`).run();
  }

  const now = new Date().toISOString();
  await db.batch(
    DEFAULT_SYSTEM_ROLES.map((r) =>
      db
        .prepare(
          `INSERT OR IGNORE INTO roles (key, name, description, is_system, perms_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(r.key, r.name, r.description, r.is_system, JSON.stringify(r.perms), now, now)
    )
  );

  rbacInitialized = true;
}

export async function listRoles(db) {
  await ensureRbacSchema(db);
  const res = await db
    .prepare(`SELECT key, name, description, is_system, perms_json, created_at, updated_at FROM roles ORDER BY is_system DESC, key ASC`)
    .all();
  return (res.results || []).map((r) => ({
    key: r.key,
    name: r.name,
    description: r.description || "",
    is_system: !!r.is_system,
    perms: r.key === "superadmin" ? [...ALL_PERMISSIONS] : parsePermList(r.perms_json),
    created_at: r.created_at,
    updated_at: r.updated_at,
  }));
}

export async function getRoleByKey(db, roleKey) {
  await ensureRbacSchema(db);
  const row = await db
    .prepare(`SELECT key, name, description, is_system, perms_json FROM roles WHERE key = ?`)
    .bind(roleKey)
    .first();
  if (row) {
    return {
      key: row.key,
      name: row.name,
      description: row.description || "",
      is_system: !!row.is_system,
      perms: row.key === "superadmin" ? [...ALL_PERMISSIONS] : parsePermList(row.perms_json),
    };
  }
  const fallback = DEFAULT_ROLE_MAP.get(roleKey);
  if (fallback) {
    return { ...fallback, is_system: !!fallback.is_system, perms: [...fallback.perms] };
  }
  return null;
}

export function hasPerm(user, perm) {
  if (!user || user.status !== "active") return false;
  if (user.role === "superadmin") return true;
  if (user._permSet instanceof Set) return user._permSet.has(perm);
  if (Array.isArray(user.permissions)) return user.permissions.includes(perm);
  const fallback = DEFAULT_ROLE_MAP.get(user.role);
  return !!(fallback && fallback.perms.includes(perm));
}

export function hasAnyPerm(user, perms) {
  if (!user || user.status !== "active") return false;
  if (user.role === "superadmin") return true;
  return perms.some((p) => hasPerm(user, p));
}

export function canGrantPerms(actor, perms) {
  if (!actor || actor.status !== "active") return false;
  if (actor.role === "superadmin") return true;
  return perms.every((p) => hasPerm(actor, p));
}

export function getSessionSecret(env) {
  return env.SESSION_SECRET || env.ADMIN_PASSWORD || "";
}

export async function getSessionUser(request, env) {
  if (env.DB) {
    await ensureRbacSchema(env.DB);
  }

  // 1. 优先检查 Session Cookie
  const cookies = parseCookies(request);
  const token = cookies[SESSION_COOKIE];
  const secret = getSessionSecret(env);
  if (token && secret && env.DB) {
    const sid = await verifySessionToken(token, secret);
    if (sid) {
      const row = await env.DB.prepare(
        `SELECT u.id, u.email, u.display_name, u.role, u.status, u.email_verified,
                u.perms_grant_json, u.perms_deny_json,
                r.name AS role_name, r.perms_json AS role_perms_json,
                s.expires_at
         FROM sessions s
         JOIN users u ON u.id = s.user_id
         LEFT JOIN roles r ON r.key = u.role
         WHERE s.id = ?`
      )
        .bind(sid)
        .first();
      if (row && row.status === "active" && row.expires_at > new Date().toISOString()) {
        const fallbackRole = DEFAULT_ROLE_MAP.get(row.role);
        const rolePerms = row.role_perms_json ? parsePermList(row.role_perms_json) : fallbackRole?.perms || [];
        const grantPerms = parsePermList(row.perms_grant_json);
        const denyPerms = parsePermList(row.perms_deny_json);
        const permissions = resolveEffectivePerms({
          role: row.role,
          rolePerms,
          grantPerms,
          denyPerms,
        });
        const userObj = {
          id: row.id,
          email: row.email,
          display_name: row.display_name,
          role: row.role,
          role_name: row.role_name || fallbackRole?.name || row.role,
          status: row.status,
          email_verified: !!row.email_verified,
          permissions,
          perms_grant: grantPerms,
          perms_deny: denyPerms,
          session_id: sid,
          via: "session",
        };
        Object.defineProperty(userObj, "_permSet", { value: new Set(permissions), enumerable: false });
        return userObj;
      }
    }
  }

  // 2. 兼容旧版 Bearer ADMIN_PASSWORD（作为超管应急通道）
  const auth = request.headers.get("Authorization") || "";
  const m = /^Bearer (.+)$/.exec(auth);
  if (m && env.ADMIN_PASSWORD && (await sameSecret(m[1], env.ADMIN_PASSWORD))) {
    const userObj = {
      id: 0,
      email: "admin@local",
      display_name: "超管(应急口令)",
      role: "superadmin",
      role_name: "超管",
      status: "active",
      email_verified: true,
      permissions: [...ALL_PERMISSIONS],
      perms_grant: [],
      perms_deny: [],
      via: "bearer",
    };
    Object.defineProperty(userObj, "_permSet", { value: new Set(ALL_PERMISSIONS), enumerable: false });
    return userObj;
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
