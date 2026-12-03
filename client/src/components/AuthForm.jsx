import { useState } from "react";
import { login, signup } from "../api.js";

export default function AuthForm({ onAuthed }) {
  const [mode, setMode] = useState("login"); // "login" | "signup"
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("student");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data =
        mode === "login"
          ? await login({ email, password })
          : await signup({ name, email, password, role });
      localStorage.setItem("token", data.token);
      onAuthed(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="panel" style={{ maxWidth: 380, margin: "60px auto" }}>
      <h2>{mode === "login" ? "Log in" : "Create an account"}</h2>
      <form onSubmit={handleSubmit}>
        {mode === "signup" && (
          <div className="row-inline" style={{ display: "block" }}>
            <label>
              Name
              <br />
              <input
                style={{ width: "100%" }}
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
              />
            </label>
          </div>
        )}

        <div className="row-inline" style={{ display: "block", marginTop: 10 }}>
          <label>
            Email
            <br />
            <input
              style={{ width: "100%" }}
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
        </div>

        <div className="row-inline" style={{ display: "block", marginTop: 10 }}>
          <label>
            Password
            <br />
            <input
              style={{ width: "100%" }}
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </label>
        </div>

        {mode === "signup" && (
          <div className="row-inline" style={{ display: "block", marginTop: 10 }}>
            <label>
              I am a:
              <br />
              <select style={{ width: "100%" }} value={role} onChange={(e) => setRole(e.target.value)}>
                <option value="student">Student</option>
                <option value="instructor">Instructor</option>
              </select>
            </label>
          </div>
        )}

        {error && <p className="error-text">{error}</p>}

        <button style={{ width: "100%", marginTop: 14 }} disabled={loading}>
          {loading ? "Please wait…" : mode === "login" ? "Log in" : "Sign up"}
        </button>
      </form>

      <p style={{ fontSize: "0.85rem", marginTop: 14 }}>
        {mode === "login" ? "New here?" : "Already have an account?"}{" "}
        <button
          className="secondary"
          type="button"
          onClick={() => setMode(mode === "login" ? "signup" : "login")}
        >
          {mode === "login" ? "Sign up" : "Log in"}
        </button>
      </p>
    </div>
  );
}
