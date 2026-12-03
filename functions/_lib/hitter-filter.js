/**
 * 打手动态筛选引擎：支持按 端(端游/手游/双端)、KD(普通/机密/绝密)、撤离率、战损比、
 * 常玩干员、名字(id)、头衔(title)、押金(dep)、考核(asm) 进行多条件组合筛选。
 */

export function parseLossNum(v) {
  if (typeof v === "number") return isNaN(v) ? 0 : v * (v < 10000 ? 1e3 : 1);
  const s = String(v ?? "").trim().toUpperCase();
  if (!s) return 0;
  const n = parseFloat(s) || 0;
  if (/M$/.test(s)) return n * 1e6;
  if (/W$/.test(s)) return n * 1e4;
  if (/K$/.test(s)) return n * 1e3;
  return n;
}

const FIELD_ALIASES = {
  name: "id",
  game_id: "id",
  id: "id",
  title: "title",
  plat: "plat",
  platform: "plat",
  ops: "ops",
  dep: "dep",
  deposit: "dep",
  asm: "asm",
  assessment: "asm",
  kdN: "kdN",
  kd_n: "kdN",
  kdC: "kdC",
  kd_c: "kdC",
  kdT: "kdT",
  kd_t: "kdT",
  kd: "kdT",
  evac: "evac",
  loss: "loss",
};

const NUMERIC_FIELDS = new Set(["kdN", "kdC", "kdT", "evac", "loss"]);

function getMemberField(m, field) {
  const canonical = FIELD_ALIASES[field] || field;
  if (canonical === "loss") return parseLossNum(m.loss);
  if (canonical === "kdN") return parseFloat(m.kdN ?? m.kd_n) || 0;
  if (canonical === "kdC") return parseFloat(m.kdC ?? m.kd_c) || 0;
  if (canonical === "kdT") return parseFloat(m.kdT ?? m.kd_t) || 0;
  if (canonical === "evac") return parseFloat(m.evac) || 0;
  if (canonical === "id") return String(m.id ?? m.game_id ?? "");
  return String(m[canonical] ?? "");
}

function platMatches(memberPlat, targetPlat) {
  const mp = String(memberPlat || "").trim();
  const tp = String(targetPlat || "").trim();
  if (!tp || tp === "全部") return true;
  if (mp === tp) return true;
  if (mp === "双端" && (tp === "端游" || tp === "手游")) return true;
  return false;
}

export function matchMemberRule(member, rule) {
  if (!rule || !rule.field) return true;
  const field = FIELD_ALIASES[rule.field] || rule.field;
  const op = String(rule.op || "eq").toLowerCase();
  const val = rule.value;
  const cur = getMemberField(member, field);

  if (NUMERIC_FIELDS.has(field)) {
    const a = Number(cur) || 0;
    const b = field === "loss" ? parseLossNum(val) : Number(val) || 0;
    if (op === "==" || op === "eq") return a === b;
    if (op === "!=" || op === "neq") return a !== b;
    if (op === ">" || op === "gt") return a > b;
    if (op === ">=" || op === "gte") return a >= b;
    if (op === "<" || op === "lt") return a < b;
    if (op === "<=" || op === "lte") return a <= b;
    return true;
  }

  const sCur = String(cur ?? "");
  const sCurLow = sCur.toLowerCase();

  // 平台特殊处理：双端自动兼容端游/手游筛选
  if (field === "plat") {
    if (op === "==" || op === "eq") return platMatches(sCur, val);
    if (op === "!=" || op === "neq") return !platMatches(sCur, val);
    if (op === "in") {
      const arr = Array.isArray(val) ? val : String(val ?? "").split(/[,，、\s]+/).filter(Boolean);
      return arr.length === 0 || arr.some((t) => platMatches(sCur, t));
    }
    if (op === "not_in") {
      const arr = Array.isArray(val) ? val : String(val ?? "").split(/[,，、\s]+/).filter(Boolean);
      return !arr.some((t) => platMatches(sCur, t));
    }
  }

  const sVal = String(val ?? "");
  const sValLow = sVal.toLowerCase();

  switch (op) {
    case "==":
    case "eq":
      return sCur === sVal;
    case "!=":
    case "neq":
      return sCur !== sVal;
    case "contain":
    case "contains": {
      if (Array.isArray(val)) {
        return val.some((x) => sCurLow.includes(String(x ?? "").toLowerCase()));
      }
      return sCurLow.includes(sValLow);
    }
    case "not_contain":
    case "not_contains": {
      if (Array.isArray(val)) {
        return !val.some((x) => sCurLow.includes(String(x ?? "").toLowerCase()));
      }
      return !sCurLow.includes(sValLow);
    }
    case "starts_with":
      return sCurLow.startsWith(sValLow);
    case "ends_with":
      return sCurLow.endsWith(sValLow);
    case "in": {
      const arr = Array.isArray(val) ? val.map(String) : sVal.split(/[,，、\s]+/).filter(Boolean);
      return arr.length === 0 || arr.includes(sCur);
    }
    case "not_in": {
      const arr = Array.isArray(val) ? val.map(String) : sVal.split(/[,，、\s]+/).filter(Boolean);
      return !arr.includes(sCur);
    }
    default:
      return true;
  }
}

export function expandShorthandFilter(obj) {
  if (!obj || typeof obj !== "object") return [];
  if (Array.isArray(obj)) {
    return obj.filter((r) => r && typeof r === "object" && r.field);
  }
  const rules = [];
  const push = (field, op, value) => {
    if (value === undefined || value === null || value === "") return;
    if (Array.isArray(value) && value.length === 0) return;
    rules.push({ field, op, value });
  };

  if (obj.plat !== undefined) {
    push("plat", Array.isArray(obj.plat) ? "in" : "eq", obj.plat);
  }
  if (obj.dep !== undefined) {
    push("dep", Array.isArray(obj.dep) ? "in" : "eq", obj.dep);
  }
  if (obj.asm !== undefined) {
    push("asm", Array.isArray(obj.asm) ? "in" : "eq", obj.asm);
  }
  if (obj.kdN_min !== undefined) push("kdN", "gte", obj.kdN_min);
  if (obj.kdN_max !== undefined) push("kdN", "lte", obj.kdN_max);
  if (obj.kdC_min !== undefined) push("kdC", "gte", obj.kdC_min);
  if (obj.kdC_max !== undefined) push("kdC", "lte", obj.kdC_max);
  if (obj.kdT_min !== undefined) push("kdT", "gte", obj.kdT_min);
  if (obj.kdT_max !== undefined) push("kdT", "lte", obj.kdT_max);
  if (obj.kd_min !== undefined) push("kdT", "gte", obj.kd_min);
  if (obj.kd_max !== undefined) push("kdT", "lte", obj.kd_max);
  if (obj.evac_min !== undefined) push("evac", "gte", obj.evac_min);
  if (obj.evac_max !== undefined) push("evac", "lte", obj.evac_max);
  if (obj.loss_min !== undefined) push("loss", "gte", obj.loss_min);
  if (obj.loss_max !== undefined) push("loss", "lte", obj.loss_max);

  if (obj.ops_contains !== undefined) push("ops", "contains", obj.ops_contains);
  if (obj.ops_not_contains !== undefined) push("ops", "not_contains", obj.ops_not_contains);
  if (obj.name_contains !== undefined) push("id", "contains", obj.name_contains);
  if (obj.name_not_contains !== undefined) push("id", "not_contains", obj.name_not_contains);
  if (obj.name_eq !== undefined) push("id", "eq", obj.name_eq);
  if (obj.name_neq !== undefined) push("id", "neq", obj.name_neq);
  if (obj.name_starts !== undefined) push("id", "starts_with", obj.name_starts);
  if (obj.title_contains !== undefined) push("title", "contains", obj.title_contains);
  if (obj.title_eq !== undefined) push("title", "eq", obj.title_eq);
  if (obj.title_neq !== undefined) push("title", "neq", obj.title_neq);

  return rules;
}

export function filterMembersByRules(members, rules) {
  const list = Array.isArray(members) ? members : [];
  const activeRules = Array.isArray(rules) ? rules : [];
  if (!activeRules.length) {
    return {
      allowedIds: null, // null means all active members allowed
      matchedCount: list.length,
      totalCount: list.length,
    };
  }
  const matched = list.filter((m) => activeRules.every((r) => matchMemberRule(m, r)));
  return {
    allowedIds: matched.map((m) => m.db_id ?? m.id),
    matchedCount: matched.length,
    totalCount: list.length,
  };
}
