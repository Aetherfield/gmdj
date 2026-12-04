import { json } from "../_lib/http.js";
import { getSessionUser, listRoles, PERMISSION_GROUPS } from "../_lib/rbac.js";
import { ensureMigratedFromKv, DEFAULT_SETTINGS } from "../_lib/migrate.js";
import { countUnreadThreads } from "../_lib/messages-schema.js";
import { ensureDynamicPackageSchema } from "../_lib/pricing.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) {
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
  await ensureDynamicPackageSchema(env.DB);
  const user = await getSessionUser(request, env);

  const [setRows, pkgRows, memRows, rolesList] = await Promise.all([
    env.DB.prepare(`SELECT key, value FROM settings`).all(),
    env.DB.prepare(
      `SELECT id, title, tag, description AS desc, price, old_price AS old, status, img, rules, base_guarantee_w, bomb_add_w, sort_order, script_once, script_changed
       FROM packages ORDER BY sort_order ASC, id ASC`
    ).all(),
    env.DB.prepare(
      `SELECT id AS db_id, game_id AS id, user_id, title, plat, dep, asm, asm_video AS asmVideo, ops, kd_n AS kdN, kd_c AS kdC, kd_t AS kdT, loss, evac, avatar, shots_json, updated_date AS updated
       FROM members WHERE is_active = 1 ORDER BY sort_order ASC, id ASC`
    ).all(),
    listRoles(env.DB),
  ]);

  const settings = { ...DEFAULT_SETTINGS };
  for (const r of setRows.results || []) {
    settings[r.key] = r.value;
  }

  const packages = (pkgRows.results || []).map((p) => ({
    id: p.id,
    title: p.title,
    tag: p.tag,
    desc: p.desc,
    price: p.price,
    old: p.old,
    status: p.status,
    img: p.img,
    rules: p.rules,
    base_guarantee_w: p.base_guarantee_w,
    bomb_add_w: p.bomb_add_w,
    sort_order: p.sort_order,
    script_once: p.script_once || "",
    script_changed: p.script_changed || "",
  }));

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
  if (user) {
    const [uCnt, mRow] = await Promise.all([
      countUnreadThreads(env.DB, user),
      user.id > 0
        ? env.DB.prepare(`SELECT id FROM members WHERE user_id = ? AND is_active = 1`).bind(user.id).first()
        : Promise.resolve(null),
    ]);
    unread = uCnt;
    myMemberId = mRow ? mRow.id : null;
  }

  const roleLabels = Object.fromEntries(rolesList.map((r) => [r.key, r.name]));
  return json({
    needs_d1: false,
    user,
    role_labels: roleLabels,
    permission_groups: PERMISSION_GROUPS,
    my_member_id: myMemberId,
    unread_messages: unread,
    settings,
    packages,
    members,
  });
}
