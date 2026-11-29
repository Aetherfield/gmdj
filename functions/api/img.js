// POST /api/img  上传图片（需要管理员密码），返回 {url:"/api/img/<id>"}
const H = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
const sha = async (buf) => new Uint8Array(await crypto.subtle.digest("SHA-256", buf));
async function authed(req, env) {
  const m = /^Bearer (.+)$/.exec(req.headers.get("Authorization") || "");
  if (!env.ADMIN_PASSWORD || !m) return false;
  const e = new TextEncoder();
  const [a, b] = await Promise.all([sha(e.encode(m[1])), sha(e.encode(env.ADMIN_PASSWORD))]);
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}
export async function onRequestPost({ request, env }) {
  if (!(await authed(request, env))) return new Response('{"error":"unauthorized"}', { status: 401, headers: H });
  const type = (request.headers.get("Content-Type") || "").split(";")[0];
  if (!/^image\/(jpeg|png|webp)$/.test(type)) return new Response('{"error":"bad type"}', { status: 415, headers: H });
  const buf = await request.arrayBuffer();
  if (buf.byteLength > 1500000) return new Response('{"error":"too large"}', { status: 413, headers: H });
  const id = [...(await sha(buf)).slice(0, 10)].map((x) => x.toString(16).padStart(2, "0")).join("");
  await env.GMDJ.put("img:" + id, buf, { metadata: { type } });
  return new Response(JSON.stringify({ url: "/api/img/" + id }), { headers: H });
}
