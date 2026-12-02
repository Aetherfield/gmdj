// POST /api/img  上传图片（支持登录 Session 或管理员口令），返回 {url:"/api/img/<id>"}
import { getSessionUser, hasPerm } from "../_lib/rbac.js";

const H = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
const sha = async (buf) => new Uint8Array(await crypto.subtle.digest("SHA-256", buf));

export async function onRequestPost({ request, env }) {
  const user = await getSessionUser(request, env);
  if (!user || !hasPerm(user, "img:upload")) {
    return new Response('{"error":"unauthorized"}', { status: 401, headers: H });
  }
  if (!env.GMDJ) {
    return new Response('{"error":"KV GMDJ not bound"}', { status: 500, headers: H });
  }
  const type = (request.headers.get("Content-Type") || "").split(";")[0];
  if (!/^image\/(jpeg|png|webp)$/.test(type)) return new Response('{"error":"bad type"}', { status: 415, headers: H });
  const buf = await request.arrayBuffer();
  if (buf.byteLength > 1500000) return new Response('{"error":"too large"}', { status: 413, headers: H });
  const id = [...(await sha(buf)).slice(0, 10)].map((x) => x.toString(16).padStart(2, "0")).join("");
  await env.GMDJ.put("img:" + id, buf, { metadata: { type } });
  return new Response(JSON.stringify({ url: "/api/img/" + id }), { headers: H });
}
