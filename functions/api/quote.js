import { json, err, readJson } from "../_lib/http.js";
import { getSessionUser, hasPerm } from "../_lib/rbac.js";
import { todayCst } from "../_lib/validate.js";
import { ensureDynamicPackageSchema, evaluatePackagePrice } from "../_lib/pricing.js";
import { filterMembersByRules } from "../_lib/hitter-filter.js";
import { applyRedeemRowToQuote, lookupValidRedeemForOrder } from "../_lib/redeem-schema.js";

async function attachHitterFilterResult(db, quote) {
  const rules = quote.hitter_rules || [];
  if (!rules.length) {
    return { ...quote, allowed_hitter_ids: null };
  }
  const memRows = await db
    .prepare(
      `SELECT id AS db_id, game_id AS id, title, plat, dep, asm, ops, kd_n AS kdN, kd_c AS kdC, kd_t AS kdT, loss, evac
       FROM members WHERE is_active = 1 ORDER BY sort_order ASC, id ASC`
    )
    .all();
  const res = filterMembersByRules(memRows.results || [], rules);
  return {
    ...quote,
    allowed_hitter_ids: res.allowedIds,
    matched_hitter_count: res.matchedCount,
    total_hitter_count: res.totalCount,
  };
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  await ensureDynamicPackageSchema(env.DB);

  let b;
  try {
    b = await readJson(request, 64000);
  } catch (e) {
    return err(e.message, e.status || 400);
  }

  if (b.draft_package && typeof b.draft_package === "object") {
    const user = await getSessionUser(request, env);
    if (!user || !hasPerm(user, "packages:script_edit")) {
      return err("仅客服或超管可试算草稿脚本", 403);
    }
    const d = b.draft_package;
    const fakePkg = {
      price: String(d.price ?? "面议"),
      base_guarantee_w: parseFloat(d.base_guarantee_w) || 0,
      bomb_add_w: parseFloat(d.bomb_add_w) || 0,
      script_once: String(d.script_once || ""),
      script_changed: String(d.script_changed || ""),
    };
    const quote = evaluatePackagePrice(fakePkg, b.selections || {});
    return json(await attachHitterFilterResult(env.DB, quote));
  }

  const pkgId = parseInt(b.package_id, 10);
  if (!pkgId) return err("缺少套餐 ID", 400);

  const pkg = await env.DB.prepare(`SELECT * FROM packages WHERE id = ?`).bind(pkgId).first();
  if (!pkg) return err("套餐不存在", 404);

  let quote = evaluatePackagePrice(pkg, b.selections || {});
  if (b.redeem_code && String(b.redeem_code).trim()) {
    const user = await getSessionUser(request, env);
    const check = await lookupValidRedeemForOrder(env.DB, b.redeem_code, user?.id || 0, todayCst());
    if (!check.empty) {
      if (check.ok) {
        quote = applyRedeemRowToQuote(quote, check.row);
      } else {
        quote = {
          ...quote,
          redeem_result: { ok: false, code: check.code, title: "", label: "", error: check.error },
        };
      }
    }
  }

  return json(await attachHitterFilterResult(env.DB, quote));
}
