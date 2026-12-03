const BASE_URL = "http://localhost:4000/api";

function authHeaders() {
  const token = localStorage.getItem("token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function signup({ name, email, password, role }) {
  const res = await fetch(`${BASE_URL}/auth/signup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, email, password, role }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || "Signup failed");
  return body; // { token, user }
}

export async function login({ email, password }) {
  const res = await fetch(`${BASE_URL}/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });
  const body = await res.json();
  if (!res.ok) throw new Error(body.error || "Login failed");
  return body; // { token, user }
}

export async function fetchExperiments() {
  const res = await fetch(`${BASE_URL}/experiments`);
  if (!res.ok) throw new Error("Failed to load experiments");
  return res.json();
}

export async function runCpuScheduling({ algorithm, processes, quantum }) {
  const res = await fetch(`${BASE_URL}/experiments/cpu-scheduling/run`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ algorithm, processes, quantum }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Simulation failed");
  }
  return res.json();
}

export async function fetchMyResults() {
  const res = await fetch(`${BASE_URL}/experiments/cpu-scheduling/my-results`, {
    headers: authHeaders(),
  });
  if (!res.ok) throw new Error("Failed to load your results");
  return res.json();
}

export async function fetchAllResults() {
  const res = await fetch(`${BASE_URL}/experiments/cpu-scheduling/results`, {
    headers: authHeaders(),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Failed to load dashboard data");
  }
  return res.json();
}

// Records one attempt from any experiment (sorting, Ohm's law, ...) for progress tracking.
export async function recordActivity({ experimentId, title, summary, score }) {
  const res = await fetch(`${BASE_URL}/activity`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ experimentId, title, summary, score }),
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Could not save attempt");
  }
  return res.json();
}

export async function fetchAllActivity() {
  const res = await fetch(`${BASE_URL}/activity`, { headers: authHeaders() });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(body.error || "Failed to load activity");
  }
  return res.json();
}

// ---- online code compiler ----

export async function fetchRunnerLanguages(refresh = false) {
  const res = await fetch(`${BASE_URL}/runner/languages${refresh ? "?refresh=1" : ""}`, { headers: authHeaders() });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || "Could not load the available languages");
  return body; // { languages: [...], limits: {...} }
}

export async function runCode({ language, code, stdin }) {
  const res = await fetch(`${BASE_URL}/runner/run`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...authHeaders() },
    body: JSON.stringify({ language, code, stdin }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error || "The program could not be run");
  return body;
}
