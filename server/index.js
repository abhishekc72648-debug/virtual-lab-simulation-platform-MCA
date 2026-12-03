import "./env.js"; // loads server/.env before anything else reads the environment
import express from "express";
import cors from "cors";
import { runScheduler } from "./scheduler.js";
import { createStore, normEmail } from "./store.js";
import { detectLanguages, runCode, validateRunRequest, LIMITS, LANGUAGES } from "./runner.js";
import { hashPassword, verifyPassword, createToken, requireAuth, requireRole } from "./auth.js";

// Accounts, results and activity are kept by the store: MongoDB when MONGODB_URI is set,
// otherwise a local file. Either way the data survives a restart.
let store;
try {
  store = await createStore();
} catch (err) {
  console.error(`\nCould not start the database:\n  ${err.message}\n`);
  process.exit(1);
}
console.log(`Storage: ${store.info.description}`);

const app = express();
app.use(cors());
app.use(express.json());

// Express 4 does not catch errors thrown inside async routes, so every async route goes through this.
const wrap = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch((err) => {
    console.error(err);
    if (!res.headersSent) res.status(500).json({ error: "Something went wrong on the server" });
  });

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role });

app.get("/api/health", (req, res) => {
  res.json({ status: "ok", storage: store.info.kind });
});

// --- Auth routes ---

app.post("/api/auth/signup", wrap(async (req, res) => {
  const { name, email, password, role } = req.body || {};

  if (!name || !email || !password) {
    return res.status(400).json({ error: "name, email and password are required" });
  }
  if ([name, email, password].some((v) => typeof v !== "string")) {
    return res.status(400).json({ error: "name, email and password must be text" });
  }

  let user;
  try {
    user = await store.users.create({
      name: name.trim(),
      email: normEmail(email),
      passwordHash: hashPassword(password),
      role: role === "instructor" ? "instructor" : "student", // defaults to student
    });
  } catch (err) {
    if (err.code === "DUPLICATE_EMAIL") return res.status(400).json({ error: err.message });
    throw err;
  }

  const pub = publicUser(user);
  res.json({ token: createToken(pub), user: pub });
}));

app.post("/api/auth/login", wrap(async (req, res) => {
  const { email, password } = req.body || {};
  const user = typeof email === "string" && typeof password === "string" ? await store.users.findByEmail(email) : null;

  if (!user || !verifyPassword(password, user.passwordHash)) {
    return res.status(401).json({ error: "Invalid email or password" });
  }

  const pub = publicUser(user);
  res.json({ token: createToken(pub), user: pub });
}));

// Lets the frontend check "who am I" on page reload, using the saved token
app.get("/api/auth/me", requireAuth, (req, res) => {
  res.json({ user: req.user });
});

// List of experiments — the "Experiment Catalogue" module, hardcoded for now.
app.get("/api/experiments", (req, res) => {
  res.json([
    {
      id: "cpu-scheduling",
      title: "CPU Scheduling Simulator",
      subject: "Operating Systems",
      description: "Simulate FCFS, SJF and Round Robin scheduling and compare waiting/turnaround times.",
    },
    {
      id: "sorting-visualizer",
      title: "Sorting Algorithm Visualizer",
      subject: "Data Structures",
      description: "Watch Bubble, Merge and Quick Sort work step by step and compare their comparisons and moves.",
    },
    {
      id: "ohms-law",
      title: "Ohm's Law Circuit Builder",
      subject: "Electronics",
      description: "Build series and parallel circuits, see current and voltage drops, then test yourself with a challenge.",
    },
    {
      id: "subnetting",
      title: "Subnetting Calculator and Practice",
      subject: "Networking",
      description: "Work out network, broadcast and host ranges from an IP and mask, see the binary, split networks, then practise with graded questions.",
    },
    {
      id: "compiler-lab",
      title: "Mini Compiler Lab",
      subject: "Compiler Design",
      description: "Type a small program and watch it pass through lexical analysis, parsing, intermediate code, optimisation and execution, then practise with graded questions.",
    },
    {
      id: "code-runner",
      title: "Online Code Compiler",
      subject: "Programming",
      description: "Write, compile and run programs in C, C++, Python and Java with your own input, and see the output and error messages.",
    },
  ]);
});

// The core simulation endpoint: runs the chosen algorithm and returns
// the Gantt chart data plus per-process waiting/turnaround times.
// requireAuth means you must be logged in — this is what lets us attach
// the result to a specific student for progress tracking.
app.post("/api/experiments/cpu-scheduling/run", requireAuth, wrap(async (req, res) => {
  const { algorithm, processes, quantum } = req.body || {};

  if (!Array.isArray(processes) || processes.length === 0) {
    return res.status(400).json({ error: "processes array is required" });
  }

  let outcome;
  try {
    outcome = runScheduler(algorithm, processes, quantum);
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
  const { gantt, results } = outcome;
  const avgWaiting = results.reduce((sum, r) => sum + r.waiting, 0) / results.length;
  const avgTurnaround = results.reduce((sum, r) => sum + r.turnaround, 0) / results.length;

  const saved = await store.results.add({
    studentId: req.user.id,
    studentName: req.user.name,
    algorithm,
    processes,
    gantt,
    results,
    avgWaiting,
    avgTurnaround,
    timestamp: new Date().toISOString(),
  });
  res.json(saved);
}));

// A student's own attempt history — for their personal progress view.
app.get("/api/experiments/cpu-scheduling/my-results", requireAuth, wrap(async (req, res) => {
  res.json(await store.results.forStudent(req.user.id));
}));

// Instructor dashboard module reads from this — all attempts across ALL students.
// requireRole("instructor") means students get a 403 if they try to hit this.
app.get("/api/experiments/cpu-scheduling/results", requireRole("instructor"), wrap(async (req, res) => {
  res.json(await store.results.all());
}));

// --- Generic activity log: used by the sorting and Ohm's law experiments ---

app.post("/api/activity", requireAuth, wrap(async (req, res) => {
  const { experimentId, title, summary, score } = req.body || {};
  if (!experimentId || !summary) {
    return res.status(400).json({ error: "experimentId and summary are required" });
  }
  const saved = await store.activity.add({
    studentId: req.user.id,
    studentName: req.user.name,
    experimentId,
    title: title || experimentId,
    summary,
    score: typeof score === "number" ? score : null, // null = practice, no score
    timestamp: new Date().toISOString(),
  });
  res.json(saved);
}));

app.get("/api/activity/mine", requireAuth, wrap(async (req, res) => {
  res.json(await store.activity.forStudent(req.user.id));
}));

app.get("/api/activity", requireRole("instructor"), wrap(async (req, res) => {
  res.json(await store.activity.all());
}));


// --- Online code compiler: C, C++, Python and Java ---
// Programs run with the same permissions as this server (see runner.js). Set RUNNER_ENABLED=false to switch it off.

const runStamps = new Map(); // userId -> recent run times, for a simple per-user rate limit
function tooManyRuns(userId) {
  const now = Date.now();
  const recent = (runStamps.get(userId) || []).filter((t) => now - t < 60000);
  const blocked = recent.length >= 20;
  if (!blocked) recent.push(now);
  runStamps.set(userId, recent);
  return blocked;
}

const publicLimits = () => ({
  runSeconds: LIMITS.runMs / 1000,
  outputKb: LIMITS.outputBytes / 1024,
  maxCodeChars: LIMITS.codeChars,
  maxInputChars: LIMITS.stdinChars,
});

app.get("/api/runner/languages", requireAuth, wrap(async (req, res) => {
  if (process.env.RUNNER_ENABLED === "false") {
    return res.status(503).json({ error: "Code execution is switched off on this server" });
  }
  res.json({ languages: await detectLanguages(req.query.refresh === "1"), limits: publicLimits() });
}));

app.post("/api/runner/run", requireAuth, wrap(async (req, res) => {
  if (process.env.RUNNER_ENABLED === "false") {
    return res.status(503).json({ error: "Code execution is switched off on this server" });
  }
  try {
    const input = validateRunRequest(req.body);
    if (tooManyRuns(req.user.id)) {
      return res.status(429).json({ error: "Too many runs. Please wait a minute and try again." });
    }
    const result = await runCode(input);
    const status =
      result.stage === "compile" ? "compile error"
      : result.timedOut ? "time limit exceeded"
      : result.outputLimit ? "output limit exceeded"
      : result.ok ? `ran successfully in ${result.ms} ms`
      : `exited with code ${result.exitCode}`;
    // a problem while logging the run must never hide the student's result
    await store.activity
      .add({
        studentId: req.user.id,
        studentName: req.user.name,
        experimentId: "code-runner",
        title: "Online Code Compiler",
        summary: `${LANGUAGES[input.language].label}: ${status}`,
        score: null,
        timestamp: new Date().toISOString(),
      })
      .catch((e) => console.error("Could not log the run:", e.message));
    res.json({ ...result, limits: publicLimits() });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.status ? err.message : "The code runner failed" });
  }
}));

// bad JSON in a request body, and any other error that reaches here, is answered in JSON
app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  const status = err.status && err.status >= 400 && err.status < 500 ? err.status : 500;
  res.status(status).json({ error: status === 500 ? "Something went wrong on the server" : "The request could not be read" });
});

const PORT = process.env.PORT || 4000;
const server = app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});

// finish pending writes before stopping (Ctrl+C in the terminal)
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, async () => {
    server.close();
    await store.close().catch(() => {});
    process.exit(0);
  });
}
