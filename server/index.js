import express from "express";
import cors from "cors";
import { runScheduler } from "./scheduler.js";
import { detectLanguages, runCode, validateRunRequest, LIMITS, LANGUAGES } from "./runner.js";
import { hashPassword, verifyPassword, createToken, requireAuth, requireRole } from "./auth.js";

const app = express();
app.use(cors());
app.use(express.json());

// In-memory "database" for now — swap for MongoDB later without
// changing the routes below, just the storage calls.
const users = []; // { id, name, email, passwordHash, role }
const savedResults = [];
const activity = []; // attempts from the sorting and Ohm's law experiments
let nextUserId = 1;

app.get("/api/health", (req, res) => {
  res.json({ status: "ok" });
});

// --- Auth routes ---

app.post("/api/auth/signup", (req, res) => {
  const { name, email, password, role } = req.body;

  if (!name || !email || !password) {
    return res.status(400).json({ error: "name, email and password are required" });
  }
  if (users.some((u) => u.email === email)) {
    return res.status(400).json({ error: "An account with that email already exists" });
  }

  const user = {
    id: nextUserId++,
    name,
    email,
    passwordHash: hashPassword(password),
    role: role === "instructor" ? "instructor" : "student", // defaults to student
  };
  users.push(user);

  const token = createToken({ id: user.id, name: user.name, email: user.email, role: user.role });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});

app.post("/api/auth/login", (req, res) => {
  const { email, password } = req.body;
  const user = users.find((u) => u.email === email);

  if (!user || !verifyPassword(password, user.passwordHash)) {
    return res.status(401).json({ error: "Invalid email or password" });
  }

  const token = createToken({ id: user.id, name: user.name, email: user.email, role: user.role });
  res.json({ token, user: { id: user.id, name: user.name, email: user.email, role: user.role } });
});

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
app.post("/api/experiments/cpu-scheduling/run", requireAuth, (req, res) => {
  const { algorithm, processes, quantum } = req.body;

  if (!Array.isArray(processes) || processes.length === 0) {
    return res.status(400).json({ error: "processes array is required" });
  }

  try {
    const { gantt, results } = runScheduler(algorithm, processes, quantum);
    const avgWaiting = results.reduce((sum, r) => sum + r.waiting, 0) / results.length;
    const avgTurnaround = results.reduce((sum, r) => sum + r.turnaround, 0) / results.length;

    const record = {
      id: savedResults.length + 1,
      studentId: req.user.id,
      studentName: req.user.name,
      algorithm,
      processes,
      gantt,
      results,
      avgWaiting,
      avgTurnaround,
      timestamp: new Date().toISOString(),
    };
    savedResults.push(record);

    res.json(record);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// A student's own attempt history — for their personal progress view.
app.get("/api/experiments/cpu-scheduling/my-results", requireAuth, (req, res) => {
  res.json(savedResults.filter((r) => r.studentId === req.user.id));
});

// Instructor dashboard module reads from this — all attempts across ALL students.
// requireRole("instructor") means students get a 403 if they try to hit this.
app.get("/api/experiments/cpu-scheduling/results", requireRole("instructor"), (req, res) => {
  res.json(savedResults);
});

// --- Generic activity log: used by the sorting and Ohm's law experiments ---

app.post("/api/activity", requireAuth, (req, res) => {
  const { experimentId, title, summary, score } = req.body;
  if (!experimentId || !summary) {
    return res.status(400).json({ error: "experimentId and summary are required" });
  }
  const record = {
    id: activity.length + 1,
    studentId: req.user.id,
    studentName: req.user.name,
    experimentId,
    title: title || experimentId,
    summary,
    score: typeof score === "number" ? score : null, // null = practice, no score
    timestamp: new Date().toISOString(),
  };
  activity.push(record);
  res.json(record);
});

app.get("/api/activity/mine", requireAuth, (req, res) => {
  res.json(activity.filter((a) => a.studentId === req.user.id));
});

app.get("/api/activity", requireRole("instructor"), (req, res) => {
  res.json(activity);
});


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

app.get("/api/runner/languages", requireAuth, async (req, res) => {
  if (process.env.RUNNER_ENABLED === "false") {
    return res.status(503).json({ error: "Code execution is switched off on this server" });
  }
  res.json({ languages: await detectLanguages(req.query.refresh === "1"), limits: publicLimits() });
});

app.post("/api/runner/run", requireAuth, async (req, res) => {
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
    activity.push({
      id: activity.length + 1,
      studentId: req.user.id,
      studentName: req.user.name,
      experimentId: "code-runner",
      title: "Online Code Compiler",
      summary: `${LANGUAGES[input.language].label}: ${status}`,
      score: null,
      timestamp: new Date().toISOString(),
    });
    res.json({ ...result, limits: publicLimits() });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.status ? err.message : "The code runner failed" });
  }
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
