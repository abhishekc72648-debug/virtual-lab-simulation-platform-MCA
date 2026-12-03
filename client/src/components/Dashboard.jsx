import { useEffect, useState } from "react";
import { fetchAllResults, fetchAllActivity } from "../api.js";

function scoreLabel(score) {
  if (score === 1) return "Correct";
  if (score === 0) return "Incorrect";
  return "Practice";
}

export default function Dashboard({ onBack }) {
  const [results, setResults] = useState([]);
  const [activity, setActivity] = useState([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([fetchAllResults(), fetchAllActivity()])
      .then(([r, a]) => {
        setResults(r);
        setActivity(a);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const avgWaiting = results.length
    ? (results.reduce((sum, r) => sum + r.avgWaiting, 0) / results.length).toFixed(2)
    : "—";

  const allStudents = new Set([
    ...results.map((r) => r.studentId),
    ...activity.map((a) => a.studentId),
  ]);

  const graded = activity.filter((a) => a.score !== null);
  const accuracy = graded.length
    ? `${Math.round((graded.filter((a) => a.score === 1).length / graded.length) * 100)}%`
    : "—";

  return (
    <div>
      <button className="back-link" onClick={onBack}>
        ← Back to catalogue
      </button>

      <div className="panel">
        <h2>Instructor Dashboard</h2>
        {loading && <p>Loading…</p>}
        {error && <p className="error-text">{error}</p>}

        {!loading && !error && (
          <div className="summary-line">
            <div>
              Active students
              <strong>{allStudents.size}</strong>
            </div>
            <div>
              CPU scheduling attempts
              <strong>{results.length}</strong>
            </div>
            <div>
              Other experiment attempts
              <strong>{activity.length}</strong>
            </div>
            <div>
              Challenge accuracy
              <strong>{accuracy}</strong>
            </div>
          </div>
        )}
      </div>

      {!loading && !error && (
        <>
          <div className="panel">
            <h2>CPU Scheduling attempts</h2>
            <p style={{ marginTop: 0, fontSize: "0.85rem", color: "#55607a" }}>
              Average waiting time across all attempts: {avgWaiting}
            </p>
            <table>
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Algorithm</th>
                  <th>Avg Waiting</th>
                  <th>Avg Turnaround</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {results
                  .slice()
                  .reverse()
                  .map((r) => (
                    <tr key={r.id}>
                      <td>{r.studentName}</td>
                      <td>{r.algorithm.toUpperCase()}</td>
                      <td>{r.avgWaiting.toFixed(2)}</td>
                      <td>{r.avgTurnaround.toFixed(2)}</td>
                      <td>{new Date(r.timestamp).toLocaleString()}</td>
                    </tr>
                  ))}
                {results.length === 0 && (
                  <tr>
                    <td colSpan="5">No attempts recorded yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="panel">
            <h2>Sorting and Ohm's Law attempts</h2>
            <table>
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Experiment</th>
                  <th>Details</th>
                  <th>Result</th>
                  <th>When</th>
                </tr>
              </thead>
              <tbody>
                {activity
                  .slice()
                  .reverse()
                  .map((a) => (
                    <tr key={a.id}>
                      <td>{a.studentName}</td>
                      <td>{a.title}</td>
                      <td>{a.summary}</td>
                      <td>{scoreLabel(a.score)}</td>
                      <td>{new Date(a.timestamp).toLocaleString()}</td>
                    </tr>
                  ))}
                {activity.length === 0 && (
                  <tr>
                    <td colSpan="5">No attempts recorded yet.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
