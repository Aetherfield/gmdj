import { json, err, readJson } from "../_lib/http.js";
import { getSessionUser, hasAnyPerm, hasPerm, writeAuditLog } from "../_lib/rbac.js";
import { DEP_STATES, ASM_STATES, normalizeBilibiliUrl, cleanImgUrl, nowIso, todayCst } from "../_lib/validate.js";

const ADMIN_MEMBER_EDIT_PERMS = [
  "members:edit_basic",
  "members:edit_stats",
  "members:edit_media",
  "members:edit_dep",
  "members:edit_asm",
  "members:bind_user",
];

export async function onRequestPost({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);
  if (!hasPerm(user, "members:create")) return err("缺少「新增打手档案」权限", 403);

  let b;
  try {
    b = await readJson(request, 200000);
  } catch (e) {
    return err(e.message, e.status || 400);
  }

  const gameId = String(b.id || b.game_id || "").trim();
  if (!gameId) return err("游戏 ID 不能为空", 400);

  const bv = normalizeBilibiliUrl(b.asmVideo || b.asm_video || "");
  if (!bv.ok) return err(bv.error, 400);

  const dep = DEP_STATES.includes(b.dep) ? b.dep : "unpaid";
  const asm = ASM_STATES.includes(b.asm) ? b.asm : "none";
  const shots = Array.isArray(b.shots) ? b.shots.map(cleanImgUrl).filter(Boolean).slice(0, 8) : [];
  const now = nowIso();

  const res = await env.DB.prepare(
    `INSERT INTO members (game_id, user_id, title, plat, dep, asm, asm_video, ops, kd_n, kd_c, kd_t, loss, evac, avatar, shots_json, updated_date, is_active, sort_order, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
  )
    .bind(
      gameId,
      b.user_id && hasPerm(user, "members:bind_user") ? parseInt(b.user_id, 10) : null,
      String(b.title || "").trim(),
      String(b.plat || "").trim(),
      hasPerm(user, "members:edit_dep") ? dep : "unpaid",
      hasPerm(user, "members:edit_asm") ? asm : "none",
      hasPerm(user, "members:edit_asm") ? bv.url : "",
      String(b.ops || "").trim(),
      parseFloat(b.kdN) || 0,
      parseFloat(b.kdC) || 0,
      parseFloat(b.kdT) || 0,
      String(b.loss ?? "").trim(),
      parseFloat(b.evac) || 0,
      cleanImgUrl(b.avatar || ""),
      JSON.stringify(shots),
      String(b.updated || todayCst()),
      parseInt(b.sort_order, 10) || 0,
      now,
      now
    )
    .run();

  await writeAuditLog(env.DB, user, "member_create", "member", res.meta.last_row_id, { game_id: gameId, dep, asm });
  return json({ ok: true, db_id: res.meta.last_row_id }, 201);
}

export async function onRequestPut({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);

  let b;
  try {
    b = await readJson(request, 250000);
  } catch (e) {
    return err(e.message, e.status || 400);
  }
  const dbId = parseInt(b.db_id || b.member_id, 10);
  if (!dbId) return err("缺少成员 db_id", 400);

  const cur = await env.DB.prepare(`SELECT * FROM members WHERE id = ? AND is_active = 1`).bind(dbId).first();
  if (!cur) return err("成员不存在或已飞升", 404);

  const hasAdminEdit = hasAnyPerm(user, ADMIN_MEMBER_EDIT_PERMS);
  const canOwn = hasPerm(user, "members:edit_own") && cur.user_id === user.id;
  if (!hasAdminEdit && !canOwn) return err("无权修改该成员资料", 403);

  const curShotsJson = cur.shots_json || "[]";
  const nextShots = Array.isArray(b.shots)
    ? b.shots.map(cleanImgUrl).filter(Boolean).slice(0, 8)
    : JSON.parse(curShotsJson);
  const nextShotsJson = JSON.stringify(nextShots);
  const now = nowIso();
  const updDate = String(b.updated || todayCst());

  // 仅打手自助模式
  if (!hasAdminEdit && canOwn) {
    await env.DB.prepare(
      `UPDATE members SET plat=?, ops=?, kd_n=?, kd_c=?, kd_t=?, loss=?, evac=?, avatar=?, shots_json=?, updated_date=?, updated_at=? WHERE id=?`
    )
      .bind(
        b.plat !== undefined ? String(b.plat || "") : cur.plat,
        b.ops !== undefined ? String(b.ops || "") : cur.ops,
        b.kdN !== undefined ? parseFloat(b.kdN) || 0 : cur.kd_n,
        b.kdC !== undefined ? parseFloat(b.kdC) || 0 : cur.kd_c,
        b.kdT !== undefined ? parseFloat(b.kdT) || 0 : cur.kd_t,
        b.loss !== undefined ? String(b.loss ?? "") : cur.loss,
        b.evac !== undefined ? parseFloat(b.evac) || 0 : cur.evac,
        b.avatar !== undefined ? cleanImgUrl(b.avatar) : cur.avatar,
        nextShotsJson,
        updDate,
        now,
        dbId
      )
      .run();
    return json({ ok: true });
  }

  // 后台字段级权限校验
  const bv = normalizeBilibiliUrl(b.asmVideo !== undefined ? b.asmVideo : cur.asm_video);
  if (!bv.ok) return err(bv.error, 400);

  const nextGameId = b.id !== undefined ? String(b.id || "").trim() || cur.game_id : cur.game_id;
  const nextUserId = b.user_id !== undefined ? (b.user_id ? parseInt(b.user_id, 10) : null) : cur.user_id;
  const nextTitle = b.title !== undefined ? String(b.title || "") : cur.title;
  const nextPlat = b.plat !== undefined ? String(b.plat || "") : cur.plat;
  const nextOps = b.ops !== undefined ? String(b.ops || "") : cur.ops;
  const nextDep = b.dep !== undefined ? (DEP_STATES.includes(b.dep) ? b.dep : cur.dep) : cur.dep;
  const nextAsm = b.asm !== undefined ? (ASM_STATES.includes(b.asm) ? b.asm : cur.asm) : cur.asm;
  const nextKdN = b.kdN !== undefined ? parseFloat(b.kdN) || 0 : cur.kd_n;
  const nextKdC = b.kdC !== undefined ? parseFloat(b.kdC) || 0 : cur.kd_c;
  const nextKdT = b.kdT !== undefined ? parseFloat(b.kdT) || 0 : cur.kd_t;
  const nextLoss = b.loss !== undefined ? String(b.loss ?? "") : cur.loss;
  const nextEvac = b.evac !== undefined ? parseFloat(b.evac) || 0 : cur.evac;
  const nextAvatar = b.avatar !== undefined ? cleanImgUrl(b.avatar) : cur.avatar;

  const basicChanged =
    nextGameId !== cur.game_id ||
    nextTitle !== cur.title ||
    nextPlat !== cur.plat ||
    nextOps !== cur.ops;
  const statsChanged =
    nextKdN !== cur.kd_n ||
    nextKdC !== cur.kd_c ||
    nextKdT !== cur.kd_t ||
    nextLoss !== cur.loss ||
    nextEvac !== cur.evac;
  const mediaChanged = nextAvatar !== cur.avatar || nextShotsJson !== curShotsJson;
  const depChanged = nextDep !== cur.dep;
  const asmChanged = nextAsm !== cur.asm || bv.url !== (cur.asm_video || "");
  const bindChanged = nextUserId !== cur.user_id;

  if (basicChanged && !hasPerm(user, "members:edit_basic")) return err("缺少「编辑打手基础资料」权限", 403);
  if (statsChanged && !hasPerm(user, "members:edit_stats")) return err("缺少「编辑打手战绩数据」权限", 403);
  if (mediaChanged && !hasPerm(user, "members:edit_media")) return err("缺少「编辑打手头像截图」权限", 403);
  if (depChanged && !hasPerm(user, "members:edit_dep")) return err("缺少「修改押金状态」权限", 403);
  if (asmChanged && !hasPerm(user, "members:edit_asm")) return err("缺少「修改考核状态」权限", 403);
  if (bindChanged && !hasPerm(user, "members:bind_user")) return err("缺少「绑定站内账号」权限", 403);

  await env.DB.prepare(
    `UPDATE members SET game_id=?, user_id=?, title=?, plat=?, dep=?, asm=?, asm_video=?, ops=?, kd_n=?, kd_c=?, kd_t=?, loss=?, evac=?, avatar=?, shots_json=?, updated_date=?, updated_at=? WHERE id=?`
  )
    .bind(
      nextGameId,
      nextUserId,
      nextTitle,
      nextPlat,
      nextDep,
      nextAsm,
      bv.url,
      nextOps,
      nextKdN,
      nextKdC,
      nextKdT,
      nextLoss,
      nextEvac,
      nextAvatar,
      nextShotsJson,
      updDate,
      now,
      dbId
    )
    .run();

  if (depChanged || asmChanged) {
    await writeAuditLog(env.DB, user, "member_dep_asm_update", "member", dbId, {
      game_id: nextGameId,
      before: { dep: cur.dep, asm: cur.asm, asm_video: cur.asm_video },
      after: { dep: nextDep, asm: nextAsm, asm_video: bv.url },
    });
  }

  return json({ ok: true, asmVideo: bv.url });
}

export async function onRequestDelete({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);
  if (!hasPerm(user, "members:delete")) return err("缺少「删除/下架打手」权限", 403);

  const dbId = parseInt(new URL(request.url).searchParams.get("id") || "", 10);
  if (!dbId) return err("缺少成员 db_id", 400);
  await env.DB.prepare(`DELETE FROM members WHERE id = ?`).bind(dbId).run();
  await writeAuditLog(env.DB, user, "member_delete", "member", dbId, {});
  return json({ ok: true });
}
