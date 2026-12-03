import { useState } from "react";
import { runCpuScheduling } from "../api.js";

const COLORS = ["#2952e3", "#e37c29", "#29a86b", "#a12ee3", "#e32952", "#29c2e3"];

function makeDefaultProcesses() {
  return [
    { id: "P1", arrival: 0, burst: 5 },
    { id: "P2", arrival: 1, burst: 3 },
    { id: "P3", arrival: 2, burst: 8 },
  ];
}

export default function CpuScheduler({ onBack }) {
  const [processes, setProcesses] = useState(makeDefaultProcesses());
  const [algorithm, setAlgorithm] = useState("fcfs");
  const [quantum, setQuantum] = useState(2);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const updateProcess = (index, field, value) => {
    const next = [...processes];
    next[index] = { ...next[index], [field]: Number(value) };
    setProcesses(next);
  };

  const addProcess = () => {
    const nextId = `P${processes.length + 1}`;
    setProcesses([...processes, { id: nextId, arrival: 0, burst: 1 }]);
  };

  const removeProcess = (index) => {
    setProcesses(processes.filter((_, i) => i !== index));
  };

  const handleRun = async () => {
    setError("");
    setLoading(true);
    try {
      const data = await runCpuScheduling({ algorithm, processes, quantum });
      setResult(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const totalTime = result ? Math.max(...result.gantt.map((g) => g.end)) : 0;
  const colorFor = (id) => {
    const idx = processes.findIndex((p) => p.id === id);
    return COLORS[idx % COLORS.length];
  };

  return (
    <div>
      <button className="back-link" onClick={onBack}>
        ← Back to catalogue
      </button>

      <div className="panel">
        <h2>1. Define processes</h2>
        {processes.map((p, i) => (
          <div className="row-inline" key={i}>
            <strong>{p.id}</strong>
            <label>
              Arrival:{" "}
              <input
                type="number"
                min="0"
                value={p.arrival}
                onChange={(e) => updateProcess(i, "arrival", e.target.value)}
              />
            </label>
            <label>
              Burst:{" "}
              <input
                type="number"
                min="1"
                value={p.burst}
                onChange={(e) => updateProcess(i, "burst", e.target.value)}
              />
            </label>
            <button className="secondary" onClick={() => removeProcess(i)}>
              Remove
            </button>
          </div>
        ))}
        <button className="secondary" onClick={addProcess}>
          + Add process
        </button>
      </div>

      <div className="panel">
        <h2>2. Choose algorithm</h2>
        <div className="row-inline">
          <select value={algorithm} onChange={(e) => setAlgorithm(e.target.value)}>
            <option value="fcfs">First Come First Served (FCFS)</option>
            <option value="sjf">Shortest Job First (SJF, non-preemptive)</option>
            <option value="rr">Round Robin</option>
          </select>
          {algorithm === "rr" && (
            <label>
              Time quantum:{" "}
              <input
                type="number"
                min="1"
                value={quantum}
                onChange={(e) => setQuantum(Number(e.target.value))}
              />
            </label>
          )}
          <button onClick={handleRun} disabled={loading || processes.length === 0}>
            {loading ? "Running…" : "Run Simulation"}
          </button>
        </div>
        {error && <p className="error-text">{error}</p>}
      </div>

      {result && (
        <div className="panel">
          <h2>3. Results</h2>

          <div className="gantt-row">
            {result.gantt.map((block, i) => (
              <div
                key={i}
                className="gantt-block"
                style={{
                  flexGrow: block.end - block.start,
                  background: colorFor(block.id),
                }}
                title={`${block.id}: ${block.start}–${block.end}`}
              >
                {block.id}
              </div>
            ))}
          </div>
          <div className="gantt-ticks">
            <span>0</span>
            <span style={{ marginLeft: "auto" }}>{totalTime}</span>
          </div>

          <table>
            <thead>
              <tr>
                <th>Process</th>
                <th>Waiting Time</th>
                <th>Turnaround Time</th>
              </tr>
            </thead>
            <tbody>
              {result.results.map((r) => (
                <tr key={r.id}>
                  <td>{r.id}</td>
                  <td>{r.waiting}</td>
                  <td>{r.turnaround}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <div className="summary-line">
            <div>
              Avg. Waiting Time
              <strong>{result.avgWaiting.toFixed(2)}</strong>
            </div>
            <div>
              Avg. Turnaround Time
              <strong>{result.avgTurnaround.toFixed(2)}</strong>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
