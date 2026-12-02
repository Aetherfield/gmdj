import { json, err, readJson } from "../_lib/http.js";
import { getSessionUser, hasPerm, writeAuditLog } from "../_lib/rbac.js";
import { DEP_STATES, ASM_STATES, normalizeBilibiliUrl, cleanImgUrl, nowIso, todayCst } from "../_lib/validate.js";

export async function onRequestPost({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);
  if (!hasPerm(user, "members:write_all")) return err("仅客服或超管可新增成员", 403);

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
      b.user_id ? parseInt(b.user_id, 10) : null,
      String(b.title || "").trim(),
      String(b.plat || "").trim(),
      dep,
      asm,
      bv.url,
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

  const canAll = hasPerm(user, "members:write_all");
  const canOwn = hasPerm(user, "members:write_own") && cur.user_id === user.id;
  if (!canAll && !canOwn) return err("无权修改该成员资料", 403);

  const shots = Array.isArray(b.shots) ? b.shots.map(cleanImgUrl).filter(Boolean).slice(0, 8) : JSON.parse(cur.shots_json || "[]");
  const now = nowIso();
  const updDate = String(b.updated || todayCst());

  if (!canAll) {
    // 打手仅可修改自己的战绩与干员信息，严禁自改押金/考核/头衔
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
        JSON.stringify(shots),
        updDate,
        now,
        dbId
      )
      .run();
    return json({ ok: true });
  }

  const bv = normalizeBilibiliUrl(b.asmVideo !== undefined ? b.asmVideo : cur.asm_video);
  if (!bv.ok) return err(bv.error, 400);

  const newDep = b.dep !== undefined ? (DEP_STATES.includes(b.dep) ? b.dep : cur.dep) : cur.dep;
  const newAsm = b.asm !== undefined ? (ASM_STATES.includes(b.asm) ? b.asm : cur.asm) : cur.asm;
  const newGameId = b.id !== undefined ? String(b.id || "").trim() || cur.game_id : cur.game_id;

  await env.DB.prepare(
    `UPDATE members SET game_id=?, user_id=?, title=?, plat=?, dep=?, asm=?, asm_video=?, ops=?, kd_n=?, kd_c=?, kd_t=?, loss=?, evac=?, avatar=?, shots_json=?, updated_date=?, updated_at=? WHERE id=?`
  )
    .bind(
      newGameId,
      b.user_id !== undefined ? (b.user_id ? parseInt(b.user_id, 10) : null) : cur.user_id,
      b.title !== undefined ? String(b.title || "") : cur.title,
      b.plat !== undefined ? String(b.plat || "") : cur.plat,
      newDep,
      newAsm,
      bv.url,
      b.ops !== undefined ? String(b.ops || "") : cur.ops,
      b.kdN !== undefined ? parseFloat(b.kdN) || 0 : cur.kd_n,
      b.kdC !== undefined ? parseFloat(b.kdC) || 0 : cur.kd_c,
      b.kdT !== undefined ? parseFloat(b.kdT) || 0 : cur.kd_t,
      b.loss !== undefined ? String(b.loss ?? "") : cur.loss,
      b.evac !== undefined ? parseFloat(b.evac) || 0 : cur.evac,
      b.avatar !== undefined ? cleanImgUrl(b.avatar) : cur.avatar,
      JSON.stringify(shots),
      updDate,
      now,
      dbId
    )
    .run();

  if (newDep !== cur.dep || newAsm !== cur.asm || bv.url !== cur.asm_video) {
    await writeAuditLog(env.DB, user, "member_dep_asm_update", "member", dbId, {
      game_id: newGameId,
      before: { dep: cur.dep, asm: cur.asm, asm_video: cur.asm_video },
      after: { dep: newDep, asm: newAsm, asm_video: bv.url },
    });
  }

  return json({ ok: true, asmVideo: bv.url });
}

export async function onRequestDelete({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);
  if (!hasPerm(user, "members:write_all")) return err("无权删除成员", 403);

  const dbId = parseInt(new URL(request.url).searchParams.get("id") || "", 10);
  if (!dbId) return err("缺少成员 db_id", 400);
  await env.DB.prepare(`DELETE FROM members WHERE id = ?`).bind(dbId).run();
  await writeAuditLog(env.DB, user, "member_delete", "member", dbId, {});
  return json({ ok: true });
}
