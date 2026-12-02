import { json, buildCookie } from "../../_lib/http.js";
import { getSessionUser, SESSION_COOKIE } from "../../_lib/rbac.js";

export async function onRequestPost({ request, env }) {
  const user = await getSessionUser(request, env);
  if (user && user.session_id && env.DB) {
    await env.DB.prepare(`DELETE FROM sessions WHERE id = ?`).bind(user.session_id).run();
  }
  return json({ ok: true }, 200, { "Set-Cookie": buildCookie(SESSION_COOKIE, "", 0, request) });
}
