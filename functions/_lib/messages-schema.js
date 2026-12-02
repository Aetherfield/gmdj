import { nowIso } from "./validate.js";

let initialized = false;

export async function ensureMessageSchema(db) {
  if (!db) return;
  if (!initialized) {
    await db.batch([
      db.prepare(`CREATE TABLE IF NOT EXISTS message_threads (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        title TEXT NOT NULL,
        creator_user_id INTEGER,
        creator_name TEXT NOT NULL DEFAULT '',
        order_id INTEGER,
        status TEXT NOT NULL DEFAULT 'open',
        post_count INTEGER NOT NULL DEFAULT 1,
        last_post_at TEXT NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`),
      db.prepare(`CREATE INDEX IF NOT EXISTS idx_msg_threads_last ON message_threads(last_post_at DESC)`),
      db.prepare(`CREATE TABLE IF NOT EXISTS message_participants (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        thread_id INTEGER NOT NULL,
        user_id INTEGER,
        role_group TEXT,
        added_by_user_id INTEGER,
        created_at TEXT NOT NULL
      )`),
      db.prepare(`CREATE INDEX IF NOT EXISTS idx_msg_part_thread ON message_participants(thread_id)`),
      db.prepare(`CREATE INDEX IF NOT EXISTS idx_msg_part_user ON message_participants(user_id)`),
      db.prepare(`CREATE INDEX IF NOT EXISTS idx_msg_part_role ON message_participants(role_group)`),
      db.prepare(`CREATE TABLE IF NOT EXISTS message_posts (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        thread_id INTEGER NOT NULL,
        author_user_id INTEGER,
        author_name TEXT NOT NULL DEFAULT '',
        author_role TEXT NOT NULL DEFAULT '',
        body TEXT NOT NULL,
        created_at TEXT NOT NULL
      )`),
      db.prepare(`CREATE INDEX IF NOT EXISTS idx_msg_posts_thread ON message_posts(thread_id, id ASC)`),
      db.prepare(`CREATE TABLE IF NOT EXISTS message_reads (
        thread_id INTEGER NOT NULL,
        user_id INTEGER NOT NULL,
        last_read_post_id INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL,
        PRIMARY KEY (thread_id, user_id)
      )`),
    ]);

    // 首次建表时，若旧 messages 表有数据且新表为空，自动迁移历史站内信
    const cnt = await db.prepare(`SELECT COUNT(*) AS c FROM message_threads`).first();
    if (!cnt || cnt.c === 0) {
      try {
        const legacy = await db.prepare(`SELECT * FROM messages ORDER BY id ASC LIMIT 200`).all();
        const rows = legacy.results || [];
        for (const m of rows) {
          const ts = m.created_at || nowIso();
          const tIns = await db
            .prepare(
              `INSERT INTO message_threads (title, creator_user_id, creator_name, order_id, status, post_count, last_post_at, created_at, updated_at)
               VALUES (?, ?, ?, ?, 'open', 1, ?, ?, ?)`
            )
            .bind(m.title || "站内信", m.sender_user_id || null, m.sender_name || "系统", m.order_id || null, ts, ts, ts)
            .run();
          const tid = tIns.meta.last_row_id;
          const pIns = await db
            .prepare(
              `INSERT INTO message_posts (thread_id, author_user_id, author_name, author_role, body, created_at)
               VALUES (?, ?, ?, '', ?, ?)`
            )
            .bind(tid, m.sender_user_id || null, m.sender_name || "系统", m.body || "", ts)
            .run();
          const pid = pIns.meta.last_row_id;
          const stmts = [];
          if (m.sender_user_id) {
            stmts.push(
              db
                .prepare(`INSERT INTO message_participants (thread_id, user_id, role_group, added_by_user_id, created_at) VALUES (?, ?, NULL, ?, ?)`)
                .bind(tid, m.sender_user_id, m.sender_user_id, ts),
              db
                .prepare(`INSERT OR REPLACE INTO message_reads (thread_id, user_id, last_read_post_id, updated_at) VALUES (?, ?, ?, ?)`)
                .bind(tid, m.sender_user_id, pid, ts)
            );
          }
          if (m.recipient_user_id && m.recipient_user_id !== m.sender_user_id) {
            stmts.push(
              db
                .prepare(`INSERT INTO message_participants (thread_id, user_id, role_group, added_by_user_id, created_at) VALUES (?, ?, NULL, ?, ?)`)
                .bind(tid, m.recipient_user_id, m.sender_user_id || null, ts)
            );
            if (m.is_read) {
              stmts.push(
                db
                  .prepare(`INSERT OR REPLACE INTO message_reads (thread_id, user_id, last_read_post_id, updated_at) VALUES (?, ?, ?, ?)`)
                  .bind(tid, m.recipient_user_id, pid, ts)
              );
            }
          }
          if (m.recipient_role) {
            stmts.push(
              db
                .prepare(`INSERT INTO message_participants (thread_id, user_id, role_group, added_by_user_id, created_at) VALUES (?, NULL, ?, ?, ?)`)
                .bind(tid, m.recipient_role, m.sender_user_id || null, ts)
            );
          }
          if (stmts.length) await db.batch(stmts);
        }
      } catch {
        // Legacy table may not exist in fresh DB
      }
    }
    initialized = true;
  }
}

export async function countUnreadThreads(db, user) {
  if (!db || !user) return 0;
  await ensureMessageSchema(db);
  const uid = user.id || 0;
  const row = await db
    .prepare(
      `SELECT COUNT(*) AS c
       FROM message_threads t
       WHERE EXISTS (
         SELECT 1 FROM message_participants p
         WHERE p.thread_id = t.id
           AND (p.user_id = ? OR p.role_group = ?)
       )
       AND COALESCE((SELECT MAX(mp.id) FROM message_posts mp WHERE mp.thread_id = t.id), 0)
           > COALESCE((SELECT r.last_read_post_id FROM message_reads r WHERE r.thread_id = t.id AND r.user_id = ?), 0)`
    )
    .bind(uid, user.role, uid)
    .first();
  return row ? row.c : 0;
}

export async function createOrderThread(db, { creator, orderId, title, body, extraUserIds = [] }) {
  await ensureMessageSchema(db);
  const now = nowIso();
  const tIns = await db
    .prepare(
      `INSERT INTO message_threads (title, creator_user_id, creator_name, order_id, status, post_count, last_post_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'open', 1, ?, ?, ?)`
    )
    .bind(title, creator.id || null, creator.display_name || creator.email, orderId || null, now, now, now)
    .run();
  const tid = tIns.meta.last_row_id;
  const pIns = await db
    .prepare(
      `INSERT INTO message_posts (thread_id, author_user_id, author_name, author_role, body, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(tid, creator.id || null, creator.display_name || creator.email, creator.role || "", body, now)
    .run();
  const pid = pIns.meta.last_row_id;

  const userIds = new Set(extraUserIds.filter((x) => x > 0));
  if (creator.id > 0) userIds.add(creator.id);

  const stmts = [
    db
      .prepare(`INSERT INTO message_participants (thread_id, user_id, role_group, added_by_user_id, created_at) VALUES (?, NULL, 'cs', ?, ?)`)
      .bind(tid, creator.id || null, now),
  ];
  for (const uid of userIds) {
    stmts.push(
      db
        .prepare(`INSERT INTO message_participants (thread_id, user_id, role_group, added_by_user_id, created_at) VALUES (?, ?, NULL, ?, ?)`)
        .bind(tid, uid, creator.id || null, now)
    );
  }
  if (creator.id > 0) {
    stmts.push(
      db
        .prepare(`INSERT OR REPLACE INTO message_reads (thread_id, user_id, last_read_post_id, updated_at) VALUES (?, ?, ?, ?)`)
        .bind(tid, creator.id, pid, now)
    );
  }
  await db.batch(stmts);
  return tid;
}
