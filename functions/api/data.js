// 兼容旧版 /api/data 接口（优先从 D1 读取，未迁移时回退 KV）
import { ensureMigratedFromKv, DEFAULT_SETTINGS } from "../_lib/migrate.js";
import { sameSecret } from "../_lib/crypto.js";

const KEY = "data";
const H = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: H });

async function authed(req, env) {
  const m = /^Bearer (.+)$/.exec(req.headers.get("Authorization") || "");
  return !!(env.ADMIN_PASSWORD && m && (await sameSecret(m[1], env.ADMIN_PASSWORD)));
}

export async function onRequestGet({ env }) {
  if (env.DB) {
    await ensureMigratedFromKv(env);
    const [setRows, pkgRows, memRows] = await Promise.all([
      env.DB.prepare(`SELECT key, value FROM settings`).all(),
      env.DB.prepare(`SELECT title, tag, description AS desc, price, old_price AS old, status, img, rules FROM packages ORDER BY sort_order ASC, id ASC`).all(),
      env.DB.prepare(`SELECT game_id AS id, title, plat, dep, asm, asm_video AS asmVideo, ops, kd_n AS kdN, kd_c AS kdC, kd_t AS kdT, loss, evac, avatar, shots_json, updated_date AS updated FROM members WHERE is_active = 1 ORDER BY sort_order ASC, id ASC`).all(),
    ]);
    if ((pkgRows.results || []).length > 0 || (memRows.results || []).length > 0) {
      const settings = { ...DEFAULT_SETTINGS };
      for (const r of setRows.results || []) settings[r.key] = r.value;
      const members = (memRows.results || []).map((m) => ({
        ...m,
        shots: (() => { try { return JSON.parse(m.shots_json || "[]"); } catch { return []; } })(),
      }));
      return json({ settings, orders: pkgRows.results || [], members });
    }
  }
  const v = env.GMDJ ? await env.GMDJ.get(KEY) : null;
  return new Response(v || "{}", { headers: H });
}

export async function onRequestPost({ request, env }) {
  return (await authed(request, env)) ? json({ ok: true }) : json({ error: "unauthorized" }, 401);
}
