import { json, err } from "../_lib/http.js";
import { getSessionUser } from "../_lib/rbac.js";
import { ensureMigratedFromKv, DEFAULT_SETTINGS } from "../_lib/migrate.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) {
    // 尚未绑定 D1 时，尝试回退读取 KV 以便平滑过渡
    let legacy = null;
    if (env.GMDJ) {
      try {
        legacy = JSON.parse((await env.GMDJ.get("data")) || "null");
      } catch {}
    }
    return json({
      needs_d1: true,
      user: null,
      settings: (legacy && legacy.settings) || DEFAULT_SETTINGS,
      packages: (legacy && legacy.orders) || [],
      members: (legacy && legacy.members) || [],
      unread_messages: 0,
    });
  }

  await ensureMigratedFromKv(env);
  const user = await getSessionUser(request, env);

  const [setRows, pkgRows, memRows] = await Promise.all([
    env.DB.prepare(`SELECT key, value FROM settings`).all(),
    env.DB.prepare(
      `SELECT id, title, tag, description AS desc, price, old_price AS old, status, img, rules, base_guarantee_w, bomb_add_w, sort_order
       FROM packages ORDER BY sort_order ASC, id ASC`
    ).all(),
    env.DB.prepare(
      `SELECT id AS db_id, game_id AS id, user_id, title, plat, dep, asm, asm_video AS asmVideo, ops, kd_n AS kdN, kd_c AS kdC, kd_t AS kdT, loss, evac, avatar, shots_json, updated_date AS updated
       FROM members WHERE is_active = 1 ORDER BY sort_order ASC, id ASC`
    ).all(),
  ]);

  const settings = { ...DEFAULT_SETTINGS };
  for (const r of setRows.results || []) {
    settings[r.key] = r.value;
  }

  const members = (memRows.results || []).map((m) => {
    let shots = [];
    try {
      shots = JSON.parse(m.shots_json || "[]");
    } catch {}
    return {
      db_id: m.db_id,
      id: m.id,
      user_id: m.user_id,
      title: m.title,
      plat: m.plat,
      dep: m.dep,
      asm: m.asm,
      asmVideo: m.asmVideo,
      ops: m.ops,
      kdN: m.kdN,
      kdC: m.kdC,
      kdT: m.kdT,
      loss: m.loss,
      evac: m.evac,
      avatar: m.avatar,
      shots,
      updated: m.updated,
    };
  });

  let unread = 0;
  let myMemberId = null;
  if (user && user.id > 0) {
    const [uRow, mRow] = await Promise.all([
      env.DB.prepare(
        `SELECT COUNT(*) AS c FROM messages
         WHERE is_read = 0 AND (recipient_user_id = ? OR (recipient_user_id IS NULL AND recipient_role = ?))`
      )
        .bind(user.id, user.role)
        .first(),
      env.DB.prepare(`SELECT id FROM members WHERE user_id = ? AND is_active = 1`).bind(user.id).first(),
    ]);
    unread = uRow ? uRow.c : 0;
    myMemberId = mRow ? mRow.id : null;
  }

  return json({
    needs_d1: false,
    user,
    my_member_id: myMemberId,
    unread_messages: unread,
    settings,
    packages: pkgRows.results || [],
    members,
  });
}
