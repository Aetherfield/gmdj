import { nowIso } from "./validate.js";
import { runPackageScript } from "./script.js";

/**
 * 新版价目表（全员基础价 +10 元，炸单一把加 60 万，全部采用 once + changed 脚本驱动）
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
    script_once: `select("plat", "游玩平台", ["端游", "手游"], "端游")

select("difficulty", "难度选择", [
  { value: "confidential", label: "机密（不包卡）" },
  { value: "top_secret", label: "绝密（不包卡）" }
], "confidential")`,
    script_changed: `filterHitters({ plat: val("plat") })

if (val("difficulty") == "top_secret") {
  setPrice(40, "绝密（不包卡）")
} else {
  setPrice(30, "机密（不包卡）")
}`,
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
    script_once: `select("plat", "游玩平台", ["端游", "手游"], "端游")

select("mode", "行动模式", [
  { value: "top_secret", label: "绝密（不包卡）" },
  { value: "custom_secret", label: "指定绝密（不包卡）" }
], "top_secret")

text("custom_map", "指定绝密地图", {
  placeholder: "请填写指定的绝密地图名称",
  required: true,
  visible: false
})`,
    script_changed: `filterHitters({ plat: val("plat") })

if (val("mode") == "custom_secret") {
  show("custom_map")
  setPrice(65, "指定绝密（不包卡）")
} else {
  hide("custom_map")
  setPrice(60, "绝密（不包卡）")
}`,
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
    script_once: `select("plat", "游玩平台", ["端游", "手游"], "端游")

select("mode", "结单方式", [
  { value: "any_red", label: "任意红结（不包全卡）" },
  { value: "specific_small_red", label: "指定小红（不包全卡）" }
], "any_red")

text("target_item", "指定小红名称", {
  placeholder: "请填写要指定的小红物品名称（低于100w）",
  required: true,
  visible: false
})`,
    script_changed: `filterHitters({ plat: val("plat") })

if (val("mode") == "specific_small_red") {
  show("target_item")
  setPrice(45, "指定小红（不包全卡）")
} else {
  hide("target_item")
  setPrice(35, "任意红结（不包全卡）")
}`,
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
    script_once: `select("plat", "游玩平台", ["端游", "手游"], "端游")

select("mode", "结单方式", [
  { value: "any_big_red", label: "任意大红（不包全卡）" },
  { value: "specific_big_red", label: "指定大红（不包全卡）" }
], "any_big_red")

text("target_item", "指定大红名称", {
  placeholder: "请填写要指定的大红物品名称（100w~500w）",
  required: true,
  visible: false
})`,
    script_changed: `filterHitters({ plat: val("plat") })

if (val("mode") == "specific_big_red") {
  show("target_item")
  setPrice(140, "指定大红（不包全卡）")
} else {
  hide("target_item")
  setPrice(70, "任意大红（不包全卡）")
}`,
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
    script_once: `select("plat", "游玩平台", ["端游", "手游"], "端游")

checkbox("addons", "可选加购", [
  { value: "room_card", label: "包房卡 (+30r)" }
])`,
    script_changed: `filterHitters({ plat: val("plat") })

setPrice(90, "绝航找油基础价")
if (has("addons", "room_card")) {
  addPrice(30, "包房卡")
}`,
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
    script_once: `select("plat", "游玩平台", ["端游", "手游"], "端游")

checkbox("addons", "可选加购", [
  { value: "room_card", label: "包房卡 (+30r)" }
])`,
    script_changed: `filterHitters({ plat: val("plat") })

setPrice(110, "黄金矿工基础价")
if (has("addons", "room_card")) {
  addPrice(30, "包房卡")
}`,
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
    script_once: `select("plat", "游玩平台", ["端游", "手游"], "端游")

checkbox("addons", "可选加购", [
  { value: "room_card", label: "包房卡 (+30r)" }
])`,
    script_changed: `filterHitters({ plat: val("plat") })

setPrice(110, "自力更生基础价")
if (has("addons", "room_card")) {
  addPrice(30, "包房卡")
}`,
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
    script_once: `select("plat", "游玩平台", ["端游", "手游"], "端游")

text("note_pref", "偏好 / 备注（选填）", {
  placeholder: "如期望上线时间、平台等"
})`,
    script_changed: `filterHitters({ plat: val("plat") })

setPrice(130, "26年福利单")`,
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
    script_once: `select("plat", "游玩平台", ["端游", "手游"], "端游")

text("note_pref", "偏好 / 备注（选填）", {
  placeholder: "如常用干员、上线时间等"
})`,
    script_changed: `filterHitters({ plat: val("plat") })

setPrice(130, "性价比单")`,
  },
];

let schemaChecked = false;

export async function ensureDynamicPackageSchema(db) {
  if (!db) return;
  if (!schemaChecked) {
    const alters = [
      `ALTER TABLE packages ADD COLUMN options_schema_json TEXT NOT NULL DEFAULT '[]'`,
      `ALTER TABLE packages ADD COLUMN pricing_rules_json TEXT NOT NULL DEFAULT '{}'`,
      `ALTER TABLE packages ADD COLUMN script_once TEXT NOT NULL DEFAULT ''`,
      `ALTER TABLE packages ADD COLUMN script_changed TEXT NOT NULL DEFAULT ''`,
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
      .prepare(`SELECT value FROM settings WHERE key = 'catalog_v4_plat_seeded'`)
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
           (title, tag, description, price, old_price, status, img, rules, base_guarantee_w, bomb_add_w, sort_order, script_once, script_changed, created_at, updated_at)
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
          p.script_once || "",
          p.script_changed || "",
          now,
          now
        )
    ),
    db
      .prepare(`INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES ('catalog_v2_plus10_seeded', '1', ?)`)
      .bind(now),
    db
      .prepare(`INSERT OR REPLACE INTO settings (key, value, updated_at) VALUES ('catalog_v4_plat_seeded', '1', ?)`)
      .bind(now),
  ];
  await db.batch(stmts);
}

/**
 * 服务端权威算价入口：运行 once + changed 双段脚本
 */
export function evaluatePackagePrice(pkg, rawSelections = {}) {
  return runPackageScript(pkg, rawSelections);
}
