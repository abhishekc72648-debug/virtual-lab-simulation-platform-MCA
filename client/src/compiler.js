// A tiny compiler for a small language, split into the classic phases.
//
//   source text -> TOKENS (lexical analysis) -> AST (syntax analysis)
//               -> three-address code -> optimised code (constant folding) -> execution
//
// Grammar (lowest to highest precedence):
//   program   -> statement*
//   statement -> IDENT '=' expr ';'  |  expr ';'
//   expr      -> term   (('+' | '-') term)*
//   term      -> factor (('*' | '/') factor)*
//   factor    -> '-' factor | power
//   power     -> primary ('^' factor)?          (right-associative)
//   primary   -> NUMBER | IDENT | '(' expr ')'
//
// Comments start with // and run to the end of the line.

export const GRAMMAR = [
  "program   → statement*",
  "statement → IDENT '=' expr ';'   |   expr ';'",
  "expr      → term (('+' | '-') term)*",
  "term      → factor (('*' | '/') factor)*",
  "factor    → '-' factor | power",
  "power     → primary ('^' factor)?",
  "primary   → NUMBER | IDENT | '(' expr ')'",
].join("\n");

export const TOKEN_LABELS = {
  NUMBER: "Number literal",
  IDENT: "Identifier",
  OP: "Operator",
  LPAREN: "Left parenthesis",
  RPAREN: "Right parenthesis",
  ASSIGN: "Assignment",
  SEMI: "Terminator",
};

// ------------------------------------------------------------------ 1. lexical analysis

export function tokenize(src) {
  const tokens = [];
  const errors = [];
  let i = 0;
  let line = 1;
  let col = 1;

  const advance = (n = 1) => {
    for (let k = 0; k < n; k++) {
      if (src[i] === "\n") {
        line++;
        col = 1;
      } else {
        col++;
      }
      i++;
    }
  };
  const isDigit = (c) => c !== undefined && c >= "0" && c <= "9";
  const isAlpha = (c) => c !== undefined && /[A-Za-z_]/.test(c);

  while (i < src.length) {
    const c = src[i];

    if (c === " " || c === "\t" || c === "\r" || c === "\n") {
      advance();
      continue;
    }
    if (c === "/" && src[i + 1] === "/") {
      while (i < src.length && src[i] !== "\n") advance();
      continue;
    }

    const at = { line, col };

    if (isDigit(c)) {
      let j = i;
      while (isDigit(src[j])) j++;
      if (src[j] === "." && isDigit(src[j + 1])) {
        j++;
        while (isDigit(src[j])) j++;
      }
      tokens.push({ type: "NUMBER", value: src.slice(i, j), ...at });
      advance(j - i);
      continue;
    }
    if (isAlpha(c)) {
      let j = i;
      while (isAlpha(src[j]) || isDigit(src[j])) j++;
      tokens.push({ type: "IDENT", value: src.slice(i, j), ...at });
      advance(j - i);
      continue;
    }
    if ("+-*/^".includes(c)) {
      tokens.push({ type: "OP", value: c, ...at });
    } else if (c === "(") {
      tokens.push({ type: "LPAREN", value: c, ...at });
    } else if (c === ")") {
      tokens.push({ type: "RPAREN", value: c, ...at });
    } else if (c === "=") {
      tokens.push({ type: "ASSIGN", value: c, ...at });
    } else if (c === ";") {
      tokens.push({ type: "SEMI", value: c, ...at });
    } else {
      errors.push({ phase: "Lexical", message: `Illegal character '${c}'`, ...at });
    }
    advance();
  }
  return { tokens, errors };
}

// ------------------------------------------------------------------ 2. syntax analysis

export function parse(tokens) {
  let p = 0;
  const stmts = [];
  const errors = [];

  const peek = () => tokens[p];
  const show = (t) => (t ? `'${t.value}'` : "the end of the input");
  const posOf = (t) => {
    if (t) return { line: t.line, col: t.col };
    const last = tokens[tokens.length - 1];
    return last ? { line: last.line, col: last.col + last.value.length } : { line: 1, col: 1 };
  };
  const fail = (message, tok) => {
    throw { syntax: true, message, ...posOf(tok) };
  };

  function expr() {
    let left = term();
    while (peek() && peek().type === "OP" && (peek().value === "+" || peek().value === "-")) {
      const op = tokens[p++].value;
      left = { type: "bin", op, left, right: term() };
    }
    return left;
  }
  function term() {
    let left = factor();
    while (peek() && peek().type === "OP" && (peek().value === "*" || peek().value === "/")) {
      const op = tokens[p++].value;
      left = { type: "bin", op, left, right: factor() };
    }
    return left;
  }
  function factor() {
    const t = peek();
    if (t && t.type === "OP" && t.value === "-") {
      p++;
      return { type: "neg", arg: factor() };
    }
    return power();
  }
  function power() {
    const base = primary();
    const t = peek();
    if (t && t.type === "OP" && t.value === "^") {
      p++;
      return { type: "bin", op: "^", left: base, right: factor() };
    }
    return base;
  }
  function primary() {
    const t = peek();
    if (!t) fail("Unexpected end of input: an operand was expected", t);
    if (t.type === "NUMBER") {
      p++;
      return { type: "num", value: Number(t.value), raw: t.value };
    }
    if (t.type === "IDENT") {
      p++;
      return { type: "var", name: t.value };
    }
    if (t.type === "LPAREN") {
      p++;
      const inner = expr();
      const close = peek();
      if (!close || close.type !== "RPAREN") fail(`Expected ')' but found ${show(close)}`, close);
      p++;
      return inner;
    }
    return fail(`Expected a number, a variable or '(' but found ${show(t)}`, t);
  }
  function statement() {
    const t = peek();
    let node;
    if (t.type === "IDENT" && tokens[p + 1] && tokens[p + 1].type === "ASSIGN") {
      p += 2;
      node = { type: "assign", name: t.value, expr: expr(), line: t.line };
    } else {
      node = { type: "expr", expr: expr(), line: t.line };
    }
    const end = peek();
    if (end && end.type === "SEMI") p++;
    else if (end) fail(`Expected ';' after the statement but found ${show(end)}`, end);
    else fail("Missing ';' at the end of the statement", end);
    return node;
  }

  while (p < tokens.length) {
    if (peek().type === "SEMI") {
      p++;
      continue;
    }
    try {
      stmts.push(statement());
    } catch (e) {
      if (!e.syntax) throw e;
      errors.push({ phase: "Syntax", message: e.message, line: e.line, col: e.col });
      // panic-mode recovery: skip to the end of this statement
      while (p < tokens.length && tokens[p].type !== "SEMI") p++;
      p++;
    }
  }
  return { stmts, errors };
}

// ------------------------------------------------------------------ AST helpers

export function childrenOf(n) {
  if (n.type === "bin") return [n.left, n.right];
  if (n.type === "neg") return [n.arg];
  if (n.type === "assign") return [{ type: "var", name: n.name }, n.expr];
  return [];
}

// shorten very long decimals for display only (the stored value stays exact)
export function shortNum(raw) {
  if (/e/i.test(raw)) return raw;
  const dot = raw.indexOf(".");
  return dot !== -1 && raw.length - dot - 1 > 6 ? fmt(Number(raw)) : raw;
}

export function labelOf(n) {
  if (n.type === "num") return shortNum(n.raw ?? fmt(n.value));
  if (n.type === "var") return n.name;
  if (n.type === "bin") return n.op;
  if (n.type === "neg") return "neg";
  if (n.type === "assign") return "=";
  return "?";
}

export function kindOf(n) {
  if (n.type === "num") return "num";
  if (n.type === "var") return "var";
  if (n.type === "assign") return "assign";
  return "op";
}

export function countNodes(n) {
  return 1 + childrenOf(n).reduce((s, c) => s + countNodes(c), 0);
}

export function stmtRoot(s) {
  return s.type === "assign" ? s : s.expr;
}

// Tidy tree layout: leaves get consecutive x slots, parents sit above the middle of their children.
export function layoutTree(root) {
  const nodes = [];
  const edges = [];
  let leaf = 0;
  let id = 0;
  let depth = 0;
  function walk(n, d) {
    const me = id++;
    depth = Math.max(depth, d);
    const kids = childrenOf(n);
    const kidIds = [];
    let x;
    if (kids.length === 0) {
      x = leaf++;
    } else {
      const xs = kids.map((k) => {
        const r = walk(k, d + 1);
        kidIds.push(r.id);
        return r.x;
      });
      x = (xs[0] + xs[xs.length - 1]) / 2;
    }
    nodes.push({ id: me, x, y: d, label: labelOf(n), kind: kindOf(n) });
    kidIds.forEach((k) => edges.push({ from: me, to: k }));
    return { id: me, x };
  }
  walk(root, 0);
  return { nodes, edges, leaves: leaf, depth };
}

// ------------------------------------------------------------------ number formatting

export function fmt(v) {
  if (Number.isInteger(v)) return String(v);
  return String(Number(v.toFixed(6)));
}

const isNumLit = (s) => /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(s);

function applyOp(op, a, b) {
  let r;
  if (op === "+") r = a + b;
  else if (op === "-") r = a - b;
  else if (op === "*") r = a * b;
  else if (op === "/") {
    if (b === 0) throw new Error("Division by zero");
    r = a / b;
  } else if (op === "^") r = Math.pow(a, b);
  else throw new Error(`Unknown operator ${op}`);
  if (!Number.isFinite(r)) throw new Error("The result is not a finite number");
  return r;
}

// ------------------------------------------------------------------ reference interpreter (used to cross-check)

export function evaluate(stmts) {
  const env = {};
  const outputs = [];
  const errors = [];
  const ev = (n) => {
    if (n.type === "num") return n.value;
    if (n.type === "var") {
      if (!(n.name in env)) throw new Error(`Undefined variable '${n.name}'`);
      return env[n.name];
    }
    if (n.type === "neg") return -ev(n.arg);
    return applyOp(n.op, ev(n.left), ev(n.right));
  };
  for (const s of stmts) {
    try {
      const v = ev(s.expr);
      if (s.type === "assign") env[s.name] = v;
      else outputs.push(v);
    } catch (e) {
      errors.push({ phase: "Runtime", message: e.message, line: s.line });
      break;
    }
  }
  return { env, outputs, errors };
}

// ------------------------------------------------------------------ 3. optimisation: constant folding

export function fold(n) {
  if (n.type === "bin") {
    const left = fold(n.left);
    const right = fold(n.right);
    if (left.type === "num" && right.type === "num") {
      try {
        const value = applyOp(n.op, left.value, right.value);
        return { type: "num", value, raw: String(value) };
      } catch {
        /* cannot fold (for example division by zero): keep it for the run-time error */
      }
    }
    return { ...n, left, right };
  }
  if (n.type === "neg") {
    const arg = fold(n.arg);
    if (arg.type === "num") return { type: "num", value: -arg.value, raw: String(-arg.value) };
    return { ...n, arg };
  }
  return n;
}

export function foldStmt(s) {
  return { ...s, expr: fold(s.expr) };
}

// ------------------------------------------------------------------ 4. intermediate code (three-address code)

export function tempPrefix(tokens) {
  const clash = tokens.some((t) => t.type === "IDENT" && /^t\d+$/.test(t.value));
  return clash ? "tmp" : "t";
}

export function genTAC(stmts, prefix = "t") {
  const code = [];
  let count = 0;
  const newTemp = () => `${prefix}${++count}`;
  function gen(n) {
    if (n.type === "num") return n.raw ?? fmt(n.value);
    if (n.type === "var") return n.name;
    if (n.type === "neg") {
      const a = gen(n.arg);
      const res = newTemp();
      code.push({ op: "neg", a1: a, res });
      return res;
    }
    const a = gen(n.left);
    const b = gen(n.right);
    const res = newTemp();
    code.push({ op: n.op, a1: a, a2: b, res });
    return res;
  }
  for (const s of stmts) {
    const v = gen(s.expr);
    if (s.type === "assign") code.push({ op: "=", a1: v, res: s.name });
    else code.push({ op: "print", a1: v });
  }
  return code;
}

export function formatInstr(ins, short = false) {
  const o = (x) => (short && isNumLit(x) ? shortNum(x) : x);
  if (ins.op === "print") return `print ${o(ins.a1)}`;
  if (ins.op === "=") return `${ins.res} = ${o(ins.a1)}`;
  if (ins.op === "neg") return `${ins.res} = -${o(ins.a1)}`;
  return `${ins.res} = ${o(ins.a1)} ${ins.op} ${o(ins.a2)}`;
}

export function countTemps(code) {
  return new Set(code.filter((c) => c.op !== "=" && c.op !== "print").map((c) => c.res)).size;
}

// ------------------------------------------------------------------ 5. execution of the intermediate code

export function runTAC(code) {
  const mem = {};
  const variables = {};
  const outputs = [];
  const trace = [];
  const errors = [];
  const read = (s) => {
    if (isNumLit(s)) return Number(s);
    if (!(s in mem)) throw new Error(`Undefined variable '${s}'`);
    return mem[s];
  };
  for (let i = 0; i < code.length; i++) {
    const ins = code[i];
    try {
      let value;
      if (ins.op === "print") {
        value = read(ins.a1);
        outputs.push(value);
      } else if (ins.op === "=") {
        value = read(ins.a1);
        mem[ins.res] = value;
        variables[ins.res] = value;
      } else if (ins.op === "neg") {
        value = -read(ins.a1);
        mem[ins.res] = value;
      } else {
        value = applyOp(ins.op, read(ins.a1), read(ins.a2));
        mem[ins.res] = value;
      }
      trace.push({ index: i + 1, text: formatInstr(ins), value });
    } catch (e) {
      trace.push({ index: i + 1, text: formatInstr(ins), value: null, error: e.message });
      errors.push({ phase: "Runtime", message: `${e.message} (instruction ${i + 1})` });
      break;
    }
  }
  return { variables, outputs, trace, errors };
}

// ------------------------------------------------------------------ postfix (reverse Polish) form

export function toPostfix(n) {
  if (n.type === "num") return [shortNum(n.raw ?? fmt(n.value))];
  if (n.type === "var") return [n.name];
  if (n.type === "neg") return [...toPostfix(n.arg), "neg"];
  if (n.type === "bin") return [...toPostfix(n.left), ...toPostfix(n.right), n.op];
  if (n.type === "assign") return [n.name, ...toPostfix(n.expr), "="];
  return [];
}

// ------------------------------------------------------------------ the whole pipeline

export function analyze(src) {
  const { tokens, errors: lexErrors } = tokenize(src);
  // Like a real compiler, stop after lexical errors: parsing a damaged token stream only produces misleading errors.
  if (lexErrors.length > 0) {
    return { tokens, stmts: [], errors: lexErrors, ok: false, stoppedAt: "Lexical" };
  }
  const { stmts, errors } = parse(tokens);
  const out = { tokens, stmts, errors, ok: errors.length === 0 && stmts.length > 0 };
  if (errors.length > 0) out.stoppedAt = "Syntax";
  if (!out.ok) return out;

  const prefix = tempPrefix(tokens);
  out.rawCode = genTAC(stmts, prefix);
  out.folded = stmts.map(foldStmt);
  out.optCode = genTAC(out.folded, prefix);
  out.run = runTAC(out.optCode);
  out.postfix = stmts.map((s) => toPostfix(s).join(" "));
  out.nodesBefore = stmts.reduce((s, st) => s + countNodes(stmtRoot(st)), 0);
  out.nodesAfter = out.folded.reduce((s, st) => s + countNodes(stmtRoot(st)), 0);
  return out;
}

// ------------------------------------------------------------------ practice questions

const rand = (a, b) => Math.floor(Math.random() * (b - a + 1)) + a;
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// random expression text; `leaves` decides what operands look like
function randomExpr(depth, leaves, ops) {
  if (depth === 0 || Math.random() < 0.25) return String(pick(leaves));
  const a = randomExpr(depth - 1, leaves, ops);
  const b = randomExpr(depth - 1, leaves, ops);
  const text = `${a} ${pick(ops)} ${b}`;
  return Math.random() < 0.35 ? `(${text})` : text;
}

const VARS = ["a", "b", "c", "d", "e"];
const NUMS = [2, 3, 4, 5, 6, 7, 9, 10, 12];

export function makeCompilerQuestion() {
  const type = pick(["tokens", "postfix", "temps", "value"]);

  if (type === "tokens") {
    const e = randomExpr(2, [...VARS.slice(0, 3), ...NUMS], ["+", "-", "*", "/"]);
    const src = `${pick(["x", "y", "total"])} = ${e};`;
    const n = tokenize(src).tokens.length;
    return {
      type,
      text: `How many tokens does the lexical analyzer produce for:  ${src}`,
      answer: String(n),
      hint: "Count identifiers, numbers, operators, parentheses, '=' and ';' separately. Spaces are not tokens.",
      explanation: `The tokens are: ${tokenize(src).tokens.map((t) => t.value).join("  ")}  — a total of ${n}.`,
    };
  }

  if (type === "postfix") {
    let e = randomExpr(2, VARS, ["+", "-", "*", "/"]);
    while (!/[+\-*/]/.test(e)) e = randomExpr(2, VARS, ["+", "-", "*", "/"]);
    const { stmts } = parse(tokenize(`${e};`).tokens);
    const post = toPostfix(stmts[0].expr).join(" ");
    return {
      type,
      text: `Write the postfix (reverse Polish) form of:  ${e}`,
      answer: post,
      hint: "Operands keep their order. An operator comes right after the two operands it works on. * and / bind tighter than + and -.",
      explanation: `Postfix is ${post}. It is the post-order walk of the syntax tree.`,
    };
  }

  if (type === "temps") {
    let e = randomExpr(3, VARS, ["+", "-", "*", "/"]);
    while (!/[+\-*/]/.test(e)) e = randomExpr(3, VARS, ["+", "-", "*", "/"]);
    const src = `x = ${e};`;
    const code = genTAC(parse(tokenize(src).tokens).stmts);
    return {
      type,
      text: `How many temporary variables (t1, t2, ...) does the three-address code for  ${src}  need?`,
      answer: String(countTemps(code)),
      hint: "Every binary operator stores its result in one new temporary.",
      explanation: `The code is: ${code.map(formatInstr).join("; ")}. That uses ${countTemps(code)} temporaries.`,
    };
  }

  // value
  let e = randomExpr(2, NUMS, ["+", "-", "*"]);
  while (!/[+\-*]/.test(e)) e = randomExpr(2, NUMS, ["+", "-", "*"]);
  const { stmts } = parse(tokenize(`${e};`).tokens);
  const v = evaluate(stmts).outputs[0];
  return {
    type,
    text: `What value does the program print for:  ${e};`,
    answer: String(v),
    hint: "Evaluate brackets first, then * before + and -, and work left to right at equal precedence.",
    explanation: `Following the precedence rules, ${e} evaluates to ${v}.`,
  };
}

export function checkCompilerAnswer(q, response) {
  const clean = (s) => String(s).toLowerCase().replace(/[\s,]+/g, "");
  return clean(response) === clean(q.answer);
}

// ------------------------------------------------------------------ examples shown in the lab

export const EXAMPLES = [
  { name: "Operator precedence", code: "a = 3 + 4 * 2;\nb = (a - 5) / 2;\nb + a;" },
  { name: "Constant folding", code: "x = 2 * 3 + 4;\ny = x * (10 - 2 * 4);\ny;" },
  { name: "Unary minus and power", code: "p = -2 ^ 2;\nq = 2 ^ 3 ^ 2;\np + q;" },
  { name: "Several statements", code: "// area and perimeter of a rectangle\nw = 12;\nh = 5;\narea = w * h;\nperimeter = 2 * (w + h);\narea - perimeter;" },
  { name: "Lexical error", code: "x = 5 @ 3;" },
  { name: "Syntax error", code: "y = (4 + 3 * 2;\nz = 7;" },
  { name: "Run-time error", code: "n = 10;\nn / (5 - 5);" },
];
