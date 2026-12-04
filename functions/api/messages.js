import { json, err, readJson } from "../_lib/http.js";
import { getSessionUser, hasPerm } from "../_lib/rbac.js";
import { ROLES, nowIso } from "../_lib/validate.js";
import { ensureMessageSchema } from "../_lib/messages-schema.js";

async function canAccessThread(db, threadId, user) {
  if (hasPerm(user, "messages:read_all")) return true;
  const uid = user.id || 0;
  const row = await db
    .prepare(
      `SELECT 1 AS ok FROM message_participants
       WHERE thread_id = ? AND (user_id = ? OR role_group = ?)
       LIMIT 1`
    )
    .bind(threadId, uid, user.role)
    .first();
  if (row) return true;
  const creator = await db
    .prepare(`SELECT 1 AS ok FROM message_threads WHERE id = ? AND creator_user_id = ?`)
    .bind(threadId, uid)
    .first();
  return !!creator;
}

async function loadParticipantsMap(db, threadIds) {
  if (!threadIds.length) return new Map();
  const ph = threadIds.map(() => "?").join(",");
  const res = await db
    .prepare(
      `SELECT p.thread_id, p.user_id, p.role_group, u.display_name, u.role AS user_role
       FROM message_participants p
       LEFT JOIN users u ON u.id = p.user_id
       WHERE p.thread_id IN (${ph})
       ORDER BY p.id ASC`
    )
    .bind(...threadIds)
    .all();
  const map = new Map();
  for (const r of res.results || []) {
    if (!map.has(r.thread_id)) map.set(r.thread_id, []);
    map.get(r.thread_id).push({
      user_id: r.user_id || null,
      display_name: r.display_name || null,
      user_role: r.user_role || null,
      role_group: r.role_group || null,
    });
  }
  return map;
}

export async function onRequestGet({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);
  if (!hasPerm(user, "messages:read")) return err("无权查看站内信", 403);

  await ensureMessageSchema(env.DB);
  const url = new URL(request.url);
  const threadId = parseInt(url.searchParams.get("thread_id") || "", 10);
  const uid = user.id || 0;

  // 单个讨论串详情（含全部楼层与参与者），并自动标记当前用户已读
  if (threadId) {
    const allowed = await canAccessThread(env.DB, threadId, user);
    if (!allowed) return err("无权访问该站内信讨论串", 403);

    const [thread, postsRes, partMap] = await Promise.all([
      env.DB.prepare(
        `SELECT t.*, o.order_code
         FROM message_threads t
         LEFT JOIN orders o ON o.id = t.order_id
         WHERE t.id = ?`
      )
        .bind(threadId)
        .first(),
      env.DB.prepare(`SELECT * FROM message_posts WHERE thread_id = ? ORDER BY id ASC`).bind(threadId).all(),
      loadParticipantsMap(env.DB, [threadId]),
    ]);
    if (!thread) return err("讨论串不存在", 404);

    const posts = postsRes.results || [];
    const maxPostId = posts.length ? posts[posts.length - 1].id : 0;
    if (maxPostId > 0) {
      await env.DB.prepare(
        `INSERT OR REPLACE INTO message_reads (thread_id, user_id, last_read_post_id, updated_at)
         VALUES (?, ?, ?, ?)`
      )
        .bind(threadId, uid, maxPostId, nowIso())
        .run();
    }

    return json({
      thread: {
        ...thread,
        participants: partMap.get(threadId) || [],
        unread_count: 0,
      },
      posts,
    });
  }

  // 讨论串列表 + 可选通信录（仅公开安全字段 id / display_name / role）
  const [threadsRes, dirRes] = await Promise.all([
    env.DB.prepare(
      `SELECT t.*,
              o.order_code,
              COALESCE(r.last_read_post_id, 0) AS last_read_post_id,
              (SELECT COUNT(*) FROM message_posts mp WHERE mp.thread_id = t.id AND mp.id > COALESCE(r.last_read_post_id, 0)) AS unread_count,
              (SELECT mp.body FROM message_posts mp WHERE mp.thread_id = t.id ORDER BY mp.id DESC LIMIT 1) AS last_post_body,
              (SELECT mp.author_name FROM message_posts mp WHERE mp.thread_id = t.id ORDER BY mp.id DESC LIMIT 1) AS last_post_author
       FROM message_threads t
       LEFT JOIN orders o ON o.id = t.order_id
       LEFT JOIN message_reads r ON r.thread_id = t.id AND r.user_id = ?
       WHERE t.creator_user_id = ?
          OR EXISTS (
            SELECT 1 FROM message_participants p
            WHERE p.thread_id = t.id AND (p.user_id = ? OR p.role_group = ?)
          )
       ORDER BY t.last_post_at DESC, t.id DESC
       LIMIT 100`
    )
      .bind(uid, uid, uid, user.role)
      .all(),
    env.DB.prepare(`SELECT id, display_name, role FROM users WHERE status = 'active' ORDER BY id ASC LIMIT 200`).all(),
  ]);

  const rawThreads = threadsRes.results || [];
  const partMap = await loadParticipantsMap(
    env.DB,
    rawThreads.map((t) => t.id)
  );

  const threads = rawThreads.map((t) => ({
    ...t,
    participants: partMap.get(t.id) || [],
  }));

  return json({
    threads,
    directory_users: dirRes.results || [],
  });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);
  if (!hasPerm(user, "messages:send")) return err("无权发送站内信", 403);

  await ensureMessageSchema(env.DB);
  let b;
  try {
    b = await readJson(request, 32768);
  } catch (e) {
    return err(e.message, e.status || 400);
  }

  const uid = user.id || 0;
  const now = nowIso();
  const body = String(b.body || "").trim().slice(0, 3000);
  if (!body) return err("消息内容不能为空", 400);

  // 1. 回复已有讨论串
  const threadId = parseInt(b.thread_id || "", 10);
  if (threadId) {
    const allowed = await canAccessThread(env.DB, threadId, user);
    if (!allowed) return err("你不在该讨论串中，无法回复", 403);

    const thread = await env.DB.prepare(`SELECT id, status FROM message_threads WHERE id = ?`).bind(threadId).first();
    if (!thread) return err("讨论串不存在", 404);
    if (thread.status === "closed" && !hasPerm(user, "messages:manage_thread")) {
      return err("该讨论串已关闭，仅客服或超管可继续回复", 403);
    }

    const pIns = await env.DB.prepare(
      `INSERT INTO message_posts (thread_id, author_user_id, author_name, author_role, body, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
      .bind(threadId, uid || null, user.display_name || user.email, user.role, body, now)
      .run();
    const postId = pIns.meta.last_row_id;

    await env.DB.batch([
      env.DB.prepare(
        `UPDATE message_threads SET post_count = post_count + 1, last_post_at = ?, updated_at = ? WHERE id = ?`
      ).bind(now, now, threadId),
      env.DB.prepare(
        `INSERT OR REPLACE INTO message_reads (thread_id, user_id, last_read_post_id, updated_at) VALUES (?, ?, ?, ?)`
      ).bind(threadId, uid, postId, now),
    ]);

    return json({ ok: true, thread_id: threadId, post_id: postId }, 201);
  }

  // 2. 新建多用户 / 用户组讨论串
  const title = String(b.title || "").trim().slice(0, 100);
  if (!title) return err("主题标题不能为空", 400);

  const canBroadcastAll = hasPerm(user, "messages:broadcast_role");
  const allowedGroups = canBroadcastAll ? ROLES : ["cs", "superadmin"];

  const rawRoles = Array.isArray(b.recipient_roles)
    ? b.recipient_roles
    : b.recipient_role
      ? [b.recipient_role]
      : [];
  const recipientRoles = [...new Set(rawRoles.filter((r) => allowedGroups.includes(r)))];

  const rawUserIds = Array.isArray(b.recipient_user_ids)
    ? b.recipient_user_ids
    : b.recipient_user_id
      ? [b.recipient_user_id]
      : [];
  const recipientUserIds = [
    ...new Set(rawUserIds.map((x) => parseInt(x, 10)).filter((x) => Number.isInteger(x) && x > 0)),
  ];

  if (!recipientRoles.length && !recipientUserIds.length) {
    return err("请至少选择一位收件人或一个用户组", 400);
  }

  const orderId = b.order_id ? parseInt(b.order_id, 10) : null;
  const tIns = await env.DB.prepare(
    `INSERT INTO message_threads (title, creator_user_id, creator_name, order_id, status, post_count, last_post_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, 'open', 1, ?, ?, ?)`
  )
    .bind(title, uid || null, user.display_name || user.email, orderId, now, now, now)
    .run();
  const newThreadId = tIns.meta.last_row_id;

  const pIns = await env.DB.prepare(
    `INSERT INTO message_posts (thread_id, author_user_id, author_name, author_role, body, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(newThreadId, uid || null, user.display_name || user.email, user.role, body, now)
    .run();
  const firstPostId = pIns.meta.last_row_id;

  const allUserIds = new Set(recipientUserIds);
  if (uid > 0) allUserIds.add(uid);

  const stmts = [
    env.DB.prepare(
      `INSERT OR REPLACE INTO message_reads (thread_id, user_id, last_read_post_id, updated_at) VALUES (?, ?, ?, ?)`
    ).bind(newThreadId, uid, firstPostId, now),
  ];

  for (const r of recipientRoles) {
    stmts.push(
      env.DB.prepare(
        `INSERT INTO message_participants (thread_id, user_id, role_group, added_by_user_id, created_at)
         VALUES (?, NULL, ?, ?, ?)`
      ).bind(newThreadId, r, uid || null, now)
    );
  }
  for (const targetUid of allUserIds) {
    stmts.push(
      env.DB.prepare(
        `INSERT INTO message_participants (thread_id, user_id, role_group, added_by_user_id, created_at)
         VALUES (?, ?, NULL, ?, ?)`
      ).bind(newThreadId, targetUid, uid || null, now)
    );
  }

  await env.DB.batch(stmts);
  return json({ ok: true, id: newThreadId, thread_id: newThreadId }, 201);
}

export async function onRequestPatch({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);

  await ensureMessageSchema(env.DB);
  let b;
  try {
    b = await readJson(request, 8192);
  } catch (e) {
    return err(e.message, e.status || 400);
  }

  const uid = user.id || 0;
  const now = nowIso();

  // 全部已读
  if (b.all || b.action === "mark_all_read") {
    const visible = await env.DB.prepare(
      `SELECT t.id, COALESCE((SELECT MAX(mp.id) FROM message_posts mp WHERE mp.thread_id = t.id), 0) AS max_pid
       FROM message_threads t
       WHERE t.creator_user_id = ?
          OR EXISTS (
            SELECT 1 FROM message_participants p
            WHERE p.thread_id = t.id AND (p.user_id = ? OR p.role_group = ?)
          )`
    )
      .bind(uid, uid, user.role)
      .all();
    const stmts = (visible.results || [])
      .filter((x) => x.max_pid > 0)
      .map((x) =>
        env.DB.prepare(
          `INSERT OR REPLACE INTO message_reads (thread_id, user_id, last_read_post_id, updated_at) VALUES (?, ?, ?, ?)`
        ).bind(x.id, uid, x.max_pid, now)
      );
    if (stmts.length) await env.DB.batch(stmts);
    return json({ ok: true });
  }

  const threadId = parseInt(b.thread_id || b.id || "", 10);
  if (!threadId) return err("缺少讨论串 ID", 400);
  const allowed = await canAccessThread(env.DB, threadId, user);
  if (!allowed) return err("无权操作该讨论串", 403);

  // 邀请新成员或用户组加入讨论串
  if (b.action === "add_participant") {
    const canBroadcastAll = hasPerm(user, "messages:broadcast_role");
    const allowedGroups = canBroadcastAll ? ROLES : ["cs", "superadmin"];

    if (b.role_group) {
      if (!allowedGroups.includes(b.role_group)) return err("无权邀请该用户组", 403);
      const exists = await env.DB.prepare(
        `SELECT 1 FROM message_participants WHERE thread_id = ? AND role_group = ?`
      )
        .bind(threadId, b.role_group)
        .first();
      if (!exists) {
        await env.DB.prepare(
          `INSERT INTO message_participants (thread_id, user_id, role_group, added_by_user_id, created_at)
           VALUES (?, NULL, ?, ?, ?)`
        )
          .bind(threadId, b.role_group, uid || null, now)
          .run();
      }
      return json({ ok: true });
    }

    const targetUid = parseInt(b.user_id || "", 10);
    if (!targetUid) return err("请选择要邀请的用户或用户组", 400);
    const exists = await env.DB.prepare(
      `SELECT 1 FROM message_participants WHERE thread_id = ? AND user_id = ?`
    )
      .bind(threadId, targetUid)
      .first();
    if (!exists) {
      await env.DB.prepare(
        `INSERT INTO message_participants (thread_id, user_id, role_group, added_by_user_id, created_at)
         VALUES (?, ?, NULL, ?, ?)`
      )
        .bind(threadId, targetUid, uid || null, now)
        .run();
    }
    return json({ ok: true });
  }

  // 移除参与者（仅发起人或客服/超管）
  if (b.action === "remove_participant") {
    const thread = await env.DB.prepare(`SELECT creator_user_id FROM message_threads WHERE id = ?`).bind(threadId).first();
    if (!thread) return err("讨论串不存在", 404);
    if (thread.creator_user_id !== uid && !hasPerm(user, "messages:manage_thread")) {
      return err("仅发起人或客服/超管可移除参与者", 403);
    }
    if (b.role_group) {
      await env.DB.prepare(`DELETE FROM message_participants WHERE thread_id = ? AND role_group = ?`)
        .bind(threadId, b.role_group)
        .run();
    } else if (b.user_id) {
      await env.DB.prepare(`DELETE FROM message_participants WHERE thread_id = ? AND user_id = ?`)
        .bind(threadId, parseInt(b.user_id, 10))
        .run();
    }
    return json({ ok: true });
  }

  // 关闭/重新开启讨论串
  if (b.action === "toggle_status") {
    const thread = await env.DB.prepare(`SELECT creator_user_id, status FROM message_threads WHERE id = ?`).bind(threadId).first();
    if (!thread) return err("讨论串不存在", 404);
    if (thread.creator_user_id !== uid && !hasPerm(user, "messages:manage_thread")) {
      return err("仅发起人或客服/超管可更改讨论串状态", 403);
    }
    const nextStatus = b.status === "closed" ? "closed" : "open";
    await env.DB.prepare(`UPDATE message_threads SET status = ?, updated_at = ? WHERE id = ?`)
      .bind(nextStatus, now, threadId)
      .run();
    return json({ ok: true, status: nextStatus });
  }

  return json({ ok: true });
}
