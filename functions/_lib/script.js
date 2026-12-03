import { expandShorthandFilter } from "./hitter-filter.js";
/**
 * 零 eval / 零 new Function 的纯 JS 沙箱脚本解释器（支持 once + changed 双段式动态单子脚本）
 * 100% 兼容 Cloudflare Workers / Pages Functions 免费版。
 *
 * 支持语法：
 *   - 注释：// 单行  /* 多行 *\/
 *   - 变量与赋值：let x = 1; x += 2; x = ...
 *   - 控制流：if (...) { ... } else if (...) { ... } else { ... }，for (let item of arr) { ... }
 *   - 数据类型：数字、字符串、布尔、null、数组 [...]、对象 { k: v }
 *   - 运算符：+ - * / % == != > >= < <= && || ! 三元 ? : 属性访问 a.b / a[i]
 */

const BLOCKED_PROPS = new Set(["__proto__", "prototype", "constructor"]);
const MAX_SCRIPT_LEN = 12000;
const MAX_STEPS = 2500;
const MAX_LOOP_ITER = 200;

function tokenize(src) {
  const s = String(src || "");
  if (s.length > MAX_SCRIPT_LEN) throw new Error(`脚本过长（上限 ${MAX_SCRIPT_LEN} 字符）`);
  const tokens = [];
  let i = 0;
  let line = 1;

  while (i < s.length) {
    const ch = s[i];
    if (ch === "\n") {
      line++;
      i++;
      continue;
    }
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    // Line comment
    if (ch === "/" && s[i + 1] === "/") {
      i += 2;
      while (i < s.length && s[i] !== "\n") i++;
      continue;
    }
    // Block comment
    if (ch === "/" && s[i + 1] === "*") {
      i += 2;
      while (i < s.length && !(s[i] === "*" && s[i + 1] === "/")) {
        if (s[i] === "\n") line++;
        i++;
      }
      if (i >= s.length) throw new Error(`第 ${line} 行：多行注释未闭合`);
      i += 2;
      continue;
    }
    // Number
    if (/\d/.test(ch) || (ch === "." && /\d/.test(s[i + 1] || ""))) {
      const start = i;
      while (i < s.length && /[\d.]/.test(s[i])) i++;
      const n = Number(s.slice(start, i));
      if (isNaN(n)) throw new Error(`第 ${line} 行：无效数字 ${s.slice(start, i)}`);
      tokens.push({ t: "num", v: n, line });
      continue;
    }
    // String
    if (ch === "'" || ch === '"' || ch === "`") {
      const q = ch;
      i++;
      let out = "";
      while (i < s.length && s[i] !== q) {
        if (s[i] === "\\" && i + 1 < s.length) {
          const esc = s[i + 1];
          out += esc === "n" ? "\n" : esc === "t" ? "\t" : esc;
          i += 2;
        } else {
          if (s[i] === "\n") line++;
          out += s[i++];
        }
      }
      if (s[i] !== q) throw new Error(`第 ${line} 行：字符串引号未闭合`);
      i++;
      tokens.push({ t: "str", v: out, line });
      continue;
    }
    // 3-char & 2-char operators
    const three = s.slice(i, i + 3);
    if (three === "===" || three === "!==") {
      tokens.push({ t: "op", v: three.slice(0, 2), line });
      i += 3;
      continue;
    }
    const two = s.slice(i, i + 2);
    if (["==", "!=", ">=", "<=", "&&", "||", "+=", "-=", "*=", "/="].includes(two)) {
      tokens.push({ t: "op", v: two, line });
      i += 2;
      continue;
    }
    // Single-char punctuation/operators
    if ("+-*/%><!?:(),.{}[];=".includes(ch)) {
      tokens.push({ t: "op", v: ch, line });
      i++;
      continue;
    }
    // Identifier / keyword
    if (/[a-zA-Z_$\u4e00-\u9fa5]/.test(ch)) {
      const start = i;
      while (i < s.length && /[a-zA-Z0-9_$\u4e00-\u9fa5]/.test(s[i])) i++;
      const id = s.slice(start, i);
      if (["let", "const", "var", "if", "else", "for", "of", "return"].includes(id)) {
        tokens.push({ t: "kw", v: id, line });
      } else if (id === "true") {
        tokens.push({ t: "bool", v: true, line });
      } else if (id === "false") {
        tokens.push({ t: "bool", v: false, line });
      } else if (id === "null") {
        tokens.push({ t: "null", v: null, line });
      } else {
        tokens.push({ t: "id", v: id, line });
      }
      continue;
    }
    throw new Error(`第 ${line} 行：无法识别的字符 "${ch}"`);
  }
  tokens.push({ t: "eof", v: null, line });
  return tokens;
}

function parseProgram(src) {
  const tokens = tokenize(src);
  let pos = 0;

  const peek = (offset = 0) => tokens[pos + offset] || tokens[tokens.length - 1];
  const next = () => tokens[pos++];
  const isOp = (v) => peek().t === "op" && peek().v === v;
  const isKw = (v) => peek().t === "kw" && peek().v === v;
  const matchOp = (v) => {
    if (isOp(v)) {
      next();
      return true;
    }
    return false;
  };
  const expectOp = (v) => {
    if (!matchOp(v)) throw new Error(`第 ${peek().line} 行：期望 "${v}"，实际为 "${peek().v ?? peek().t}"`);
  };

  function parseBlock() {
    expectOp("{");
    const body = [];
    while (!isOp("}") && peek().t !== "eof") {
      body.push(parseStatement());
    }
    expectOp("}");
    return { type: "Block", body };
  }

  function parseStatement() {
    while (matchOp(";")) {}
    if (isOp("{")) return parseBlock();

    if (isKw("let") || isKw("const") || isKw("var")) {
      next();
      const id = next();
      if (id.t !== "id") throw new Error(`第 ${id.line} 行：变量声明后需要变量名`);
      let init = null;
      if (matchOp("=")) init = parseExpr();
      matchOp(";");
      return { type: "VarDecl", name: id.v, init };
    }

    if (isKw("if")) {
      next();
      expectOp("(");
      const test = parseExpr();
      expectOp(")");
      const consequent = isOp("{") ? parseBlock() : parseStatement();
      let alternate = null;
      if (isKw("else")) {
        next();
        alternate = isOp("{") ? parseBlock() : parseStatement();
      }
      return { type: "If", test, consequent, alternate };
    }

    if (isKw("for")) {
      next();
      expectOp("(");
      if (isKw("let") || isKw("const") || isKw("var")) next();
      const id = next();
      if (id.t !== "id") throw new Error(`第 ${id.line} 行：for 循环需要迭代变量名`);
      if (!isKw("of")) throw new Error(`第 ${peek().line} 行：仅支持 for (let x of arr) 语法`);
      next();
      const iterable = parseExpr();
      expectOp(")");
      const body = isOp("{") ? parseBlock() : parseStatement();
      return { type: "ForOf", name: id.v, iterable, body };
    }

    if (isKw("return")) {
      next();
      const arg = !isOp(";") && !isOp("}") && peek().t !== "eof" ? parseExpr() : null;
      matchOp(";");
      return { type: "Return", arg };
    }

    const expr = parseExpr();
    matchOp(";");
    return { type: "ExprStmt", expr };
  }

  function parseExpr() {
    return parseAssign();
  }

  function parseAssign() {
    const left = parseTernary();
    if (peek().t === "op" && ["=", "+=", "-=", "*=", "/="].includes(peek().v)) {
      const op = next().v;
      const right = parseAssign();
      if (left.type !== "Ident" && left.type !== "Member") {
        throw new Error(`第 ${peek().line} 行：无效的赋值目标`);
      }
      return { type: "Assign", op, left, right };
    }
    return left;
  }

  function parseTernary() {
    const cond = parseOr();
    if (matchOp("?")) {
      const a = parseAssign();
      expectOp(":");
      const b = parseAssign();
      return { type: "Ternary", cond, a, b };
    }
    return cond;
  }

  function parseOr() {
    let left = parseAnd();
    while (matchOp("||")) left = { type: "Logical", op: "||", left, right: parseAnd() };
    return left;
  }

  function parseAnd() {
    let left = parseEq();
    while (matchOp("&&")) left = { type: "Logical", op: "&&", left, right: parseEq() };
    return left;
  }

  function parseEq() {
    let left = parseCmp();
    while (peek().t === "op" && (peek().v === "==" || peek().v === "!=")) {
      left = { type: "Binary", op: next().v, left, right: parseCmp() };
    }
    return left;
  }

  function parseCmp() {
    let left = parseAdd();
    while (peek().t === "op" && [">", ">=", "<", "<="].includes(peek().v)) {
      left = { type: "Binary", op: next().v, left, right: parseAdd() };
    }
    return left;
  }

  function parseAdd() {
    let left = parseMul();
    while (peek().t === "op" && (peek().v === "+" || peek().v === "-")) {
      left = { type: "Binary", op: next().v, left, right: parseMul() };
    }
    return left;
  }

  function parseMul() {
    let left = parseUnary();
    while (peek().t === "op" && ["*", "/", "%"].includes(peek().v)) {
      left = { type: "Binary", op: next().v, left, right: parseUnary() };
    }
    return left;
  }

  function parseUnary() {
    if (matchOp("!")) return { type: "Unary", op: "!", arg: parseUnary() };
    if (matchOp("-")) return { type: "Unary", op: "-", arg: parseUnary() };
    if (matchOp("+")) return { type: "Unary", op: "+", arg: parseUnary() };
    return parsePostfix();
  }

  function parsePostfix() {
    let node = parsePrimary();
    while (true) {
      if (matchOp(".")) {
        const prop = next();
        if (prop.t !== "id" && prop.t !== "kw") {
          throw new Error(`第 ${prop.line} 行："." 后需要属性名`);
        }
        node = { type: "Member", object: node, prop: prop.v, computed: false };
      } else if (matchOp("[")) {
        const index = parseExpr();
        expectOp("]");
        node = { type: "Member", object: node, prop: index, computed: true };
      } else if (matchOp("(")) {
        const args = [];
        if (!isOp(")")) {
          do {
            args.push(parseExpr());
          } while (matchOp(","));
        }
        expectOp(")");
        node = { type: "Call", callee: node, args };
      } else {
        break;
      }
    }
    return node;
  }

  function parsePrimary() {
    const tk = peek();
    if (tk.t === "num" || tk.t === "str" || tk.t === "bool" || tk.t === "null") {
      next();
      return { type: "Lit", value: tk.v };
    }
    if (tk.t === "id") {
      next();
      return { type: "Ident", name: tk.v };
    }
    if (matchOp("(")) {
      const expr = parseExpr();
      expectOp(")");
      return expr;
    }
    if (matchOp("[")) {
      const elements = [];
      if (!isOp("]")) {
        do {
          if (isOp("]")) break;
          elements.push(parseExpr());
        } while (matchOp(","));
      }
      expectOp("]");
      return { type: "Array", elements };
    }
    if (matchOp("{")) {
      const props = [];
      if (!isOp("}")) {
        do {
          if (isOp("}")) break;
          const k = next();
          if (k.t !== "id" && k.t !== "str" && k.t !== "kw") {
            throw new Error(`第 ${k.line} 行：对象键名无效`);
          }
          expectOp(":");
          const val = parseExpr();
          props.push({ key: k.v, val });
        } while (matchOp(","));
      }
      expectOp("}");
      return { type: "Object", props };
    }
    throw new Error(`第 ${tk.line} 行：意外的符号 "${tk.v ?? tk.t}"`);
  }

  const body = [];
  while (peek().t !== "eof") {
    body.push(parseStatement());
  }
  return { type: "Block", body };
}

function runAst(ast, globals, stepCounter) {
  const scopes = [Object.create(null)];
  const RETURN_SIGNAL = Symbol("return");

  const getVar = (name) => {
    if (BLOCKED_PROPS.has(name)) return undefined;
    for (let i = scopes.length - 1; i >= 0; i--) {
      if (Object.prototype.hasOwnProperty.call(scopes[i], name)) return scopes[i][name];
    }
    if (Object.prototype.hasOwnProperty.call(globals, name)) return globals[name];
    return undefined;
  };

  const setVar = (name, val) => {
    if (BLOCKED_PROPS.has(name)) return val;
    for (let i = scopes.length - 1; i >= 0; i--) {
      if (Object.prototype.hasOwnProperty.call(scopes[i], name)) {
        scopes[i][name] = val;
        return val;
      }
    }
    scopes[scopes.length - 1][name] = val;
    return val;
  };

  function tick() {
    if (++stepCounter.count > MAX_STEPS) {
      throw new Error(`脚本执行步数超过上限（${MAX_STEPS} 步），请检查是否存在死循环`);
    }
  }

  function exec(node) {
    if (!node) return undefined;
    tick();
    switch (node.type) {
      case "Block": {
        scopes.push(Object.create(null));
        try {
          for (const stmt of node.body) {
            const res = exec(stmt);
            if (res && res[RETURN_SIGNAL]) return res;
          }
        } finally {
          scopes.pop();
        }
        return undefined;
      }
      case "VarDecl": {
        scopes[scopes.length - 1][node.name] = node.init ? evalExpr(node.init) : null;
        return undefined;
      }
      case "If": {
        if (evalExpr(node.test)) return exec(node.consequent);
        if (node.alternate) return exec(node.alternate);
        return undefined;
      }
      case "ForOf": {
        const list = evalExpr(node.iterable);
        if (!Array.isArray(list)) return undefined;
        let iter = 0;
        for (const item of list) {
          if (++iter > MAX_LOOP_ITER) throw new Error(`循环次数超过上限（${MAX_LOOP_ITER} 次）`);
          scopes.push(Object.create(null));
          scopes[scopes.length - 1][node.name] = item;
          try {
            const res = exec(node.body);
            if (res && res[RETURN_SIGNAL]) return res;
          } finally {
            scopes.pop();
          }
        }
        return undefined;
      }
      case "Return":
        return { [RETURN_SIGNAL]: true, value: node.arg ? evalExpr(node.arg) : undefined };
      case "ExprStmt":
        evalExpr(node.expr);
        return undefined;
      default:
        return evalExpr(node);
    }
  }

  function evalExpr(node) {
    tick();
    switch (node.type) {
      case "Lit":
        return node.value;
      case "Ident":
        return getVar(node.name);
      case "Array":
        return node.elements.map(evalExpr);
      case "Object": {
        const obj = {};
        for (const p of node.props) {
          if (!BLOCKED_PROPS.has(p.key)) obj[p.key] = evalExpr(p.val);
        }
        return obj;
      }
      case "Unary": {
        const v = evalExpr(node.arg);
        if (node.op === "!") return !v;
        if (node.op === "-") return -Number(v);
        return Number(v);
      }
      case "Logical": {
        const l = evalExpr(node.left);
        return node.op === "&&" ? (l ? evalExpr(node.right) : l) : l ? l : evalExpr(node.right);
      }
      case "Ternary":
        return evalExpr(node.cond) ? evalExpr(node.a) : evalExpr(node.b);
      case "Binary": {
        const l = evalExpr(node.left);
        const r = evalExpr(node.right);
        switch (node.op) {
          case "+":
            return typeof l === "string" || typeof r === "string"
              ? String(l ?? "") + String(r ?? "")
              : Number(l) + Number(r);
          case "-":
            return Number(l) - Number(r);
          case "*":
            return Number(l) * Number(r);
          case "/":
            return Number(r) === 0 ? 0 : Number(l) / Number(r);
          case "%":
            return Number(r) === 0 ? 0 : Number(l) % Number(r);
          case "==":
            return l == r;
          case "!=":
            return l != r;
          case ">":
            return Number(l) > Number(r);
          case ">=":
            return Number(l) >= Number(r);
          case "<":
            return Number(l) < Number(r);
          case "<=":
            return Number(l) <= Number(r);
          default:
            return undefined;
        }
      }
      case "Member": {
        const obj = evalExpr(node.object);
        const key = node.computed ? evalExpr(node.prop) : node.prop;
        if (obj == null || BLOCKED_PROPS.has(String(key))) return undefined;
        if (Array.isArray(obj) && key === "length") return obj.length;
        if (typeof obj === "string" && key === "length") return obj.length;
        return Object.prototype.hasOwnProperty.call(obj, key) ? obj[key] : undefined;
      }
      case "Assign": {
        const rhs = evalExpr(node.right);
        const applyOp = (cur) => {
          if (node.op === "=") return rhs;
          if (node.op === "+=") return Number(cur) + Number(rhs);
          if (node.op === "-=") return Number(cur) - Number(rhs);
          if (node.op === "*=") return Number(cur) * Number(rhs);
          if (node.op === "/=") return Number(rhs) === 0 ? 0 : Number(cur) / Number(rhs);
          return rhs;
        };
        if (node.left.type === "Ident") {
          return setVar(node.left.name, applyOp(getVar(node.left.name)));
        }
        const obj = evalExpr(node.left.object);
        const key = node.left.computed ? evalExpr(node.left.prop) : node.left.prop;
        if (obj && typeof obj === "object" && !BLOCKED_PROPS.has(String(key))) {
          obj[key] = applyOp(obj[key]);
          return obj[key];
        }
        return undefined;
      }
      case "Call": {
        if (node.callee.type !== "Ident") {
          throw new Error("仅支持调用内置函数（如 select / show / hide / setPrice / addPrice）");
        }
        const fn = getVar(node.callee.name);
        if (typeof fn !== "function") {
          throw new Error(`未定义的函数: ${node.callee.name}()`);
        }
        const args = node.args.map(evalExpr);
        return fn(...args);
      }
      default:
        return undefined;
    }
  }

  exec(ast);
}

function normalizeOptionsList(opts) {
  if (!Array.isArray(opts)) return [];
  return opts
    .slice(0, 30)
    .map((o, idx) => {
      if (typeof o === "string" || typeof o === "number") {
        const s = String(o);
        return { value: s, label: s };
      }
      if (o && typeof o === "object") {
        return {
          value: String(o.value ?? o.label ?? `opt_${idx + 1}`),
          label: String(o.label ?? o.value ?? `选项 ${idx + 1}`),
        };
      }
      return null;
    })
    .filter(Boolean);
}

/**
 * 执行动态单子的 once + changed 双段脚本
 */
export function runPackageScript(pkg, rawSelections = {}) {
  const input = rawSelections && typeof rawSelections === "object" ? rawSelections : {};
  const rawPriceStr = String(pkg.price ?? "面议").trim();
  const isNumericBase = /^\d+(\.\d+)?$/.test(rawPriceStr);

  let price = isNumericBase ? parseFloat(rawPriceStr) : 0;
  let hasNumericPrice = isNumericBase;
  let guarantee = parseFloat(pkg.base_guarantee_w) || 0;
  const bombAdd = parseFloat(pkg.bomb_add_w) || 0;

  const fields = [];
  const fieldMap = new Map();
  const values = {};
  const breakdown = [];
  const errors = [];
  const hints = [];
  const hitterRules = [];
  let hitterLimit = 2;
  let showHittersFlag = true;
  let scriptError = "";

  let priceWasSetExplicitly = false;

  const upsertField = (def) => {
    const key = String(def.key || "").trim().slice(0, 32);
    if (!key) return;
    if (fieldMap.has(key)) {
      Object.assign(fieldMap.get(key), def);
    } else {
      fieldMap.set(key, def);
      fields.push(def);
    }
  };

  const getField = (key) => fieldMap.get(String(key || ""));

  const registerSelect = (key, label, options, defaultVal, extra = {}) => {
    const opts = normalizeOptionsList(options);
    const defVal = defaultVal !== undefined && defaultVal !== null ? String(defaultVal) : opts[0]?.value || "";
    upsertField({
      key: String(key),
      label: String(label || key),
      type: "select",
      options: opts,
      required: extra?.required !== false,
      visible: extra?.visible !== false,
      default_value: defVal,
    });
  };

  const registerCheckbox = (key, label, options, defaultVals = [], extra = {}) => {
    const opts = normalizeOptionsList(options);
    upsertField({
      key: String(key),
      label: String(label || key),
      type: "checkbox",
      options: opts,
      required: !!extra?.required,
      visible: extra?.visible !== false,
      default_value: Array.isArray(defaultVals) ? defaultVals.map(String) : [],
    });
  };

  const registerText = (key, label, extra = {}) => {
    upsertField({
      key: String(key),
      label: String(label || key),
      type: "text",
      placeholder: String(extra?.placeholder || ""),
      required: !!extra?.required,
      visible: extra?.visible !== false,
      default_value: String(extra?.default ?? ""),
    });
  };

  const registerNumber = (key, label, extra = {}) => {
    upsertField({
      key: String(key),
      label: String(label || key),
      type: "number",
      min: extra?.min !== undefined ? Number(extra.min) : 0,
      max: extra?.max !== undefined ? Number(extra.max) : 999,
      unit: String(extra?.unit || ""),
      required: !!extra?.required,
      visible: extra?.visible !== false,
      default_value: extra?.default !== undefined ? Number(extra.default) : Number(extra?.min ?? 0),
    });
  };

  const registerNotice = (key, text, extra = {}) => {
    upsertField({
      key: String(key),
      label: String(text || ""),
      type: "notice",
      tone: extra?.tone === "warn" ? "warn" : "info",
      required: false,
      visible: extra?.visible !== false,
      default_value: "",
    });
  };

  const sharedMath = {
    min: (...a) => Math.min(...a.map(Number)),
    max: (...a) => Math.max(...a.map(Number)),
    round: (x, d = 0) => {
      const p = 10 ** (Number(d) || 0);
      return Math.round(Number(x) * p) / p;
    },
    floor: (x) => Math.floor(Number(x)),
    ceil: (x) => Math.ceil(Number(x)),
    abs: (x) => Math.abs(Number(x)),
    clamp: (x, lo, hi) => Math.min(Number(hi), Math.max(Number(lo), Number(x))),
    len: (x) => (Array.isArray(x) || typeof x === "string" ? x.length : 0),
  };

  const commonApi = {
    ...sharedMath,
    select: registerSelect,
    checkbox: registerCheckbox,
    text: registerText,
    number: registerNumber,
    notice: registerNotice,
    show: (k) => {
      const f = getField(k);
      if (f) f.visible = true;
    },
    hide: (k) => {
      const f = getField(k);
      if (f) f.visible = false;
    },
    setVisible: (k, v) => {
      const f = getField(k);
      if (f) f.visible = Boolean(v);
    },
    setRequired: (k, v) => {
      const f = getField(k);
      if (f) f.required = Boolean(v);
    },
    setLabel: (k, text) => {
      const f = getField(k);
      if (f) f.label = String(text ?? "");
    },
    setOptions: (k, opts) => {
      const f = getField(k);
      if (f) {
        f.options = normalizeOptionsList(opts);
        if (f.type === "select" && f.options.length && !f.options.some((o) => o.value === values[f.key])) {
          values[f.key] = f.options[0].value;
        }
      }
    },
    setValue: (k, v) => {
      values[String(k)] = v;
    },
    val: (k) => values[String(k)],
    num: (kOrVal) => {
      const raw = typeof kOrVal === "string" && Object.prototype.hasOwnProperty.call(values, kOrVal)
        ? values[kOrVal]
        : kOrVal;
      const n = parseFloat(raw);
      return isNaN(n) ? 0 : n;
    },
    has: (k, item) => {
      const v = values[String(k)];
      if (Array.isArray(v)) return v.map(String).includes(String(item));
      return String(v ?? "").includes(String(item));
    },
    setPrice: (amount, label) => {
      const n = Number(amount);
      if (!isNaN(n)) {
        price = n;
        hasNumericPrice = true;
        priceWasSetExplicitly = true;
        if (breakdown.length && breakdown[0]._base) {
          breakdown[0] = { _base: true, label: String(label || "基础单价"), price_delta: n, guarantee_delta_w: 0 };
        } else {
          breakdown.unshift({ _base: true, label: String(label || "基础单价"), price_delta: n, guarantee_delta_w: 0 });
        }
      }
    },
    addPrice: (delta, label) => {
      const n = Number(delta);
      if (!isNaN(n) && n !== 0) {
        if (!priceWasSetExplicitly && hasNumericPrice && (!breakdown.length || !breakdown[0]._base)) {
          breakdown.unshift({ _base: true, label: "基础单价", price_delta: price, guarantee_delta_w: 0 });
          priceWasSetExplicitly = true;
        }
        price += n;
        hasNumericPrice = true;
        breakdown.push({ label: String(label || "加价项"), price_delta: n, guarantee_delta_w: 0 });
      }
    },
    setGuarantee: (w, label) => {
      const n = Number(w);
      if (!isNaN(n)) {
        guarantee = n;
        if (label) breakdown.push({ label: String(label), price_delta: 0, guarantee_delta_w: n });
      }
    },
    addGuarantee: (deltaW, label) => {
      const n = Number(deltaW);
      if (!isNaN(n) && n !== 0) {
        guarantee += n;
        breakdown.push({ label: String(label || "保底调整"), price_delta: 0, guarantee_delta_w: n });
      }
    },
    error: (msg) => {
      if (msg) errors.push(String(msg).slice(0, 160));
    },
    hint: (msg) => {
      if (msg) hints.push(String(msg).slice(0, 200));
    },
    filterHitters: (spec) => {
      const expanded = expandShorthandFilter(spec);
      for (const r of expanded) hitterRules.push(r);
    },
    addHitterRule: (field, op, value) => {
      if (field) hitterRules.push({ field: String(field), op: String(op || "eq"), value });
    },
    clearHitterFilters: () => {
      hitterRules.length = 0;
    },
    setHitterLimit: (n) => {
      const num = parseInt(n, 10);
      if (!isNaN(num)) hitterLimit = Math.max(0, Math.min(2, num));
    },
    showHitters: (v) => {
      showHittersFlag = Boolean(v);
    },
    base_price: price,
    base_guarantee_w: guarantee,
    bomb_add_w: bombAdd,
    f: values,
  };

  const stepCounter = { count: 0 };

  // Phase 1: once（首次渲染、字段注册）
  const onceSrc = String(pkg.script_once || "").trim();
  if (onceSrc) {
    try {
      const ast = parseProgram(onceSrc);
      runAst(ast, commonApi, stepCounter);
    } catch (e) {
      scriptError = `[once] ${e.message}`;
    }
  }

  // Hydrate selections with defaults & user input
  for (const field of fields) {
    const raw = input[field.key];
    if (field.type === "select") {
      const opts = field.options || [];
      const candidate = raw !== undefined && raw !== "" ? String(raw) : String(field.default_value ?? "");
      values[field.key] = opts.some((o) => o.value === candidate) ? candidate : opts[0]?.value || "";
    } else if (field.type === "checkbox") {
      const opts = field.options || [];
      const arr = Array.isArray(raw) ? raw.map(String) : Array.isArray(field.default_value) ? field.default_value : [];
      values[field.key] = arr.filter((v) => opts.some((o) => o.value === v));
    } else if (field.type === "number") {
      const n = raw !== undefined && raw !== "" ? parseFloat(raw) : Number(field.default_value ?? field.min ?? 0);
      let v = isNaN(n) ? 0 : n;
      if (field.min !== undefined && v < field.min) v = field.min;
      if (field.max !== undefined && v > field.max) v = field.max;
      values[field.key] = v;
    } else if (field.type === "text") {
      values[field.key] = String(raw !== undefined ? raw : field.default_value ?? "").trim().slice(0, 120);
    }
  }

  // Phase 2: changed（动态响应：显隐控制、选项变更、算价与校验）
  const changedSrc = String(pkg.script_changed || "").trim();
  if (!scriptError && changedSrc) {
    try {
      const ast = parseProgram(changedSrc);
      runAst(ast, commonApi, stepCounter);
    } catch (e) {
      scriptError = `[changed] ${e.message}`;
    }
  }

  // Ensure base price line exists if numeric and no setPrice was called
  if (hasNumericPrice && !breakdown.length) {
    breakdown.push({ label: "基础单价", price_delta: price, guarantee_delta_w: 0 });
  }

  // Validate required visible fields & build summary
  const summaryParts = [];
  const normalizedSelections = {};
  for (const field of fields) {
    if (!field.visible || field.type === "notice") continue;
    const v = values[field.key];
    normalizedSelections[field.key] = v;

    if (field.type === "select") {
      const opt = (field.options || []).find((o) => o.value === v);
      if (field.required && !opt) errors.push(`请选择「${field.label}」`);
      else if (opt) summaryParts.push(`${field.label}：${opt.label}`);
    } else if (field.type === "checkbox") {
      const arr = Array.isArray(v) ? v : [];
      if (field.required && !arr.length) errors.push(`请至少勾选一项「${field.label}」`);
      const labels = (field.options || []).filter((o) => arr.includes(o.value)).map((o) => o.label);
      if (labels.length) summaryParts.push(`${field.label}：${labels.join("、")}`);
    } else if (field.type === "number") {
      if (v !== 0 || field.required) summaryParts.push(`${field.label}：${v}${field.unit || ""}`);
    } else if (field.type === "text") {
      const str = String(v ?? "").trim();
      if (field.required && !str) errors.push(`请填写「${field.label}」`);
      if (str) summaryParts.push(`${field.label}：${str}`);
    }
  }

  const finalPrice = Math.max(0, Math.round(price * 100) / 100);
  const finalGuarantee = Math.max(0, Math.round(guarantee * 100) / 100);

  return {
    ok: errors.length === 0 && !scriptError,
    errors,
    script_error: scriptError,
    formula_error: scriptError,
    is_numeric_price: hasNumericPrice,
    base_price: isNumericBase ? parseFloat(rawPriceStr) : finalPrice,
    final_price: finalPrice,
    price_display: hasNumericPrice ? String(finalPrice) : rawPriceStr,
    base_guarantee_w: parseFloat(pkg.base_guarantee_w) || 0,
    final_guarantee_w: finalGuarantee,
    bomb_add_w: bombAdd,
    fields,
    hints,
    hitter_rules: hitterRules,
    hitter_limit: hitterLimit,
    show_hitters: showHittersFlag,
    breakdown: breakdown.map(({ label, price_delta, guarantee_delta_w }) => ({
      label,
      price_delta,
      guarantee_delta_w,
    })),
    normalized_selections: normalizedSelections,
    summary_text: summaryParts.join(" · "),
  };
}
