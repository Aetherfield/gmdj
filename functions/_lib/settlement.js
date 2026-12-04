import { hasPerm } from "./rbac.js";

/**
 * 平台内部分账计算引擎（严格按权限控制，严禁暴露给无 orders:settlement_read 权限的用户）
 * 规则：
 *   - 平台抽成：10%
 *   - AFF 推广者（可选，需提交文本和/或图片证明）：额外抽取 5%，无 AFF 则 0%
 *   - 剩余净额进入打手分成池（无 AFF = 90%，有 AFF = 85%）
 *   - 最终结果 50-50 分给打手
 */

export const PLATFORM_FEE_RATE = 0.1;
export const AFF_FEE_RATE = 0.05;

const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

let ordersSchemaChecked = false;

export async function ensureOrderSettlementSchema(db) {
  if (!db || ordersSchemaChecked) return;
  const alters = [
    `ALTER TABLE orders ADD COLUMN preferred_hitters_json TEXT NOT NULL DEFAULT '[]'`,
    `ALTER TABLE orders ADD COLUMN preferred_hitters_snap TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE orders ADD COLUMN hitter2_member_id INTEGER`,
    `ALTER TABLE orders ADD COLUMN hitter2_name_snap TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE orders ADD COLUMN aff_user_id INTEGER`,
    `ALTER TABLE orders ADD COLUMN aff_name TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE orders ADD COLUMN aff_proof_text TEXT NOT NULL DEFAULT ''`,
    `ALTER TABLE orders ADD COLUMN aff_proof_img TEXT NOT NULL DEFAULT ''`,
  ];
  for (const sql of alters) {
    try {
      await db.prepare(sql).run();
    } catch {
      // Column already exists
    }
  }
  ordersSchemaChecked = true;
}

export function calculateSettlement(order) {
  const rawPrice = String(order.price_snap ?? "").trim();
  const gross = /^\d+(\.\d+)?$/.test(rawPrice) ? parseFloat(rawPrice) : 0;
  const affName = String(order.aff_name || "").trim();
  const affProofText = String(order.aff_proof_text || "").trim();
  const affProofImg = String(order.aff_proof_img || "").trim();
  const hasAff = Boolean(order.aff_user_id || affName);

  const platformFee = round2(gross * PLATFORM_FEE_RATE);
  const affFeeRate = hasAff ? AFF_FEE_RATE : 0;
  const affFee = round2(gross * affFeeRate);
  const hitterPool = round2(Math.max(0, gross - platformFee - affFee));
  const perHitter5050 = round2(hitterPool * 0.5);

  const assignedCount =
    (order.hitter_member_id ? 1 : 0) +
    (order.hitter2_member_id && order.hitter2_member_id !== order.hitter_member_id ? 1 : 0);

  return {
    gross,
    platform_fee_rate: PLATFORM_FEE_RATE,
    platform_fee: platformFee,
    has_aff: hasAff,
    aff_user_id: order.aff_user_id || null,
    aff_name: affName,
    aff_proof_text: affProofText,
    aff_proof_img: affProofImg,
    aff_fee_rate: affFeeRate,
    aff_fee: affFee,
    hitter_pool: hitterPool,
    per_hitter_50_50: perHitter5050,
    assigned_count: assignedCount,
    hitter1_payout: assignedCount >= 2 ? perHitter5050 : assignedCount === 1 ? hitterPool : perHitter5050,
    hitter2_payout: assignedCount >= 2 ? perHitter5050 : 0,
  };
}

/**
 * 按细粒度权限脱敏订单字段：
 * - orders:settlement_read -> 返回 settlement 抽成与分账明细
 * - orders:aff_read        -> 返回 aff_user_id / aff_name / aff_proof_text / aff_proof_img
 * - orders:read_contact    -> 返回 boss_contact / boss_email（下单本人始终可见自己）
 */
export function sanitizeOrderForUser(order, user) {
  const canSettlement = hasPerm(user, "orders:settlement_read");
  const canAff = hasPerm(user, "orders:aff_read");
  const canContact = hasPerm(user, "orders:read_contact") || (user?.id && order.boss_user_id === user.id);

  const out = { ...order };
  if (canSettlement) {
    const st = calculateSettlement(order);
    if (!canAff) {
      st.aff_user_id = null;
      st.aff_name = st.has_aff ? "已关联推广" : "";
      st.aff_proof_text = "";
      st.aff_proof_img = "";
    }
    out.settlement = st;
  }
  if (!canAff) {
    delete out.aff_user_id;
    delete out.aff_name;
    delete out.aff_proof_text;
    delete out.aff_proof_img;
  }
  if (!canContact) {
    delete out.boss_contact;
    delete out.boss_email;
  }
  return out;
}

export function sanitizeOrderForRole(order, role) {
  const fakeUser = { role, status: "active" };
  return sanitizeOrderForUser(order, fakeUser);
}
