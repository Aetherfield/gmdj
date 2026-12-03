import { nowIso } from "./validate.js";
import {
  evaluateConditionGroup,
  evaluateNumericExpression,
} from "./expr.js";

/**
 * 新版价目表（全员基础价在原图基础上 +10 元，炸单一把加 60 万）
 */
export const CATALOG_V2_PLUS10 = [
  {
    title: "保底500万",
    tag: "保底单",
    desc: "机密 30r / 绝密 40r（不包卡）· 炸单一把加 60 万",
    price: "30",
    old: "",
    status: "on",
    img: "",
    base_guarantee_w: 500,
    bomb_add_w: 60,
    rules: [
      "一、收费标准（均不包卡）",
      "• 机密行动：30 元",
      "• 绝密行动：40 元",
      "二、保底与炸单规则",
      "• 基础保底：500 万",
      "• 炸单补偿：每炸一把加 60 万保底",
    ].join("\n"),
    options_schema: [
      {
        key: "difficulty",
        label: "难度选择",
        type: "select",
        required: true,
        default_value: "confidential",
        options: [
          { value: "confidential", label: "机密（不包卡）", price_override: 30 },
          { value: "top_secret", label: "绝密（不包卡）", price_override: 40 },
        ],
      },
    ],
    pricing_rules: { rules: [], price_formula: "", guarantee_formula: "" },
  },
  {
    title: "保底1000万",
    tag: "保底单",
    desc: "绝密 60r / 指定绝密 65r（不包卡）· 炸单一把加 60 万",
    price: "60",
    old: "",
    status: "on",
    img: "",
    base_guarantee_w: 1000,
    bomb_add_w: 60,
    rules: [
      "一、收费标准（均不包卡）",
      "• 绝密行动：60 元",
      "• 指定绝密行动：65 元",
      "二、保底与炸单规则",
      "• 基础保底：1000 万",
      "• 炸单补偿：每炸一把加 60 万保底",
    ].join("\n"),
    options_schema: [
      {
        key: "mode",
        label: "行动模式",
        type: "select",
        required: true,
        default_value: "top_secret",
        options: [
          { value: "top_secret", label: "绝密（不包卡）", price_override: 60 },
          { value: "custom_secret", label: "指定绝密（不包卡）", price_override: 65 },
        ],
      },
      {
        key: "custom_map",
        label: "指定绝密地图",
        type: "text",
        required: true,
        placeholder: "请填写指定的绝密地图名称",
        visible_if: { mode: "all", rules: [{ field: "mode", op: "eq", value: "custom_secret" }] },
      },
    ],
    pricing_rules: { rules: [], price_formula: "", guarantee_formula: "" },
  },
  {
    title: "赌红单（小）",
    tag: "赌红单",
    desc: "绝密行动 小红低于 100w · 任意红结 35r / 指定小红 45r",
    price: "35",
    old: "",
    status: "on",
    img: "",
    base_guarantee_w: 0,
    bomb_add_w: 60,
    rules: [
      "一、单子说明",
      "• 行动类型：绝密行动，目标为价值低于 100w 的小红",
      "• 均不包全卡",
      "二、收费标准",
      "• 任意红结：35 元（不包全卡）",
      "• 指定小红：45 元（不包全卡）",
      "三、炸单说明",
      "• 炸单规则：一把加 60 万",
    ].join("\n"),
    options_schema: [
      {
        key: "mode",
        label: "结单方式",
        type: "select",
        required: true,
        default_value: "any_red",
        options: [
          { value: "any_red", label: "任意红结（不包全卡）", price_override: 35 },
          { value: "specific_small_red", label: "指定小红（不包全卡）", price_override: 45 },
        ],
      },
      {
        key: "target_item",
        label: "指定小红名称",
        type: "text",
        required: true,
        placeholder: "请填写要指定的小红物品名称（低于100w）",
        visible_if: { mode: "all", rules: [{ field: "mode", op: "eq", value: "specific_small_red" }] },
      },
    ],
    pricing_rules: { rules: [], price_formula: "", guarantee_formula: "" },
  },
  {
    title: "赌红单（大）",
    tag: "赌红单",
    desc: "绝密 500w > 大红 > 100w · 任意大红 70r / 指定大红 140r",
    price: "70",
    old: "",
    status: "on",
    img: "",
    base_guarantee_w: 0,
    bomb_add_w: 60,
    rules: [
      "一、单子说明",
      "• 行动类型：绝密行动，目标为 100 万 < 大红 < 500 万",
      "• 均不包全卡",
      "二、收费标准",
      "• 任意大红：70 元（不包全卡）",
      "• 指定大红：140 元（不包全卡）",
      "三、炸单说明",
      "• 炸单规则：一把加 60 万",
    ].join("\n"),
    options_schema: [
      {
        key: "mode",
        label: "结单方式",
        type: "select",
        required: true,
        default_value: "any_big_red",
        options: [
          { value: "any_big_red", label: "任意大红（不包全卡）", price_override: 70 },
          { value: "specific_big_red", label: "指定大红（不包全卡）", price_override: 140 },
        ],
      },
      {
        key: "target_item",
        label: "指定大红名称",
        type: "text",
        required: true,
        placeholder: "请填写要指定的大红物品名称（100w~500w）",
        visible_if: { mode: "all", rules: [{ field: "mode", op: "eq", value: "specific_big_red" }] },
      },
    ],
    pricing_rules: { rules: [], price_formula: "", guarantee_formula: "" },
  },
  {
    title: "绝航找油",
    tag: "特色小单",
    desc: "90r 找油 / 保底 800 万（可选包房卡 +30r）",
    price: "90",
    old: "",
    status: "on",
    img: "",
    base_guarantee_w: 800,
    bomb_add_w: 60,
    rules: [
      "一、单子内容",
      "• 绝密航天找油，或保底 800 万",
      "• 基础价格：90 元",
      "• 可选加购：包房卡 +30 元（总计 120 元）",
      "二、炸单说明",
      "• 炸单一把加 60 万",
    ].join("\n"),
    options_schema: [
      {
        key: "addons",
        label: "可选加购",
        type: "checkbox",
        required: false,
        options: [{ value: "room_card", label: "包房卡", price_delta: 30 }],
      },
    ],
    pricing_rules: { rules: [], price_formula: "", guarantee_formula: "" },
  },
  {
    title: "黄金矿工",
    tag: "特色小单",
    desc: "110r 基础保底 800 万 · 深蓝勾中一个加 50 万（包房卡 +30r）",
    price: "110",
    old: "",
    status: "on",
    img: "",
    base_guarantee_w: 800,
    bomb_add_w: 60,
    rules: [
      "一、单子内容",
      "• 基础价格：110 元，基础保底 800 万",
      "• 特色加成：老板用深蓝勾中一个加 50 万保底",
      "• 可选加购：包房卡 +30 元（总计 140 元）",
      "二、炸单说明",
      "• 炸单一把加 60 万",
    ].join("\n"),
    options_schema: [
      {
        key: "addons",
        label: "可选加购",
        type: "checkbox",
        required: false,
        options: [{ value: "room_card", label: "包房卡", price_delta: 30 }],
      },
    ],
    pricing_rules: { rules: [], price_formula: "", guarantee_formula: "" },
  },
  {
    title: "自力更生",
    tag: "特色小单",
    desc: "110r 基础保底 800 万 · 老板结算杀几人加几百万保底（包房卡 +30r）",
    price: "110",
    old: "",
    status: "on",
    img: "",
    base_guarantee_w: 800,
    bomb_add_w: 60,
    rules: [
      "一、单子内容",
      "• 基础价格：110 元，基础保底 800 万",
      "• 特色加成：老板结算杀几个人，加几百万保底",
      "• 可选加购：包房卡 +30 元（总计 140 元）",
      "二、炸单说明",
      "• 炸单一把加 60 万",
    ].join("\n"),
    options_schema: [
      {
        key: "addons",
        label: "可选加购",
        type: "checkbox",
        required: false,
        options: [{ value: "room_card", label: "包房卡", price_delta: 30 }],
      },
    ],
    pricing_rules: { rules: [], price_formula: "", guarantee_formula: "" },
  },
  {
    title: "26年福利单",
    tag: "特色小单",
    desc: "130r 无保底 · 摸够 88 个金",
    price: "130",
    old: "",
    status: "on",
    img: "",
    base_guarantee_w: 0,
    bomb_add_w: 60,
    rules: [
      "一、单子内容",
      "• 价格：130 元",
      "• 目标：无保底，摸够 88 个金结单",
      "二、炸单说明",
      "• 炸单一把加 60 万",
    ].join("\n"),
    options_schema: [
      {
        key: "note_pref",
        label: "偏好/备注（选填）",
        type: "text",
        required: false,
        placeholder: "如期望上线时间、平台等",
      },
    ],
    pricing_rules: { rules: [], price_formula: "", guarantee_formula: "" },
  },
  {
    title: "性价比单",
    tag: "性价比单",
    desc: "130r · 4000 万保底 · 摸红抵扣保底，非星/海泪直接结单",
    price: "130",
    old: "",
    status: "on",
    img: "",
    base_guarantee_w: 4000,
    bomb_add_w: 60,
    rules: [
      "一、基础信息",
      "• 价格：130 元，基础保底 4000 万",
      "二、出红抵扣规则",
      "• 小于 50 万小红：减 50 万保底",
      "• 大于 40 万且小于 100 万：减 100 万保底",
      "• 大于 100 万：减 150 万保底",
      "• 非星 / 海泪：直接结单",
      "三、炸单说明",
      "• 炸单一把加 60 万",
    ].join("\n"),
    options_schema: [
      {
        key: "note_pref",
        label: "偏好/备注（选填）",
        type: "text",
        required: false,
        placeholder: "如常用干员、上线时间等",
      },
    ],
    pricing_rules: { rules: [], price_formula: "", guarantee_formula: "" },
  },
];

let schemaChecked = false;

export async function ensureDynamicPackageSchema(db) {
  if (!db) return;
  if (!schemaChecked) {
    const alters = [
      `ALTER TABLE packages ADD COLUMN options_schema_json TEXT NOT NULL DEFAULT '[]'`,
      `ALTER TABLE packages ADD COLUMN pricing_rules_json TEXT NOT NULL DEFAULT '{}'`,
      `ALTER TABLE orders ADD COLUMN options_json TEXT NOT NULL DEFAULT '{}'`,
      `ALTER TABLE orders ADD COLUMN options_summary TEXT NOT NULL DEFAULT ''`,
    ];
    for (const sql of alters) {
      try {
        await db.prepare(sql).run();
      } catch {
        // Column already exists
      }
    }

    const flag = await db
      .prepare(`SELECT value FROM settings WHERE key = 'catalog_v2_plus10_seeded'`)
      .first();
    if (!flag || flag.value !== "1") {
      await seedCatalogV2(db);
    }
    schemaChecked = true;
  }
}

export async function seedCatalogV2(db) {
  const now = nowIso();
  const stmts = [
    db.prepare(`DELETE FROM packages`),
    ...CATALOG_V2_PLUS10.map((p, idx) =>
      db
        .prepare(
          `INSERT INTO packages
           (title, tag, description, price, old_price, status, img, rules, base_guarantee_w, bomb_add_w, sort_order, options_schema_json, pricing_rules_json, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(
          p.title,
          p.tag,
          p.desc,
          p.price,
          p.old || "",
          p.status,
          p.img || "",
          p.rules || "",
          p.base_guarantee_w || 0,
          p.bomb_add_w || 0,
          idx,
          JSON.stringify(p.options_schema || []),
          JSON.stringify(p.pricing_rules || { rules: [], price_formula: "", guarantee_formula: "" }),
          now,
          now
        )
    ),
    db
      .prepare(`INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES ('catalog_v2_plus10_seeded', '1', ?)`)
      .bind(now),
  ];
  await db.batch(stmts);
}

const VALID_OPS = new Set([
  "eq",
  "neq",
  "includes",
  "not_includes",
  "gt",
  "gte",
  "lt",
  "lte",
  "filled",
  "empty",
]);

function sanitizeConditionGroup(raw) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.rules)) return undefined;
  const rules = raw.rules
    .filter((r) => r && typeof r === "object" && String(r.field || "").trim())
    .slice(0, 12)
    .map((r) => ({
      field: String(r.field).trim().slice(0, 32),
      op: VALID_OPS.has(r.op) ? r.op : "eq",
      value: r.value !== undefined && r.value !== null ? String(r.value).slice(0, 80) : "",
    }));
  if (!rules.length) return undefined;
  return { mode: raw.mode === "any" ? "any" : "all", rules };
}

export function parseOptionsSchema(raw) {
  if (Array.isArray(raw)) return raw;
  if (!raw) return [];
  try {
    const parsed = JSON.parse(String(raw));
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function parsePricingRules(raw) {
  const empty = { rules: [], price_formula: "", guarantee_formula: "" };
  if (!raw) return empty;
  if (typeof raw === "object") {
    return {
      rules: Array.isArray(raw.rules) ? raw.rules : [],
      price_formula: String(raw.price_formula || "").trim(),
      guarantee_formula: String(raw.guarantee_formula || "").trim(),
    };
  }
  try {
    const parsed = JSON.parse(String(raw));
    if (!parsed || typeof parsed !== "object") return empty;
    return {
      rules: Array.isArray(parsed.rules) ? parsed.rules : [],
      price_formula: String(parsed.price_formula || "").trim(),
      guarantee_formula: String(parsed.guarantee_formula || "").trim(),
    };
  } catch {
    return empty;
  }
}

export function sanitizePricingRules(raw) {
  const parsed = parsePricingRules(raw);
  const priceOps = new Set(["none", "set", "add", "sub", "mul"]);
  const guarOps = new Set(["none", "set", "add", "sub"]);
  const rules = (parsed.rules || [])
    .filter((r) => r && typeof r === "object")
    .slice(0, 30)
    .map((r, idx) => ({
      label: String(r.label || `联动规则 ${idx + 1}`).trim().slice(0, 60),
      when: sanitizeConditionGroup(r.when) || { mode: "all", rules: [] },
      price_op: priceOps.has(r.price_op) ? r.price_op : "none",
      price_value: String(r.price_value ?? "").trim().slice(0, 160),
      guarantee_op: guarOps.has(r.guarantee_op) ? r.guarantee_op : "none",
      guarantee_value: String(r.guarantee_value ?? "").trim().slice(0, 160),
    }));
  return {
    rules,
    price_formula: String(parsed.price_formula || "").trim().slice(0, 500),
    guarantee_formula: String(parsed.guarantee_formula || "").trim().slice(0, 500),
  };
}

export function sanitizeOptionsSchema(raw) {
  const list = parseOptionsSchema(raw);
  const out = [];
  const usedKeys = new Set();
  for (let i = 0; i < Math.min(list.length, 25); i++) {
    const f = list[i];
    if (!f || typeof f !== "object") continue;
    const type = ["select", "checkbox", "text", "number"].includes(f.type) ? f.type : "text";
    let key = String(f.key || `field_${i + 1}`)
      .trim()
      .replace(/[^a-zA-Z0-9_-]/g, "_")
      .slice(0, 32);
    if (!key || usedKeys.has(key)) key = `field_${i + 1}`;
    usedKeys.add(key);

    const field = {
      key,
      label: String(f.label || `选项 ${i + 1}`).trim().slice(0, 40),
      type,
      required: !!f.required,
    };
    if (f.placeholder) field.placeholder = String(f.placeholder).trim().slice(0, 80);
    if (f.default_value !== undefined) field.default_value = f.default_value;

    const vif = sanitizeConditionGroup(f.visible_if);
    if (vif) {
      field.visible_if = vif;
    } else if (f.show_when && f.show_when.field && f.show_when.equals !== undefined) {
      field.visible_if = {
        mode: "all",
        rules: [{ field: String(f.show_when.field).trim(), op: "eq", value: String(f.show_when.equals) }],
      };
    }

    if (type === "select" || type === "checkbox") {
      const opts = Array.isArray(f.options) ? f.options : [];
      field.options = opts
        .filter((o) => o && typeof o === "object" && String(o.label || "").trim())
        .slice(0, 25)
        .map((o, oi) => {
          const item = {
            value: String(o.value || `opt_${oi + 1}`).trim().slice(0, 40),
            label: String(o.label).trim().slice(0, 50),
          };
          if (o.price_override !== undefined && o.price_override !== "" && o.price_override !== null) {
            const num = parseFloat(o.price_override);
            if (!isNaN(num)) item.price_override = num;
          }
          if (o.price_delta !== undefined && o.price_delta !== "" && o.price_delta !== null) {
            const num = parseFloat(o.price_delta);
            if (!isNaN(num) && num !== 0) item.price_delta = num;
          }
          if (
            o.guarantee_delta_w !== undefined &&
            o.guarantee_delta_w !== "" &&
            o.guarantee_delta_w !== null
          ) {
            const num = parseFloat(o.guarantee_delta_w);
            if (!isNaN(num) && num !== 0) item.guarantee_delta_w = num;
          }
          const ovif = sanitizeConditionGroup(o.visible_if);
          if (ovif) item.visible_if = ovif;
          return item;
        });
    } else if (type === "number") {
      if (f.min !== undefined && f.min !== "") field.min = parseFloat(f.min) || 0;
      if (f.max !== undefined && f.max !== "") field.max = parseFloat(f.max) || 999;
      if (f.unit) field.unit = String(f.unit).trim().slice(0, 12);
      if (f.price_per_unit !== undefined && f.price_per_unit !== "") {
        field.price_per_unit = parseFloat(f.price_per_unit) || 0;
      }
      if (f.guarantee_per_unit_w !== undefined && f.guarantee_per_unit_w !== "") {
        field.guarantee_per_unit_w = parseFloat(f.guarantee_per_unit_w) || 0;
      }
    }

    out.push(field);
  }
  return out;
}

/**
 * 服务端权威算价 + 多条件显隐 + 联动规则与安全公式引擎
 */
export function evaluatePackagePrice(pkg, rawSelections = {}) {
  const selections = rawSelections && typeof rawSelections === "object" ? rawSelections : {};
  const schema = parseOptionsSchema(pkg.options_schema || pkg.options_schema_json);
  const pricingCfg = parsePricingRules(pkg.pricing_rules || pkg.pricing_rules_json);

  const rawPriceStr = String(pkg.price ?? "面议").trim();
  const isNumericBase = /^\d+(\.\d+)?$/.test(rawPriceStr);
  let basePrice = isNumericBase ? parseFloat(rawPriceStr) : 0;
  let finalPrice = basePrice;
  let hasNumericPrice = isNumericBase;

  const baseGuarantee = parseFloat(pkg.base_guarantee_w) || 0;
  let finalGuarantee = baseGuarantee;
  const bombAdd = parseFloat(pkg.bomb_add_w) || 0;

  const normalized = {};
  const visibleFields = [];
  const visibleOptions = {};
  const breakdown = [];
  const summaryParts = [];
  const errors = [];
  let formulaError = "";

  if (hasNumericPrice) {
    breakdown.push({ label: "基础单价", price_delta: basePrice, guarantee_delta_w: baseGuarantee });
  }

  for (const field of schema) {
    const evalCtxValues = { ...selections, ...normalized };
    if (!evaluateConditionGroup(field.visible_if, field.show_when, evalCtxValues)) {
      continue;
    }
    visibleFields.push(field.key);
    const rawVal = selections[field.key];

    if (field.type === "select") {
      const allOpts = field.options || [];
      const opts = allOpts.filter((o) => evaluateConditionGroup(o.visible_if, null, evalCtxValues));
      visibleOptions[field.key] = opts.map((o) => o.value);

      let chosenVal =
        rawVal !== undefined && rawVal !== ""
          ? String(rawVal)
          : field.default_value !== undefined
            ? String(field.default_value)
            : opts[0]?.value || "";
      let opt = opts.find((o) => o.value === chosenVal);
      if (!opt && opts.length > 0) {
        opt = opts[0];
        chosenVal = opt.value;
      }
      if (!opt) {
        if (field.required) errors.push(`请选择「${field.label}」`);
        continue;
      }
      normalized[field.key] = opt.value;
      let deltaP = 0;
      if (opt.price_override !== undefined && opt.price_override !== null) {
        if (breakdown.length > 0 && breakdown[0].label === "基础单价") {
          breakdown[0] = {
            label: `${field.label}：${opt.label}`,
            price_delta: opt.price_override,
            guarantee_delta_w: baseGuarantee,
          };
          finalPrice = finalPrice - basePrice + opt.price_override;
          basePrice = opt.price_override;
        } else {
          finalPrice = opt.price_override;
          breakdown.push({
            label: `${field.label}：${opt.label}`,
            price_delta: opt.price_override,
            guarantee_delta_w: 0,
          });
        }
        hasNumericPrice = true;
      } else if (opt.price_delta) {
        deltaP = Number(opt.price_delta) || 0;
        finalPrice += deltaP;
        hasNumericPrice = true;
        breakdown.push({
          label: `${field.label}：${opt.label}`,
          price_delta: deltaP,
          guarantee_delta_w: Number(opt.guarantee_delta_w) || 0,
        });
      }
      if (opt.guarantee_delta_w) {
        finalGuarantee += Number(opt.guarantee_delta_w) || 0;
      }
      const pTag =
        opt.price_override !== undefined
          ? `¥${opt.price_override}`
          : deltaP > 0
            ? `+¥${deltaP}`
            : deltaP < 0
              ? `-¥${Math.abs(deltaP)}`
              : "";
      summaryParts.push(`${field.label}：${opt.label}${pTag ? ` (${pTag})` : ""}`);
    } else if (field.type === "checkbox") {
      const allOpts = field.options || [];
      const opts = allOpts.filter((o) => evaluateConditionGroup(o.visible_if, null, evalCtxValues));
      visibleOptions[field.key] = opts.map((o) => o.value);

      const arr = Array.isArray(rawVal) ? rawVal.map(String) : [];
      const matched = opts.filter((o) => arr.includes(o.value));
      if (field.required && !matched.length) {
        errors.push(`请至少勾选一项「${field.label}」`);
      }
      normalized[field.key] = matched.map((o) => o.value);
      for (const opt of matched) {
        const dp = Number(opt.price_delta) || 0;
        const dg = Number(opt.guarantee_delta_w) || 0;
        if (dp !== 0) {
          finalPrice += dp;
          hasNumericPrice = true;
        }
        if (dg !== 0) finalGuarantee += dg;
        breakdown.push({
          label: `${field.label}：${opt.label}`,
          price_delta: dp,
          guarantee_delta_w: dg,
        });
        summaryParts.push(
          `${opt.label}${dp > 0 ? ` (+¥${dp})` : dp < 0 ? ` (-¥${Math.abs(dp)})` : ""}`
        );
      }
    } else if (field.type === "number") {
      const rawNum =
        rawVal !== undefined && rawVal !== ""
          ? parseFloat(rawVal)
          : field.default_value !== undefined
            ? parseFloat(field.default_value)
            : field.min ?? 0;
      if (isNaN(rawNum)) {
        if (field.required) errors.push(`请填写有效的「${field.label}」`);
        continue;
      }
      let val = rawNum;
      if (field.min !== undefined && val < field.min) val = field.min;
      if (field.max !== undefined && val > field.max) val = field.max;
      normalized[field.key] = val;
      const dp = val * (Number(field.price_per_unit) || 0);
      const dg = val * (Number(field.guarantee_per_unit_w) || 0);
      if (dp !== 0) {
        finalPrice += dp;
        hasNumericPrice = true;
      }
      if (dg !== 0) finalGuarantee += dg;
      if (val !== 0 || field.required) {
        breakdown.push({
          label: `${field.label}：${val}${field.unit || ""}`,
          price_delta: dp,
          guarantee_delta_w: dg,
        });
        summaryParts.push(`${field.label}：${val}${field.unit || ""}`);
      }
    } else {
      const str = String(rawVal ?? "").trim().slice(0, 120);
      if (field.required && !str) {
        errors.push(`请填写「${field.label}」`);
      }
      normalized[field.key] = str;
      if (str) {
        summaryParts.push(`${field.label}：${str}`);
      }
    }
  }

  // 执行可视化联动定价规则（pricing_rules.rules）
  const buildCtx = () => ({
    base_price: basePrice,
    price: finalPrice,
    base_guarantee_w: baseGuarantee,
    guarantee: finalGuarantee,
    bomb_add_w: bombAdd,
    f: normalized,
    ...normalized,
  });

  for (const rule of pricingCfg.rules || []) {
    if (!evaluateConditionGroup(rule.when, null, normalized)) continue;
    let deltaP = 0;
    let deltaG = 0;
    try {
      const ctx = buildCtx();
      if (rule.price_op && rule.price_op !== "none") {
        const val = evaluateNumericExpression(rule.price_value, ctx);
        const before = finalPrice;
        if (rule.price_op === "set") finalPrice = val;
        else if (rule.price_op === "add") finalPrice += val;
        else if (rule.price_op === "sub") finalPrice -= val;
        else if (rule.price_op === "mul") finalPrice *= val;
        deltaP = Math.round((finalPrice - before) * 100) / 100;
        hasNumericPrice = true;
      }
      if (rule.guarantee_op && rule.guarantee_op !== "none") {
        const val = evaluateNumericExpression(rule.guarantee_value, ctx);
        const before = finalGuarantee;
        if (rule.guarantee_op === "set") finalGuarantee = val;
        else if (rule.guarantee_op === "add") finalGuarantee += val;
        else if (rule.guarantee_op === "sub") finalGuarantee -= val;
        deltaG = Math.round((finalGuarantee - before) * 100) / 100;
      }
      if (deltaP !== 0 || deltaG !== 0) {
        breakdown.push({
          label: rule.label || "联动规则",
          price_delta: deltaP,
          guarantee_delta_w: deltaG,
        });
      }
    } catch (e) {
      formulaError = `联动规则「${rule.label || ""}」公式错误：${e.message}`;
    }
  }

  // 执行高级最终公式（可选）
  if (pricingCfg.price_formula) {
    try {
      const before = finalPrice;
      const computed = evaluateNumericExpression(pricingCfg.price_formula, buildCtx());
      const diff = Math.round((computed - before) * 100) / 100;
      finalPrice = computed;
      hasNumericPrice = true;
      if (diff !== 0) {
        breakdown.push({ label: "自定义单价公式调整", price_delta: diff, guarantee_delta_w: 0 });
      }
    } catch (e) {
      formulaError = `单价公式错误：${e.message}`;
    }
  }

  if (pricingCfg.guarantee_formula) {
    try {
      const before = finalGuarantee;
      const computed = evaluateNumericExpression(pricingCfg.guarantee_formula, buildCtx());
      const diff = Math.round((computed - before) * 100) / 100;
      finalGuarantee = computed;
      if (diff !== 0) {
        breakdown.push({ label: "自定义保底公式调整", price_delta: 0, guarantee_delta_w: diff });
      }
    } catch (e) {
      formulaError = `保底公式错误：${e.message}`;
    }
  }

  finalPrice = Math.max(0, Math.round(finalPrice * 100) / 100);
  finalGuarantee = Math.max(0, Math.round(finalGuarantee * 100) / 100);

  return {
    ok: errors.length === 0 && !formulaError,
    errors,
    formula_error: formulaError,
    is_numeric_price: hasNumericPrice,
    base_price: basePrice,
    final_price: finalPrice,
    price_display: hasNumericPrice ? String(finalPrice) : rawPriceStr,
    base_guarantee_w: baseGuarantee,
    final_guarantee_w: finalGuarantee,
    bomb_add_w: bombAdd,
    visible_fields: visibleFields,
    visible_options: visibleOptions,
    breakdown,
    normalized_selections: normalized,
    summary_text: summaryParts.join(" · "),
  };
}
