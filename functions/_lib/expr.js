/**
 * 零 eval / 零 new Function 的纯 JS 安全表达式求值器 + 多条件显隐判断引擎
 * 100% 兼容 Cloudflare Workers / Pages Functions 免费版，无安全逃逸风险。
 */

const BLOCKED_PROPS = new Set(["__proto__", "prototype", "constructor"]);

const SAFE_FUNCS = {
  min: (...args) => Math.min(...args.map(Number)),
  max: (...args) => Math.max(...args.map(Number)),
  round: (x, d = 0) => {
    const p = 10 ** (Number(d) || 0);
    return Math.round(Number(x) * p) / p;
  },
  floor: (x) => Math.floor(Number(x)),
  ceil: (x) => Math.ceil(Number(x)),
  abs: (x) => Math.abs(Number(x)),
  clamp: (x, lo, hi) => Math.min(Number(hi), Math.max(Number(lo), Number(x))),
  includes: (arr, item) =>
    Array.isArray(arr) ? arr.map(String).includes(String(item)) : String(arr ?? "").includes(String(item)),
  len: (x) => (Array.isArray(x) || typeof x === "string" ? x.length : 0),
  num: (x) => {
    const n = parseFloat(x);
    return isNaN(n) ? 0 : n;
  },
};

function tokenize(input) {
  const src = String(input || "").trim();
  if (src.length > 500) throw new Error("公式长度不能超过 500 字符");
  const tokens = [];
  let i = 0;

  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    // Number
    if (/\d/.test(ch) || (ch === "." && /\d/.test(src[i + 1] || ""))) {
      let start = i;
      while (i < src.length && /[\d.]/.test(src[i])) i++;
      const num = Number(src.slice(start, i));
      if (isNaN(num)) throw new Error(`无效数字: ${src.slice(start, i)}`);
      tokens.push({ t: "num", v: num });
      continue;
    }
    // String
    if (ch === "'" || ch === '"') {
      const q = ch;
      i++;
      let out = "";
      while (i < src.length && src[i] !== q) {
        if (src[i] === "\\" && i + 1 < src.length) {
          out += src[i + 1];
          i += 2;
        } else {
          out += src[i++];
        }
      }
      if (src[i] !== q) throw new Error("字符串引号未闭合");
      i++;
      tokens.push({ t: "str", v: out });
      continue;
    }
    // Two-char operators
    const two = src.slice(i, i + 2);
    if (["==", "!=", ">=", "<=", "&&", "||"].includes(two)) {
      tokens.push({ t: "op", v: two });
      i += 2;
      continue;
    }
    // Single-char operators & punctuation
    if ("+-*/%><!?:(),.".includes(ch)) {
      tokens.push({ t: "op", v: ch });
      i++;
      continue;
    }
    // Identifier (supports Unicode/Chinese keys too)
    if (/[a-zA-Z_$\u4e00-\u9fa5]/.test(ch)) {
      let start = i;
      while (i < src.length && /[a-zA-Z0-9_$\u4e00-\u9fa5-]/.test(src[i])) i++;
      const id = src.slice(start, i);
      if (id === "true") tokens.push({ t: "bool", v: true });
      else if (id === "false") tokens.push({ t: "bool", v: false });
      else if (id === "null") tokens.push({ t: "null", v: null });
      else tokens.push({ t: "id", v: id });
      continue;
    }
    throw new Error(`无法识别的字符: ${ch}`);
  }
  tokens.push({ t: "eof", v: null });
  return tokens;
}

export function evaluateExpression(expr, context = {}) {
  const tokens = tokenize(expr);
  let pos = 0;
  let steps = 0;
  const maxSteps = 500;

  const peek = () => tokens[pos];
  const next = () => {
    if (++steps > maxSteps) throw new Error("公式计算步数超限");
    return tokens[pos++];
  };
  const matchOp = (v) => {
    if (peek().t === "op" && peek().v === v) {
      next();
      return true;
    }
    return false;
  };

  function parseTernary() {
    const cond = parseOr();
    if (matchOp("?")) {
      const a = parseTernary();
      if (!matchOp(":")) throw new Error("三元表达式缺少 ':'");
      const b = parseTernary();
      return cond ? a : b;
    }
    return cond;
  }

  function parseOr() {
    let left = parseAnd();
    while (matchOp("||")) {
      const right = parseAnd();
      left = Boolean(left) || Boolean(right);
    }
    return left;
  }

  function parseAnd() {
    let left = parseEquality();
    while (matchOp("&&")) {
      const right = parseEquality();
      left = Boolean(left) && Boolean(right);
    }
    return left;
  }

  function parseEquality() {
    let left = parseCompare();
    while (peek().t === "op" && (peek().v === "==" || peek().v === "!=")) {
      const op = next().v;
      const right = parseCompare();
      left = op === "==" ? left == right : left != right;
    }
    return left;
  }

  function parseCompare() {
    let left = parseAdd();
    while (peek().t === "op" && [">", ">=", "<", "<="].includes(peek().v)) {
      const op = next().v;
      const right = parseAdd();
      const l = Number(left);
      const r = Number(right);
      if (op === ">") left = l > r;
      else if (op === ">=") left = l >= r;
      else if (op === "<") left = l < r;
      else left = l <= r;
    }
    return left;
  }

  function parseAdd() {
    let left = parseMul();
    while (peek().t === "op" && (peek().v === "+" || peek().v === "-")) {
      const op = next().v;
      const right = parseMul();
      left = op === "+" ? Number(left) + Number(right) : Number(left) - Number(right);
    }
    return left;
  }

  function parseMul() {
    let left = parseUnary();
    while (peek().t === "op" && ["*", "/", "%"].includes(peek().v)) {
      const op = next().v;
      const right = parseUnary();
      if (op === "*") left = Number(left) * Number(right);
      else if (op === "/") left = Number(right) === 0 ? 0 : Number(left) / Number(right);
      else left = Number(right) === 0 ? 0 : Number(left) % Number(right);
    }
    return left;
  }

  function parseUnary() {
    if (matchOp("!")) return !parseUnary();
    if (matchOp("-")) return -Number(parseUnary());
    if (matchOp("+")) return Number(parseUnary());
    return parsePrimary();
  }

  function parsePrimary() {
    const tk = peek();
    if (tk.t === "num" || tk.t === "str" || tk.t === "bool" || tk.t === "null") {
      next();
      return tk.v;
    }
    if (matchOp("(")) {
      const val = parseTernary();
      if (!matchOp(")")) throw new Error("括号未闭合");
      return val;
    }
    if (tk.t === "id") {
      next();
      const name = tk.v;
      // Function call
      if (matchOp("(")) {
        const fn = SAFE_FUNCS[name];
        if (!fn) throw new Error(`不支持的函数: ${name}`);
        const args = [];
        if (!matchOp(")")) {
          do {
            args.push(parseTernary());
          } while (matchOp(","));
          if (!matchOp(")")) throw new Error(`函数 ${name} 缺少右括号`);
        }
        return fn(...args);
      }
      if (BLOCKED_PROPS.has(name)) return undefined;
      let val = Object.prototype.hasOwnProperty.call(context, name) ? context[name] : undefined;
      while (matchOp(".")) {
        const prop = next();
        if (prop.t !== "id" || BLOCKED_PROPS.has(prop.v)) return undefined;
        val = val != null && typeof val === "object" && Object.prototype.hasOwnProperty.call(val, prop.v)
          ? val[prop.v]
          : undefined;
      }
      return val;
    }
    throw new Error(`意外的符号: ${tk.v ?? tk.t}`);
  }

  const result = parseTernary();
  if (peek().t !== "eof") throw new Error(`多余的表达式内容: ${peek().v}`);
  return result;
}

export function evaluateNumericExpression(exprOrNum, context = {}) {
  if (typeof exprOrNum === "number") return isNaN(exprOrNum) ? 0 : exprOrNum;
  const s = String(exprOrNum ?? "").trim();
  if (!s) return 0;
  if (/^-?\d+(\.\d+)?$/.test(s)) return parseFloat(s);
  const v = Number(evaluateExpression(s, context));
  return isNaN(v) ? 0 : v;
}

/**
 * 评估单个条件
 */
export function evaluateSingleCondition(rule, values = {}) {
  if (!rule || !rule.field) return true;
  const cur = values[rule.field];
  const op = rule.op || "eq";
  const target = rule.value;

  switch (op) {
    case "eq":
      return String(cur ?? "") === String(target ?? "");
    case "neq":
      return String(cur ?? "") !== String(target ?? "");
    case "includes":
      return Array.isArray(cur)
        ? cur.map(String).includes(String(target ?? ""))
        : String(cur ?? "").includes(String(target ?? ""));
    case "not_includes":
      return Array.isArray(cur)
        ? !cur.map(String).includes(String(target ?? ""))
        : !String(cur ?? "").includes(String(target ?? ""));
    case "gt":
      return Number(cur || 0) > Number(target || 0);
    case "gte":
      return Number(cur || 0) >= Number(target || 0);
    case "lt":
      return Number(cur || 0) < Number(target || 0);
    case "lte":
      return Number(cur || 0) <= Number(target || 0);
    case "filled":
      return Array.isArray(cur) ? cur.length > 0 : String(cur ?? "").trim().length > 0;
    case "empty":
      return Array.isArray(cur) ? cur.length === 0 : String(cur ?? "").trim().length === 0;
    default:
      return true;
  }
}

/**
 * 评估条件组（支持 AND / OR 以及兼容旧版 show_when: { field, equals }）
 */
export function evaluateConditionGroup(visibleIf, legacyShowWhen, values = {}) {
  if (visibleIf && Array.isArray(visibleIf.rules) && visibleIf.rules.length > 0) {
    const mode = visibleIf.mode === "any" ? "any" : "all";
    return mode === "any"
      ? visibleIf.rules.some((r) => evaluateSingleCondition(r, values))
      : visibleIf.rules.every((r) => evaluateSingleCondition(r, values));
  }
  if (legacyShowWhen && legacyShowWhen.field) {
    return String(values[legacyShowWhen.field] ?? "") === String(legacyShowWhen.equals ?? "");
  }
  return true;
}
