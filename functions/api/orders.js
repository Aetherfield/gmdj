import { json, err, readJson } from "../_lib/http.js";
import { getSessionUser, hasAnyPerm, hasPerm, writeAuditLog } from "../_lib/rbac.js";
import { randomOrderCode } from "../_lib/crypto.js";
import { ORDER_STATUSES, PAY_STATUSES, normalizeBilibiliUrl, cleanImgUrl, nowIso, todayCst } from "../_lib/validate.js";
import { createOrderThread } from "../_lib/messages-schema.js";
import { ensureDynamicPackageSchema, evaluatePackagePrice } from "../_lib/pricing.js";
import { ensureOrderSettlementSchema, sanitizeOrderForUser } from "../_lib/settlement.js";
import { filterMembersByRules } from "../_lib/hitter-filter.js";
import { applyRedeemRowToQuote, consumeRedeemCodeAtomic, lookupValidRedeemForOrder } from "../_lib/redeem-schema.js";

export async function onRequestGet({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  await ensureDynamicPackageSchema(env.DB);
  await ensureOrderSettlementSchema(env.DB);

  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);

  const url = new URL(request.url);
  const orderId = parseInt(url.searchParams.get("id") || "", 10);

  let ordersRes;
  if (hasPerm(user, "orders:read_all")) {
    ordersRes = await env.DB.prepare(
      `SELECT o.*, u.email AS boss_email, u.display_name AS boss_name
       FROM orders o LEFT JOIN users u ON u.id = o.boss_user_id
       ORDER BY o.id DESC LIMIT 100`
    ).all();
  } else if (hasPerm(user, "orders:read_assigned")) {
    const m = await env.DB.prepare(`SELECT id FROM members WHERE user_id = ? AND is_active = 1`).bind(user.id).first();
    if (!m) return json({ orders: [], events: [] });
    ordersRes = await env.DB.prepare(
      `SELECT o.*, u.display_name AS boss_name
       FROM orders o LEFT JOIN users u ON u.id = o.boss_user_id
       WHERE o.hitter_member_id = ? OR o.hitter2_member_id = ?
       ORDER BY o.id DESC LIMIT 100`
    )
      .bind(m.id, m.id)
      .all();
  } else {
    ordersRes = await env.DB.prepare(
      `SELECT o.* FROM orders o WHERE o.boss_user_id = ? ORDER BY o.id DESC LIMIT 100`
    )
      .bind(user.id)
      .all();
  }

  const rawOrders = ordersRes.results || [];
  const orders = rawOrders.map((o) => sanitizeOrderForUser(o, user));

  let events = [];
  if (orderId && rawOrders.some((o) => o.id === orderId)) {
    const ev = await env.DB.prepare(`SELECT * FROM order_events WHERE order_id = ? ORDER BY id ASC`).bind(orderId).all();
    events = ev.results || [];
  } else if (rawOrders.length > 0 && rawOrders.length <= 30) {
    const ids = rawOrders.map((o) => o.id);
    const placeholders = ids.map(() => "?").join(",");
    const ev = await env.DB.prepare(`SELECT * FROM order_events WHERE order_id IN (${placeholders}) ORDER BY id ASC`)
      .bind(...ids)
      .all();
    events = ev.results || [];
  }

  return json({ orders, events });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  await ensureDynamicPackageSchema(env.DB);
  await ensureOrderSettlementSchema(env.DB);

  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);
  if (!hasPerm(user, "orders:create")) return err("无权创建订单", 403);

  let b;
  try {
    b = await readJson(request, 24000);
  } catch (e) {
    return err(e.message, e.status || 400);
  }

  const pkgId = parseInt(b.package_id, 10);
  if (!pkgId) return err("请选择下单套餐", 400);
  const pkg = await env.DB.prepare(`SELECT * FROM packages WHERE id = ?`).bind(pkgId).first();
  if (!pkg) return err("套餐不存在", 404);
  if (pkg.status !== "on" && !hasPerm(user, "orders:create_on_behalf")) return err("该套餐暂不接单", 400);

  let bossUserId = user.id;
  if (hasPerm(user, "orders:create_on_behalf") && b.boss_user_id) {
    bossUserId = parseInt(b.boss_user_id, 10);
  }
  if (!bossUserId || bossUserId <= 0) {
    return err("请先使用邮箱账号登录后再下单", 400);
  }

  let quote = evaluatePackagePrice(pkg, b.selections || {});
  if (!quote.ok) {
    return err(quote.errors.join("；") || "请检查所选单子配置", 400);
  }

  let appliedRedeem = null;
  if (b.redeem_code && String(b.redeem_code).trim()) {
    const rCheck = await lookupValidRedeemForOrder(env.DB, b.redeem_code, bossUserId, todayCst());
    if (!rCheck.empty) {
      if (!rCheck.ok) return err(rCheck.error, 400);
      quote = applyRedeemRowToQuote(quote, rCheck.row);
      appliedRedeem = rCheck;
    }
  }

  // 指定打手（按脚本 hitter_limit 限制 0~2 位，并校验是否满足脚本打手筛选规则）
  const maxHitters = quote.show_hitters === false ? 0 : (quote.hitter_limit ?? 2);
  const rawPref = Array.isArray(b.preferred_hitter_ids) ? b.preferred_hitter_ids : [];
  const prefIds = [
    ...new Set(rawPref.map((x) => parseInt(x, 10)).filter((x) => Number.isInteger(x) && x > 0)),
  ].slice(0, maxHitters);

  let prefNames = [];
  let validPrefIds = [];
  if (prefIds.length > 0) {
    const ph = prefIds.map(() => "?").join(",");
    const rows = await env.DB.prepare(
      `SELECT id AS db_id, game_id AS id, title, plat, dep, asm, ops, kd_n AS kdN, kd_c AS kdC, kd_t AS kdT, loss, evac
       FROM members WHERE is_active = 1 AND id IN (${ph})`
    )
      .bind(...prefIds)
      .all();
    const memList = rows.results || [];
    const filtered = filterMembersByRules(memList, quote.hitter_rules || []);
    const allowedSet = filtered.allowedIds ? new Set(filtered.allowedIds) : null;
    const map = new Map(memList.map((r) => [r.db_id, r.id]));
    for (const id of prefIds) {
      if (map.has(id) && (!allowedSet || allowedSet.has(id))) {
        validPrefIds.push(id);
        prefNames.push(map.get(id));
      }
    }
  }
  const preferredSnap = prefNames.length ? prefNames.join("、") : "群内抢单";

  // 静默识别 AFF 推广人（如 URL 携带 ?aff=，老板侧不显示抽成比例）
  let affUserId = null;
  let affName = "";
  const rawAff = String(b.aff_code || b.aff_name || "").trim().slice(0, 64);
  if (rawAff) {
    if (/^\d+$/.test(rawAff)) {
      const u = await env.DB.prepare(`SELECT id, display_name FROM users WHERE id = ? AND status = 'active'`)
        .bind(parseInt(rawAff, 10))
        .first();
      if (u && u.id !== bossUserId) {
        affUserId = u.id;
        affName = u.display_name;
      }
    } else {
      const u = await env.DB.prepare(
        `SELECT id, display_name FROM users WHERE display_name = ? AND status = 'active' LIMIT 1`
      )
        .bind(rawAff)
        .first();
      if (u && u.id !== bossUserId) {
        affUserId = u.id;
        affName = u.display_name;
      } else {
        affName = rawAff;
      }
    }
  }

  const orderCode = randomOrderCode();
  const baseW = parseFloat(b.base_guarantee_w ?? quote.final_guarantee_w) || 0;
  const addW = parseFloat(b.bomb_add_w ?? quote.bomb_add_w) || 0;
  const finalPriceSnap = quote.price_display;
  const now = nowIso();
  const contact = String(b.boss_contact || "").trim().slice(0, 80);
  const note = String(b.note || "").trim().slice(0, 300);
  const optionsJson = JSON.stringify(quote.normalized_selections || {});
  const redeemTag = quote.redeem_result?.ok
    ? `兑换码：${quote.redeem_result.code}（${quote.redeem_result.label}）`
    : "";
  const optionsSummary = [quote.summary_text || "", redeemTag].filter(Boolean).join(" · ");

  const ins = await env.DB.prepare(
    `INSERT INTO orders (order_code, package_id, package_title_snap, price_snap, boss_user_id, boss_contact, base_guarantee_w, bomb_add_w, bomb_count, current_guarantee_w, extracted_w, payment_status, status, note, options_json, options_summary, preferred_hitters_json, preferred_hitters_snap, aff_user_id, aff_name, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, 0, 'unpaid', 'pending_pay', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  )
    .bind(
      orderCode,
      pkg.id,
      pkg.title,
      finalPriceSnap,
      bossUserId,
      contact,
      baseW,
      addW,
      baseW,
      note,
      optionsJson,
      optionsSummary,
      JSON.stringify(validPrefIds),
      preferredSnap,
      affUserId,
      affName,
      now,
      now
    )
    .run();

  const orderId = ins.meta.last_row_id;

  if (appliedRedeem) {
    const rRow = appliedRedeem.row;
    const rLabel = `${rRow.title ? rRow.title + " · " : ""}${quote.redeem_result?.label || ""}`;
    if (appliedRedeem.existingClaim) {
      await env.DB.prepare(`UPDATE redeem_claims SET status = 'used' WHERE id = ? AND status = 'claimed'`)
        .bind(appliedRedeem.existingClaim.id)
        .run();
    } else {
      const okConsume = await consumeRedeemCodeAtomic(env.DB, rRow, now);
      if (okConsume) {
        await env.DB.prepare(
          `INSERT INTO redeem_claims (code_id, code, user_id, user_name, user_email, reward_snap, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, 'used', ?)`
        )
          .bind(rRow.id, rRow.code, bossUserId, user.display_name || user.email, user.email || "", rLabel, now)
          .run();
      }
    }
  }
  const evSummary = optionsSummary
    ? `创建订单 ${orderCode}（${pkg.title} · ${optionsSummary} · ¥${finalPriceSnap} · 打手意向：${preferredSnap}）`
    : `创建订单 ${orderCode}（${pkg.title} · ¥${finalPriceSnap} · 打手意向：${preferredSnap}）`;
  await env.DB.prepare(
    `INSERT INTO order_events (order_id, actor_user_id, actor_role, actor_name, event_type, summary, created_at)
     VALUES (?, ?, ?, ?, 'created', ?, ?)`
  )
    .bind(orderId, user.id, user.role, user.display_name || user.email, evSummary, now)
    .run();

  await createOrderThread(env.DB, {
    creator: user,
    orderId,
    title: `新订单待确认：${orderCode}`,
    body: `套餐：${pkg.title}（¥${finalPriceSnap}）${optionsSummary ? `\n已选配置：${optionsSummary}` : ""}\n指定打手：${preferredSnap}\n联系方式：${contact || "站内账号"}\n备注：${note || "无"}`,
    extraUserIds: [bossUserId],
  });

  return json(
    {
      ok: true,
      id: orderId,
      order_code: orderCode,
      final_price: finalPriceSnap,
      options_summary: optionsSummary,
      preferred_hitters_snap: preferredSnap,
    },
    201
  );
}

export async function onRequestPatch({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  await ensureDynamicPackageSchema(env.DB);
  await ensureOrderSettlementSchema(env.DB);

  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);

  let b;
  try {
    b = await readJson(request, 64000);
  } catch (e) {
    return err(e.message, e.status || 400);
  }
  const orderId = parseInt(b.id || b.order_id, 10);
  if (!orderId) return err("缺少订单 ID", 400);

  const order = await env.DB.prepare(`SELECT * FROM orders WHERE id = ?`).bind(orderId).first();
  if (!order) return err("订单不存在", 404);

  const canAssign = hasPerm(user, "orders:assign");
  const canStatus = hasPerm(user, "orders:status");
  const canPayment = hasPerm(user, "orders:payment");
  const canAff = hasPerm(user, "orders:aff_write");
  const canEvent = hasPerm(user, "orders:event_write");
  const canBomb = hasPerm(user, "orders:bomb_write");
  const canManageAny = canAssign || canStatus || canPayment || canAff;
  const canReadAll = hasPerm(user, "orders:read_all");

  let isAssignedHitter = false;
  if (!canManageAny && !canReadAll && (canEvent || canBomb)) {
    const m = await env.DB.prepare(`SELECT id FROM members WHERE user_id = ? AND is_active = 1`).bind(user.id).first();
    isAssignedHitter = !!(m && (order.hitter_member_id === m.id || order.hitter2_member_id === m.id));
  }
  if (!canManageAny && !isAssignedHitter && !(canReadAll && (canEvent || canBomb))) {
    return err("无权操作此订单", 403);
  }

  const now = nowIso();
  const stmts = [];
  const ev = b.event;
  let newBombCount = order.bomb_count;
  let newGuarantee = order.current_guarantee_w;
  let newExtracted = order.extracted_w;

  if (ev && typeof ev === "object") {
    const isBomb = ev.event_type === "bomb" || !!ev.is_bomb ? 1 : 0;
    if (isBomb && !canBomb) return err("缺少「登记炸单加保底」权限", 403);
    if (!isBomb && !canEvent) return err("缺少「记录打单进度」权限", 403);
    const bv = normalizeBilibiliUrl(ev.bilibili_url || "");
    if (!bv.ok) return err(bv.error, 400);
    const shot = cleanImgUrl(ev.screenshot_url || "");
    const deltaW = parseFloat(ev.delta_extracted_w) || 0;
    if (isBomb) {
      newBombCount += 1;
      newGuarantee = order.base_guarantee_w + newBombCount * order.bomb_add_w;
    }
    if (deltaW > 0) newExtracted += deltaW;

    stmts.push(
      env.DB.prepare(
        `INSERT INTO order_events (order_id, actor_user_id, actor_role, actor_name, event_type, delta_extracted_w, is_bomb, summary, bilibili_url, screenshot_url, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).bind(
        orderId,
        user.id || null,
        user.role,
        user.display_name || user.email,
        String(ev.event_type || "note"),
        deltaW,
        isBomb,
        String(ev.summary || "").trim().slice(0, 300),
        bv.url,
        shot,
        now
      )
    );
  }

  const wantsAssign =
    (b.hitter_member_id !== undefined && (b.hitter_member_id ? parseInt(b.hitter_member_id, 10) : null) !== (order.hitter_member_id ?? null)) ||
    (b.hitter2_member_id !== undefined && (b.hitter2_member_id ? parseInt(b.hitter2_member_id, 10) : null) !== (order.hitter2_member_id ?? null));
  const wantsAff =
    (b.aff_name !== undefined && String(b.aff_name).trim() !== String(order.aff_name || "")) ||
    (b.aff_user_id !== undefined && (b.aff_user_id ? parseInt(b.aff_user_id, 10) : null) !== (order.aff_user_id ?? null)) ||
    (b.aff_proof_text !== undefined && String(b.aff_proof_text).trim() !== String(order.aff_proof_text || "")) ||
    (b.aff_proof_img !== undefined && cleanImgUrl(b.aff_proof_img) !== String(order.aff_proof_img || ""));
  const wantsStatus = b.status !== undefined && ORDER_STATUSES.includes(b.status) && b.status !== order.status;
  const wantsPay =
    (b.payment_status !== undefined && PAY_STATUSES.includes(b.payment_status) && b.payment_status !== order.payment_status) ||
    (b.payment_note !== undefined && String(b.payment_note).trim() !== String(order.payment_note || ""));

  if (wantsAssign && !canAssign) return err("缺少「指派/更换打手」权限", 403);
  if (wantsAff && !canAff) return err("缺少「编辑 AFF 推广信息」权限", 403);
  if (wantsStatus && !canStatus) return err("缺少「修改订单状态」权限", 403);
  if (wantsPay && !canPayment) return err("缺少「修改收款/退款」权限", 403);

  if (canManageAny) {
    let hitterId = order.hitter_member_id;
    let hitterSnap = order.hitter_name_snap;
    if (b.hitter_member_id !== undefined) {
      hitterId = b.hitter_member_id ? parseInt(b.hitter_member_id, 10) : null;
      if (hitterId) {
        const mem = await env.DB.prepare(`SELECT game_id FROM members WHERE id = ? AND is_active = 1`).bind(hitterId).first();
        hitterSnap = mem ? mem.game_id : "";
      } else {
        hitterSnap = "";
      }
    }

    let hitter2Id = order.hitter2_member_id ?? null;
    let hitter2Snap = order.hitter2_name_snap || "";
    if (b.hitter2_member_id !== undefined) {
      hitter2Id = b.hitter2_member_id ? parseInt(b.hitter2_member_id, 10) : null;
      if (hitter2Id && hitter2Id === hitterId) {
        hitter2Id = null;
        hitter2Snap = "";
      } else if (hitter2Id) {
        const mem2 = await env.DB.prepare(`SELECT game_id FROM members WHERE id = ? AND is_active = 1`).bind(hitter2Id).first();
        hitter2Snap = mem2 ? mem2.game_id : "";
      } else {
        hitter2Snap = "";
      }
    }

    let affUserId = order.aff_user_id ?? null;
    let affName = order.aff_name || "";
    let affProofText = order.aff_proof_text || "";
    let affProofImg = order.aff_proof_img || "";
    if (
      b.aff_name !== undefined ||
      b.aff_user_id !== undefined ||
      b.aff_proof_text !== undefined ||
      b.aff_proof_img !== undefined
    ) {
      affUserId = b.aff_user_id ? parseInt(b.aff_user_id, 10) : null;
      affName = String(b.aff_name ?? affName).trim().slice(0, 64);
      affProofText = String(b.aff_proof_text ?? affProofText).trim().slice(0, 300);
      affProofImg = cleanImgUrl(b.aff_proof_img !== undefined ? b.aff_proof_img : affProofImg);
      if (affUserId && !affName) {
        const u = await env.DB.prepare(`SELECT display_name FROM users WHERE id = ?`).bind(affUserId).first();
        if (u) affName = u.display_name;
      }
      if (!affName && !affUserId) {
        affProofText = "";
        affProofImg = "";
      } else if (!affProofText && !affProofImg) {
        return err("填写 AFF 推广人时，必须提交文本说明或图片证明", 400);
      }
    }

    const newStatus = ORDER_STATUSES.includes(b.status) ? b.status : order.status;
    const newPay = PAY_STATUSES.includes(b.payment_status) ? b.payment_status : order.payment_status;
    const payNote = b.payment_note !== undefined ? String(b.payment_note).trim().slice(0, 120) : order.payment_note;

    stmts.push(
      env.DB.prepare(
        `UPDATE orders SET hitter_member_id=?, hitter_name_snap=?, hitter2_member_id=?, hitter2_name_snap=?, aff_user_id=?, aff_name=?, aff_proof_text=?, aff_proof_img=?, bomb_count=?, current_guarantee_w=?, extracted_w=?, payment_status=?, payment_note=?, status=?, updated_at=? WHERE id=?`
      ).bind(
        hitterId,
        hitterSnap,
        hitter2Id,
        hitter2Snap,
        affUserId,
        affName,
        affProofText,
        affProofImg,
        newBombCount,
        newGuarantee,
        newExtracted,
        newPay,
        payNote,
        newStatus,
        now,
        orderId
      )
    );
    if (newPay !== order.payment_status || newStatus !== order.status) {
      await writeAuditLog(env.DB, user, "order_update", "order", order.order_code, {
        status: `${order.status}->${newStatus}`,
        payment: `${order.payment_status}->${newPay}`,
      });
    }
  } else if (ev) {
    stmts.push(
      env.DB.prepare(
        `UPDATE orders SET bomb_count=?, current_guarantee_w=?, extracted_w=?, updated_at=? WHERE id=?`
      ).bind(newBombCount, newGuarantee, newExtracted, now, orderId)
    );
  }

  if (stmts.length > 0) await env.DB.batch(stmts);
  return json({ ok: true, bomb_count: newBombCount, current_guarantee_w: newGuarantee, extracted_w: newExtracted });
}
