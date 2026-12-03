import { useEffect, useState } from "react";
import Catalogue from "./components/Catalogue.jsx";
import CpuScheduler from "./components/CpuScheduler.jsx";
import AuthForm from "./components/AuthForm.jsx";
import Dashboard from "./components/Dashboard.jsx";
import SortingVisualizer from "./components/SortingVisualizer.jsx";
import OhmsLaw from "./components/OhmsLaw.jsx";
import SubnetCalculator from "./components/SubnetCalculator.jsx";
import MiniCompiler from "./components/MiniCompiler.jsx";
import CodeRunner from "./components/CodeRunner.jsx";
import { fetchExperiments } from "./api.js";

export default function App() {
  const [user, setUser] = useState(null);
  const [checkedStorage, setCheckedStorage] = useState(false);
  const [experiments, setExperiments] = useState([]);
  const [view, setView] = useState("catalogue"); // "catalogue" | "cpu-scheduling" | "sorting-visualizer" | "ohms-law" | "subnetting" | "compiler-lab" | "code-runner" | "dashboard"
  const [loadError, setLoadError] = useState("");

  // On page load, check if we already have a saved login (from localStorage)
  useEffect(() => {
    const saved = localStorage.getItem("user");
    if (saved) setUser(JSON.parse(saved));
    setCheckedStorage(true);
  }, []);

  useEffect(() => {
    if (!user) return;
    fetchExperiments()
      .then(setExperiments)
      .catch(() => setLoadError("Could not reach the server. Is it running on port 4000?"));
  }, [user]);

  const handleAuthed = (loggedInUser) => {
    localStorage.setItem("user", JSON.stringify(loggedInUser));
    setUser(loggedInUser);
  };

  const handleLogout = () => {
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    setUser(null);
    setView("catalogue");
  };

  if (!checkedStorage) return null; // avoid a flash of the login form on reload

  return (
    <div className="app-shell">
      <div className="top-bar">
        <h1>🧪 Virtual Lab Simulation Platform</h1>
        {user && (
          <div style={{ display: "flex", gap: 10, alignItems: "center", fontSize: "0.85rem" }}>
            <span>
              {user.name} ({user.role})
            </span>
            {user.role === "instructor" && view !== "dashboard" && (
              <button className="secondary" onClick={() => setView("dashboard")}>
                Dashboard
              </button>
            )}
            <button className="secondary" onClick={handleLogout}>
              Log out
            </button>
          </div>
        )}
      </div>

      {!user && <AuthForm onAuthed={handleAuthed} />}

      {user && loadError && <p className="error-text">{loadError}</p>}

      {user && view === "catalogue" && (
        <Catalogue experiments={experiments} onSelect={setView} />
      )}

      {user && view === "cpu-scheduling" && (
        <CpuScheduler onBack={() => setView("catalogue")} />
      )}

      {user && view === "sorting-visualizer" && (
        <SortingVisualizer onBack={() => setView("catalogue")} />
      )}

      {user && view === "ohms-law" && (
        <OhmsLaw onBack={() => setView("catalogue")} />
      )}

      {user && view === "subnetting" && (
        <SubnetCalculator onBack={() => setView("catalogue")} />
      )}

      {user && view === "compiler-lab" && (
        <MiniCompiler onBack={() => setView("catalogue")} />
      )}

      {user && view === "code-runner" && (
        <CodeRunner onBack={() => setView("catalogue")} />
      )}

      {user && view === "dashboard" && (
        <Dashboard onBack={() => setView("catalogue")} />
      )}
    </div>
  );
}
