// GET  /api/data  公开读取
// POST /api/data  校验管理员密码（登录用）
// PUT  /api/data  保存（需要管理员密码）
// 依赖：KV 绑定 GMDJ，环境变量(Secret) ADMIN_PASSWORD
const KEY = "data";
const H = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: H });

async function same(a, b) {
  const h = async (s) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)));
  const [x, y] = await Promise.all([h(a), h(b)]);
  let d = 0;
  for (let i = 0; i < x.length; i++) d |= x[i] ^ y[i];
  return d === 0;
}
async function authed(req, env) {
  const m = /^Bearer (.+)$/.exec(req.headers.get("Authorization") || "");
  return !!(env.ADMIN_PASSWORD && m && (await same(m[1], env.ADMIN_PASSWORD)));
}

export async function onRequestGet({ env }) {
  const v = await env.GMDJ.get(KEY);
  return new Response(v || "{}", { headers: H });
}

export async function onRequestPost({ request, env }) {
  return (await authed(request, env)) ? json({ ok: true }) : json({ error: "unauthorized" }, 401);
}

export async function onRequestPut({ request, env }) {
  if (!(await authed(request, env))) return json({ error: "unauthorized" }, 401);
  const text = await request.text();
  if (text.length > 600000) return json({ error: "too large" }, 413);
  let d;
  try { d = JSON.parse(text); } catch { return json({ error: "bad json" }, 400); }
  if (!d || typeof d.settings !== "object" || !Array.isArray(d.members) || !Array.isArray(d.orders))
    return json({ error: "bad shape" }, 400);
  await env.GMDJ.put(KEY, JSON.stringify(d));
  return json({ ok: true });
}
