import { json, err, readJson } from "../_lib/http.js";
import { getSessionUser, hasAnyPerm, hasPerm, writeAuditLog } from "../_lib/rbac.js";
import { nowIso, todayCst } from "../_lib/validate.js";
import { createOrderThread } from "../_lib/messages-schema.js";
import {
  checkRedeemQuota,
  consumeRedeemCodeAtomic,
  ensureRedeemSchema,
  formatRewardSummary,
  generateRedeemCode,
  normalizeRedeemCode,
} from "../_lib/redeem-schema.js";

const VALID_REWARD_TYPES = new Set(["discount", "percent", "guarantee", "gift"]);

export async function onRequestGet({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  await ensureRedeemSchema(env.DB);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);

  const url = new URL(request.url);
  const scope = url.searchParams.get("scope") || "mine";

  if (scope === "admin") {
    const canCodes = hasPerm(user, "redeem:read_codes");
    const canClaims = hasPerm(user, "redeem:read_claims");
    if (!canCodes && !canClaims) return err("无权查看后台兑换码数据", 403);
    const [codesRes, claimsRes] = await Promise.all([
      canCodes ? env.DB.prepare(`SELECT * FROM redeem_codes ORDER BY id DESC LIMIT 500`).all() : Promise.resolve({ results: [] }),
      canClaims ? env.DB.prepare(`SELECT * FROM redeem_claims ORDER BY id DESC LIMIT 100`).all() : Promise.resolve({ results: [] }),
    ]);
    return json({
      codes: codesRes.results || [],
      claims: claimsRes.results || [],
    });
  }

  const uid = user.id || 0;
  const myRes = await env.DB.prepare(
    `SELECT * FROM redeem_claims WHERE user_id = ? ORDER BY id DESC LIMIT 50`
  )
    .bind(uid)
    .all();
  return json({ claims: myRes.results || [] });
}

export async function onRequestPost({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  await ensureRedeemSchema(env.DB);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);

  let b;
  try {
    b = await readJson(request, 200000);
  } catch (e) {
    return err(e.message, e.status || 400);
  }

  // 1. 后台批量 / 单个创建兑换码
  if (b.action === "batch_create") {
    const mode = b.mode === "manual" ? "manual" : "auto";
    const needBatch = mode === "auto" || b.source === "txt";
    if (needBatch && !hasPerm(user, "redeem:create_batch")) {
      return err("缺少「批量生成/导入TXT」兑换码权限", 403);
    }
    if (!needBatch && !hasAnyPerm(user, ["redeem:create_single", "redeem:create_batch"])) {
      return err("缺少「创建兑换码」权限", 403);
    }
    const title = String(b.title || "B站宣传福利").trim().slice(0, 80);
    const rewardType = VALID_REWARD_TYPES.has(b.reward_type) ? b.reward_type : "discount";
    const rewardValue = parseFloat(b.reward_value) || 0;
    const rewardNote = String(b.reward_note || "").trim().slice(0, 200);
    const rawMaxUses = parseInt(b.max_uses, 10);
    const maxUses = Number.isFinite(rawMaxUses) && rawMaxUses >= 0 ? Math.min(1000000, rawMaxUses) : 1;
    const rawPerUser = parseInt(b.max_per_user, 10);
    const maxPerUser = Number.isFinite(rawPerUser) && rawPerUser >= 0 ? Math.min(100000, rawPerUser) : 1;
    const expiresAt = String(b.expires_at || "").trim().slice(0, 20);
    const batchTag = String(b.batch_tag || "").trim().slice(0, 40);

    let candidateCodes = [];
    if (mode === "auto") {
      const count = Math.max(1, Math.min(200, parseInt(b.count, 10) || 10));
      const length = Math.max(4, Math.min(20, parseInt(b.length, 10) || 8));
      const prefix = String(b.prefix || "").trim();
      const set = new Set();
      let tries = 0;
      while (set.size < count && tries < count * 10) {
        tries++;
        set.add(generateRedeemCode(length, prefix));
      }
      candidateCodes = [...set];
    } else {
      const rawList = Array.isArray(b.codes)
        ? b.codes
        : String(b.codes_text || "").split(/[\r\n,;，；\s]+/);
      const set = new Set();
      for (const item of rawList) {
        const clean = normalizeRedeemCode(item);
        if (clean.length >= 3) set.add(clean);
        if (set.size >= 500) break;
      }
      candidateCodes = [...set];
    }

    if (!candidateCodes.length) {
      return err("请提供至少一个有效兑换码（仅支持大写字母、数字、-、_，至少 3 位）", 400);
    }

    // 查重
    const existingSet = new Set();
    for (let i = 0; i < candidateCodes.length; i += 80) {
      const slice = candidateCodes.slice(i, i + 80);
      const ph = slice.map(() => "?").join(",");
      const rows = await env.DB.prepare(`SELECT code FROM redeem_codes WHERE code IN (${ph})`)
        .bind(...slice)
        .all();
      for (const r of rows.results || []) existingSet.add(r.code);
    }

    const toInsert = candidateCodes.filter((c) => !existingSet.has(c));
    const skipped = candidateCodes.filter((c) => existingSet.has(c));
    if (!toInsert.length) {
      return err("所有兑换码均已存在，未新增任何记录", 409);
    }

    const now = nowIso();
    for (let i = 0; i < toInsert.length; i += 50) {
      const slice = toInsert.slice(i, i + 50);
      await env.DB.batch(
        slice.map((code) =>
          env.DB.prepare(
            `INSERT INTO redeem_codes
             (code, title, reward_type, reward_value, reward_note, max_uses, max_per_user, used_count, status, expires_at, batch_tag, created_by_email, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'active', ?, ?, ?, ?, ?)`
          ).bind(
            code,
            title,
            rewardType,
            rewardValue,
            rewardNote,
            maxUses,
            maxPerUser,
            expiresAt,
            batchTag,
            user.email || "",
            now,
            now
          )
        )
      );
    }

    await writeAuditLog(env.DB, user, "redeem_batch_create", "redeem", batchTag || title, {
      mode,
      created_count: toInsert.length,
      skipped_count: skipped.length,
      reward_type: rewardType,
      reward_value: rewardValue,
      max_uses: maxUses,
      max_per_user: maxPerUser,
    });

    return json(
      {
        ok: true,
        created_count: toInsert.length,
        skipped_count: skipped.length,
        created_codes: toInsert,
        skipped_codes: skipped.slice(0, 20),
      },
      201
    );
  }

  // 2. 前台用户核销 / 兑换
  if (!user.id || user.id <= 0) {
    return err("请使用正式邮箱账号登录后再兑换", 400);
  }
  const code = normalizeRedeemCode(b.code);
  if (!code) return err("请输入兑换码", 400);

  const row = await env.DB.prepare(`SELECT * FROM redeem_codes WHERE code = ?`).bind(code).first();
  if (!row) return err("兑换码不存在，请检查是否输入有误", 404);
  if (row.status !== "active") return err("该兑换码已停用", 400);
  if (row.expires_at && row.expires_at < todayCst()) {
    return err(`该兑换码已于 ${row.expires_at} 过期`, 400);
  }
  const quota = await checkRedeemQuota(env.DB, row, user.id, { allowExistingClaim: false });
  if (!quota.ok) {
    return err(quota.error, 409);
  }

  // 原子扣减防超发
  const now = nowIso();
  const consumed = await consumeRedeemCodeAtomic(env.DB, row, now);
  if (!consumed) {
    return err("兑换码刚好被领完，请换一个试试", 409);
  }

  const rewardSnap = `${row.title ? row.title + " · " : ""}${formatRewardSummary(row)}`;
  await env.DB.prepare(
    `INSERT INTO redeem_claims (code_id, code, user_id, user_name, user_email, reward_snap, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'claimed', ?)`
  )
    .bind(row.id, row.code, user.id, user.display_name || user.email, user.email || "", rewardSnap, now)
    .run();

  // 自动通知客服组，方便核销跟进
  try {
    await createOrderThread(env.DB, {
      creator: user,
      orderId: null,
      title: `兑换码核销通知：${row.code}`,
      body: `用户：${user.display_name || user.email}\n兑换码：${row.code}${row.batch_tag ? `（批次：${row.batch_tag}）` : ""}\n权益内容：${rewardSnap}\n请凭此记录在下单或联系客服时核销使用。`,
      extraUserIds: [user.id],
    });
  } catch {
    // Non-fatal
  }

  return json({
    ok: true,
    code: row.code,
    title: row.title,
    reward_snap: rewardSnap,
    message: `兑换成功！已获得：${rewardSnap}`,
  });
}

export async function onRequestPatch({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  await ensureRedeemSchema(env.DB);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);
  if (!hasAnyPerm(user, ["redeem:toggle_code", "redeem:mark_claim"])) return err("无权修改兑换码或核销状态", 403);

  let b;
  try {
    b = await readJson(request, 16384);
  } catch (e) {
    return err(e.message, e.status || 400);
  }

  const now = nowIso();
  if (b.claim_id) {
    if (!hasPerm(user, "redeem:mark_claim")) return err("缺少「标记/撤回核销」权限", 403);
    const nextStatus = b.status === "used" ? "used" : "claimed";
    await env.DB.prepare(`UPDATE redeem_claims SET status = ? WHERE id = ?`)
      .bind(nextStatus, parseInt(b.claim_id, 10))
      .run();
    return json({ ok: true });
  }

  const ids = (Array.isArray(b.ids) ? b.ids : b.id ? [b.id] : [])
    .map((x) => parseInt(x, 10))
    .filter((x) => Number.isInteger(x) && x > 0);
  if (!ids.length) return err("请选择兑换码", 400);

  if (!hasPerm(user, "redeem:toggle_code")) return err("缺少「启停兑换码」权限", 403);
  const nextStatus = b.status === "disabled" ? "disabled" : "active";
  const ph = ids.map(() => "?").join(",");
  await env.DB.prepare(`UPDATE redeem_codes SET status = ?, updated_at = ? WHERE id IN (${ph})`)
    .bind(nextStatus, now, ...ids)
    .run();
  return json({ ok: true, count: ids.length });
}

export async function onRequestDelete({ request, env }) {
  if (!env.DB) return err("未绑定 D1 数据库", 500);
  await ensureRedeemSchema(env.DB);
  const user = await getSessionUser(request, env);
  if (!user) return err("请先登录", 401);
  if (!hasPerm(user, "redeem:delete")) return err("缺少「删除兑换码」权限", 403);

  const url = new URL(request.url);
  const rawIds = url.searchParams.get("ids") || url.searchParams.get("id") || "";
  const ids = rawIds
    .split(",")
    .map((x) => parseInt(x, 10))
    .filter((x) => Number.isInteger(x) && x > 0);
  if (!ids.length) return err("缺少兑换码 ID", 400);

  const ph = ids.map(() => "?").join(",");
  await env.DB.prepare(`DELETE FROM redeem_codes WHERE id IN (${ph})`).bind(...ids).run();
  await writeAuditLog(env.DB, user, "redeem_delete", "redeem", ids.join(","), { count: ids.length });
  return json({ ok: true, count: ids.length });
}
