import { nowIso, todayCst, normalizeBilibiliUrl, cleanImgUrl } from "./validate.js";

export const DEFAULT_SETTINGS = {
  slogan: "三角洲行动，一起打。",
  notice: "护航、跑刀、陪跑都有。下单请先加客服，本站不支持在线支付。",
  rules:
    "1. 本站不支持在线支付，价格和时间都和客服确认\n2. 未成年人请先征得家长同意\n3. 具体规则以各单子详情页为准",
  wechat: "待填写",
  about: "同学一起搞的电竞组织，护航、跑刀、陪跑。",
  banner: "",
  qr: "",
};

function parseGuaranteeFromOrder(o) {
  const text = `${o.title || ""} ${o.desc || ""} ${o.rules || ""}`;
  const baseM = /保底\s*(\d+(?:\.\d+)?)\s*[wW万]/.exec(text);
  const addM = /每炸(?:一把| 1 局|1局)?加\s*(\d+(?:\.\d+)?)\s*[wW万]|\+(\d+(?:\.\d+)?)[wW万]/.exec(text);
  return {
    base: baseM ? parseFloat(baseM[1]) : 0,
    add: addM ? parseFloat(addM[1] || addM[2]) : 0,
  };
}

/**
 * 若 D1 中 packages 与 members 均为空，自动从旧 KV(GMDJ.get("data")) 导入；
 * 若 KV 也为空，则返回 false（前端可使用示例数据或管理员手动添加）。
 */
export async function ensureMigratedFromKv(env) {
  if (!env.DB) return false;
  const counts = await env.DB.prepare(
    `SELECT (SELECT COUNT(*) FROM packages) AS pc, (SELECT COUNT(*) FROM members) AS mc`
  ).first();
  if (counts && (counts.pc > 0 || counts.mc > 0)) return false;
  if (!env.GMDJ) return false;

  const raw = await env.GMDJ.get("data");
  if (!raw) return false;

  let legacy;
  try {
    legacy = JSON.parse(raw);
  } catch {
    return false;
  }
  if (!legacy || typeof legacy !== "object") return false;

  const now = nowIso();
  const stmts = [];

  if (legacy.settings && typeof legacy.settings === "object") {
    const merged = { ...DEFAULT_SETTINGS, ...legacy.settings };
    for (const [k, v] of Object.entries(merged)) {
      stmts.push(
        env.DB.prepare(
          `INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES (?, ?, ?)`
        ).bind(k, String(v ?? ""), now)
      );
    }
  }

  if (Array.isArray(legacy.members)) {
    legacy.members.forEach((m, idx) => {
      const bv = normalizeBilibiliUrl(m.asmVideo || "");
      const shots = Array.isArray(m.shots) ? m.shots.map(cleanImgUrl).filter(Boolean) : [];
      stmts.push(
        env.DB.prepare(
          `INSERT INTO members (game_id, title, plat, dep, asm, asm_video, ops, kd_n, kd_c, kd_t, loss, evac, avatar, shots_json, updated_date, is_active, sort_order, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)`
        ).bind(
          String(m.id || "棍母丨成员"),
          String(m.title || ""),
          String(m.plat || ""),
          ["paid", "unpaid", "exempt"].includes(m.dep) ? m.dep : "unpaid",
          ["pass", "none", "fail", "exempt"].includes(m.asm) ? m.asm : "none",
          bv.ok ? bv.url : "",
          String(m.ops || ""),
          parseFloat(m.kdN) || 0,
          parseFloat(m.kdC) || 0,
          parseFloat(m.kdT) || 0,
          String(m.loss ?? ""),
          parseFloat(m.evac) || 0,
          cleanImgUrl(m.avatar || ""),
          JSON.stringify(shots),
          String(m.updated || todayCst()),
          idx,
          now,
          now
        )
      );
    });
  }

  if (Array.isArray(legacy.orders)) {
    legacy.orders.forEach((o, idx) => {
      const g = parseGuaranteeFromOrder(o);
      stmts.push(
        env.DB.prepare(
          `INSERT INTO packages (title, tag, description, price, old_price, status, img, rules, base_guarantee_w, bomb_add_w, sort_order, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(
          String(o.title || "未命名套餐"),
          String(o.tag || ""),
          String(o.desc || ""),
          String(o.price ?? "面议"),
          String(o.old ?? ""),
          o.status === "on" ? "on" : "off",
          cleanImgUrl(o.img || ""),
          String(o.rules || ""),
          g.base,
          g.add,
          idx,
          now,
          now
        )
      );
    });
  }

  if (stmts.length > 0) {
    await env.DB.batch(stmts);
    return true;
  }
  return false;
}
