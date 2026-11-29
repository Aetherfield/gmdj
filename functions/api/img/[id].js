// GET /api/img/<id>  公开读取图片（id 是内容哈希，可以长期缓存）
export async function onRequestGet({ params, env }) {
  if (!/^[0-9a-f]{20}$/.test(params.id)) return new Response("not found", { status: 404 });
  const { value, metadata } = await env.GMDJ.getWithMetadata("img:" + params.id, "arrayBuffer");
  if (!value) return new Response("not found", { status: 404 });
  return new Response(value, {
    headers: { "Content-Type": (metadata && metadata.type) || "image/jpeg", "Cache-Control": "public, max-age=31536000, immutable" },
  });
}
