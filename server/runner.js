// Runs student programs in C, C++, Python and Java.
//
// Every run: write the source into a fresh temp folder -> (compile) -> run with a time limit,
// an output limit and (on Linux/macOS) memory/CPU/file-size limits -> delete the folder.
//
// IMPORTANT: this runs real programs with the same permissions as the server process.
// It is meant for a trusted, local lab or demo. Before hosting it for the public, run each
// program inside a container (Docker, gVisor, Firecracker...) with no network access.

import { spawn } from "child_process";
import fs from "fs/promises";
import os from "os";
import path from "path";

const IS_WIN = process.platform === "win32";

export const LIMITS = {
  compileMs: 20000,
  runMs: 5000,
  outputBytes: 64 * 1024,
  codeChars: 20000,
  stdinChars: 10000,
  maxConcurrent: 3,
  memoryKb: 1048576, // 1 GB address space (Linux/macOS, not applied to Java)
};

export const LANGUAGES = {
  python: { label: "Python 3" },
  c: { label: "C" },
  cpp: { label: "C++" },
  java: { label: "Java" },
};

const HINTS = {
  python: "Install Python 3 from python.org (tick 'Add Python to PATH'), then restart the server.",
  c: "Install a C compiler (gcc): on Windows use MinGW-w64 via MSYS2 and add its bin folder to PATH; on Ubuntu run 'sudo apt install build-essential'. Then restart the server.",
  cpp: "Install g++ (comes with gcc / build-essential, or MinGW-w64 on Windows) and make sure it is on PATH. Then restart the server.",
  java: "Install a JDK (for example Eclipse Temurin 21), make sure 'javac' and 'java' are on PATH, then restart the server.",
};

const httpError = (status, message) => Object.assign(new Error(message), { status });

// ------------------------------------------------------------------ process helpers

const KEEP_ENV = new Set([
  "PATH", "SYSTEMROOT", "WINDIR", "TEMP", "TMP", "TMPDIR", "HOME", "USERPROFILE", "JAVA_HOME",
  "LANG", "LC_ALL", "COMSPEC", "PATHEXT", "LOCALAPPDATA", "APPDATA", "PROGRAMDATA", "PROGRAMFILES", "PROGRAMFILES(X86)",
]);

// student programs get a minimal environment, not the server's full one
function cleanEnv() {
  const env = { PYTHONIOENCODING: "utf-8", PYTHONUTF8: "1" };
  for (const [k, v] of Object.entries(process.env)) if (KEEP_ENV.has(k.toUpperCase())) env[k] = v;
  return env;
}

function killTree(child) {
  if (!child.pid) return;
  if (IS_WIN) {
    try {
      spawn("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
    } catch { /* ignore */ }
  } else {
    try {
      process.kill(-child.pid, "SIGKILL"); // the whole process group
    } catch {
      try { child.kill("SIGKILL"); } catch { /* ignore */ }
    }
  }
}

// Runs one command (no shell, so nothing the student types can be interpreted as a command).
export function execute(cmd, args, { cwd, input = "", timeoutMs, maxBytes = LIMITS.outputBytes, limitResources = false }) {
  return new Promise((resolve) => {
    const started = Date.now();
    let command = cmd;
    let argv = args;
    if (limitResources && !IS_WIN) {
      command = "sh";
      argv = ["-c", `ulimit -v ${LIMITS.memoryKb} 2>/dev/null; ulimit -t 15 2>/dev/null; ulimit -f 20000 2>/dev/null; exec "$@"`, "sh", cmd, ...args];
    }
    let child;
    try {
      child = spawn(command, argv, { cwd, env: cleanEnv(), detached: !IS_WIN, windowsHide: true, stdio: ["pipe", "pipe", "pipe"] });
    } catch (e) {
      return resolve({ code: null, signal: null, spawnError: e.message, stdout: "", stderr: "", timedOut: false, outputLimit: false, ms: 0 });
    }

    const out = [];
    const err = [];
    let outBytes = 0;
    let errBytes = 0;
    let timedOut = false;
    let outputLimit = false;
    let settled = false;
    let timer;

    const finish = (extra) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        stdout: Buffer.concat(out).toString("utf8"),
        stderr: Buffer.concat(err).toString("utf8"),
        timedOut,
        outputLimit,
        ms: Date.now() - started,
        ...extra,
      });
    };

    timer = setTimeout(() => {
      timedOut = true;
      killTree(child);
      setTimeout(() => finish({ code: null, signal: "SIGKILL" }), 1500); // safety net if 'close' never arrives
    }, timeoutMs);

    const collect = (chunks, getBytes, addBytes) => (d) => {
      const used = getBytes();
      if (used < maxBytes) chunks.push(d.length > maxBytes - used ? d.subarray(0, maxBytes - used) : d);
      addBytes(d.length);
      if (getBytes() > maxBytes && !outputLimit) {
        outputLimit = true;
        killTree(child);
      }
    };
    child.stdout.on("data", collect(out, () => outBytes, (n) => { outBytes += n; }));
    child.stderr.on("data", collect(err, () => errBytes, (n) => { errBytes += n; }));
    child.on("error", (e) => finish({ code: null, signal: null, spawnError: e.message }));
    child.on("close", (code, signal) => finish({ code, signal }));
    child.stdin.on("error", () => {}); // the program may exit without reading its input
    child.stdin.end(input);
  });
}

// ------------------------------------------------------------------ finding the installed toolchains

const text = (r) => `${r.stdout}\n${r.stderr}`.trim();
const firstLine = (s) => s.split(/\r?\n/).find((l) => l.trim()) || "";

async function probe(candidate, flag) {
  const [cmd, ...pre] = candidate;
  return execute(cmd, [...pre, flag], { cwd: os.tmpdir(), timeoutMs: 8000 });
}

async function probeAll() {
  const tools = {};

  const pyCandidates = IS_WIN ? [["python"], ["py", "-3"], ["python3"]] : [["python3"], ["python"]];
  tools.python = { available: false };
  for (const cand of pyCandidates) {
    const r = await probe(cand, "--version");
    if (!r.spawnError && r.code === 0 && /Python 3\.\d+/.test(text(r))) {
      tools.python = { available: true, cmd: cand, version: firstLine(text(r)) };
      break;
    }
  }

  const findCompiler = async (candidates) => {
    for (const cand of candidates) {
      const r = await probe(cand, "--version");
      if (!r.spawnError && r.code === 0) return { available: true, cmd: cand, version: firstLine(text(r)) };
    }
    return { available: false };
  };
  tools.c = await findCompiler([["gcc"], ["cc"], ["clang"]]);
  tools.cpp = await findCompiler([["g++"], ["c++"], ["clang++"]]);

  tools.java = { available: false };
  const javac = await probe(["javac"], "-version");
  const java = await probe(["java"], "-version");
  if (!java.spawnError && java.code === 0) {
    if (!javac.spawnError && javac.code === 0) {
      tools.java = { available: true, mode: "javac", version: `${firstLine(text(javac))}, ${firstLine(text(java))}` };
    } else {
      // no javac on PATH: Java 11+ can still compile and run a single file with 'java File.java'
      const mods = await execute("java", ["--list-modules"], { cwd: os.tmpdir(), timeoutMs: 8000 });
      if (/jdk\.compiler/.test(mods.stdout)) {
        tools.java = { available: true, mode: "source", version: `${firstLine(text(java))} (single-file mode, javac not found)` };
      }
    }
  }
  return tools;
}

let cache = null;
let cacheAt = 0;

async function getTools(force = false) {
  if (!force && cache && Date.now() - cacheAt < 30000) return cache;
  cache = await probeAll();
  cacheAt = Date.now();
  return cache;
}

// what the browser is allowed to see (no command paths)
export async function detectLanguages(force = false) {
  const tools = await getTools(force);
  return Object.entries(LANGUAGES).map(([id, { label }]) => ({
    id,
    label,
    available: !!tools[id].available,
    version: tools[id].version || null,
    hint: tools[id].available ? null : HINTS[id],
  }));
}

// ------------------------------------------------------------------ Java file and class names

export function javaNames(code) {
  const pub = code.match(/public\s+(?:(?:final|abstract|strictfp)\s+)*(?:class|interface|enum|record)\s+([A-Za-z_$][\w$]*)/);
  const mainIdx = code.search(/static\s+void\s+main\s*\(/);
  let runClass = null;
  if (mainIdx !== -1) {
    for (const m of code.matchAll(/\b(?:class|interface|enum|record)\s+([A-Za-z_$][\w$]*)/g)) {
      if (m.index < mainIdx) runClass = m[1];
    }
  }
  const file = pub ? pub[1] : runClass || "Main";
  return { file, runClass: runClass || file };
}

// ------------------------------------------------------------------ validating a request

export function validateRunRequest(body) {
  const { language, code, stdin } = body || {};
  if (typeof language !== "string" || !Object.hasOwn(LANGUAGES, language)) {
    throw httpError(400, "Choose one of: python, c, cpp, java");
  }
  if (typeof code !== "string" || code.trim() === "") throw httpError(400, "Write some code first");
  if (code.length > LIMITS.codeChars) throw httpError(400, `The code is too long (maximum ${LIMITS.codeChars} characters)`);
  if (stdin != null && (typeof stdin !== "string" || stdin.length > LIMITS.stdinChars)) {
    throw httpError(400, `The input is too long (maximum ${LIMITS.stdinChars} characters)`);
  }
  return { language, code, stdin: stdin || "" };
}

// ------------------------------------------------------------------ running a program

let active = 0;

const tidy = (s, dir) => s.split(dir + path.sep).join("").split(dir).join("").trim().slice(0, LIMITS.outputBytes);

function compileFailure(language, r, dir) {
  const output = r.spawnError ? `Could not start the compiler: ${r.spawnError}` : tidy(`${r.stdout}\n${r.stderr}`, dir);
  return {
    ok: false, stage: "compile", language,
    compile: { output: output || "Compilation failed.", ms: r.ms },
    stdout: "", stderr: "", exitCode: null, signal: null, timedOut: false, outputLimit: false, ms: r.ms,
  };
}

function runResult(language, compile, r) {
  return {
    ok: r.code === 0 && !r.timedOut && !r.outputLimit && !r.spawnError,
    stage: "run", language,
    compile,
    stdout: r.stdout,
    stderr: r.spawnError ? `Could not start the program: ${r.spawnError}` : r.stderr,
    exitCode: r.code, signal: r.signal || null,
    timedOut: r.timedOut, outputLimit: r.outputLimit,
    ms: r.ms,
  };
}

export async function runCode({ language, code, stdin = "" }) {
  const tools = await getTools();
  const tool = tools[language];
  if (!tool || !tool.available) throw httpError(503, `${LANGUAGES[language].label} is not installed on the server`);
  if (active >= LIMITS.maxConcurrent) throw httpError(429, "The code runner is busy. Try again in a few seconds.");

  active++;
  let dir;
  try {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "vlab-run-"));
    const run = (cmd, args, resources = true) =>
      execute(cmd, args, { cwd: dir, input: stdin, timeoutMs: LIMITS.runMs, limitResources: resources });
    const build = (cmd, args) => execute(cmd, args, { cwd: dir, timeoutMs: LIMITS.compileMs });

    if (language === "python") {
      await fs.writeFile(path.join(dir, "main.py"), code, "utf8");
      const r = await run(tool.cmd[0], [...tool.cmd.slice(1), "-u", "-B", "main.py"]);
      return runResult(language, null, r);
    }

    if (language === "c" || language === "cpp") {
      const src = language === "c" ? "main.c" : "main.cpp";
      const exe = IS_WIN ? "main.exe" : "main";
      await fs.writeFile(path.join(dir, src), code, "utf8");
      const flags = language === "c" ? ["-Wall"] : ["-std=c++17", "-Wall"];
      const c = await build(tool.cmd[0], [...tool.cmd.slice(1), src, "-o", exe, ...flags, "-lm"]);
      if (c.spawnError || c.code !== 0 || c.timedOut) return compileFailure(language, c, dir);
      const warnings = tidy(`${c.stdout}\n${c.stderr}`, dir);
      const r = await run(path.join(dir, exe), []);
      return runResult(language, warnings ? { output: warnings, ms: c.ms } : null, r);
    }

    // java
    const names = javaNames(code);
    const file = `${names.file}.java`;
    await fs.writeFile(path.join(dir, file), code, "utf8");
    const jvm = ["-Xmx256m", "-XX:+UseSerialGC"];
    if (tool.mode === "javac") {
      const c = await build("javac", ["-encoding", "UTF-8", file]);
      if (c.spawnError || c.code !== 0 || c.timedOut) return compileFailure(language, c, dir);
      const warnings = tidy(`${c.stdout}\n${c.stderr}`, dir);
      const r = await run("java", [...jvm, "-cp", dir, names.runClass], false);
      return runResult(language, warnings ? { output: warnings, ms: c.ms } : null, r);
    }
    const r = await run("java", [...jvm, file], false);
    if (r.code !== 0 && /error: compilation failed/.test(r.stderr)) return compileFailure(language, r, dir);
    return runResult(language, null, r);
  } finally {
    active--;
    if (dir) await fs.rm(dir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 }).catch(() => {});
  }
}
