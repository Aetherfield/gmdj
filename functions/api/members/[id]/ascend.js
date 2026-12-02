import { json, err, readJson } from "../../../_lib/http.js";
import { getSessionUser, hasPerm } from "../../../_lib/rbac.js";
import { nowIso } from "../../../_lib/validate.js";

/**
 * 一键飞升（双清）：仅超管可操作。
 * 清空押金状态、考核状态、头像、战绩截图等店内资料并将其从前台员工列表隐藏，
 * 同时将关联订单的打手名匿名化快照保存，完整记录进审计日志。
 */
export async function onRequestPost({ params, request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);
  if (!hasPerm(user, "members:ascend")) return err("仅超管可执行「一键飞升（双清）」", 403);

  const dbId = parseInt(params.id, 10);
  if (!dbId) return err("无效的成员 ID", 400);

  let body;
  try {
    body = await readJson(request, 4096);
  } catch (e) {
    return err(e.message, e.status || 400);
  }

  const member = await env.DB.prepare(`SELECT * FROM members WHERE id = ? AND is_active = 1`).bind(dbId).first();
  if (!member) return err("成员不存在或已完成飞升", 404);

  if (String(body.confirm_id || "").trim() !== member.game_id) {
    return err(`二次确认失败：请完整输入「${member.game_id}」`, 400);
  }

  const reason = String(body.reason || "退店双清").trim().slice(0, 200);
  const clearedDepositNote = String(body.deposit_amount || "").trim().slice(0, 64);
  const now = nowIso();
  const anonSnap = `已飞升打手 #${member.id}`;

  const stmts = [
    env.DB.prepare(
      `UPDATE members
       SET dep='unpaid', asm='none', asm_video='', avatar='', shots_json='[]', ops='', title='', user_id=NULL, is_active=0, updated_at=?
       WHERE id=?`
    ).bind(now, dbId),
    env.DB.prepare(`UPDATE orders SET hitter_name_snap = ? WHERE hitter_member_id = ?`).bind(anonSnap, dbId),
    env.DB.prepare(
      `INSERT INTO audit_logs (actor_user_id, actor_email, actor_role, action, target_type, target_id, detail_json, created_at)
       VALUES (?, ?, ?, 'member_ascend_double_clear', 'member', ?, ?, ?)`
    ).bind(
      user.id || null,
      user.email,
      user.role,
      String(dbId),
      JSON.stringify({
        reason,
        cleared_deposit_note: clearedDepositNote,
        before: {
          game_id: member.game_id,
          dep: member.dep,
          asm: member.asm,
          asm_video: member.asm_video,
          user_id: member.user_id,
        },
        anon_order_snapshot: anonSnap,
      }),
      now
    ),
  ];

  if (member.user_id) {
    stmts.push(
      env.DB.prepare(`UPDATE users SET role='boss', updated_at=? WHERE id=? AND role='hitter'`).bind(now, member.user_id)
    );
  }

  await env.DB.batch(stmts);
  return json({ ok: true, message: `已完成「${member.game_id}」的双清飞升并记入审计日志` });
}
