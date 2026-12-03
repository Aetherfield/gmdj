import { json, err, readJson } from "../_lib/http.js";
import { ensureDynamicPackageSchema, evaluatePackagePrice } from "../_lib/pricing.js";

/**
 * POST /api/quote
 * 服务端动态单子算价接口：{ package_id, selections } -> { final_price, final_guarantee_w, breakdown, summary_text, ... }
 */
export async function onRequestPost({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  await ensureDynamicPackageSchema(env.DB);

  let b;
  try {
    b = await readJson(request, 16384);
  } catch (e) {
    return err(e.message, e.status || 400);
  }

  const pkgId = parseInt(b.package_id, 10);
  if (!pkgId) return err("缺少套餐 ID", 400);

  const pkg = await env.DB.prepare(`SELECT * FROM packages WHERE id = ?`).bind(pkgId).first();
  if (!pkg) return err("套餐不存在", 404);

  const quote = evaluatePackagePrice(pkg, b.selections || {});
  return json(quote);
}
