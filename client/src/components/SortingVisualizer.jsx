import { useEffect, useMemo, useRef, useState } from "react";
import { ALGORITHMS, randomArray } from "../sortingAlgorithms.js";
import { recordActivity } from "../api.js";

export default function SortingVisualizer({ onBack }) {
  const [size, setSize] = useState(20);
  const [algorithm, setAlgorithm] = useState("bubble");
  const [original, setOriginal] = useState(() => randomArray(20));
  const [stepIndex, setStepIndex] = useState(-1); // -1 = not started, show original array
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(60); // ms per step
  const [saved, setSaved] = useState(false);
  const savedRef = useRef(false);

  // Run the chosen algorithm once and keep every step. Re-runs only when input changes.
  const run = useMemo(() => ALGORITHMS[algorithm].run(original), [algorithm, original]);
  const lastIndex = run.steps.length - 1;

  const current = stepIndex >= 0 ? run.steps[stepIndex] : null;
  const bars = current ? current.array : original;
  const finished = stepIndex === lastIndex;

  const reset = () => {
    setPlaying(false);
    setStepIndex(-1);
    setSaved(false);
    savedRef.current = false;
  };

  const newArray = (n = size) => {
    setOriginal(randomArray(n));
    reset();
  };

  // Animation loop: advance one step every `speed` ms while playing.
  useEffect(() => {
    if (!playing) return;
    if (stepIndex >= lastIndex) {
      setPlaying(false);
      return;
    }
    const timer = setTimeout(() => setStepIndex((i) => i + 1), speed);
    return () => clearTimeout(timer);
  }, [playing, stepIndex, lastIndex, speed]);

  // When a run finishes, save it once so the instructor dashboard can see it.
  useEffect(() => {
    if (finished && !savedRef.current) {
      savedRef.current = true;
      recordActivity({
        experimentId: "sorting-visualizer",
        title: "Sorting Algorithm Visualizer",
        summary: `${ALGORITHMS[algorithm].label} on ${original.length} items: ${run.comparisons} comparisons, ${run.moves} moves`,
      })
        .then(() => setSaved(true))
        .catch(() => {});
    }
  }, [finished, algorithm, original.length, run.comparisons, run.moves]);

  const play = () => {
    if (finished) setStepIndex(-1);
    setPlaying(true);
    if (stepIndex < 0 || finished) setStepIndex(0);
  };

  const stepOnce = () => {
    setPlaying(false);
    setStepIndex((i) => Math.min(i + 1, lastIndex));
  };

  const maxValue = Math.max(...original);

  const barColor = (i) => {
    if (finished) return "#29a86b";
    if (current && current.active.includes(i)) {
      return current.type === "move" ? "#e32952" : "#e37c29";
    }
    return "#2952e3";
  };

  // Compare all three algorithms on the same array, no animation needed.
  const comparison = useMemo(
    () =>
      Object.entries(ALGORITHMS).map(([key, a]) => {
        const r = a.run(original);
        return { key, label: a.label, complexity: a.complexity, comparisons: r.comparisons, moves: r.moves };
      }),
    [original]
  );

  return (
    <div>
      <button className="back-link" onClick={onBack}>
        ← Back to catalogue
      </button>

      <div className="panel">
        <h2>Sorting Algorithm Visualizer</h2>

        <div className="row-inline" style={{ flexWrap: "wrap" }}>
          <select
            value={algorithm}
            onChange={(e) => {
              setAlgorithm(e.target.value);
              reset();
            }}
          >
            {Object.entries(ALGORITHMS).map(([key, a]) => (
              <option key={key} value={key}>
                {a.label}
              </option>
            ))}
          </select>

          <label>
            Items: {size}{" "}
            <input
              type="range"
              min="5"
              max="40"
              value={size}
              style={{ width: 110 }}
              onChange={(e) => {
                const n = Number(e.target.value);
                setSize(n);
                newArray(n);
              }}
            />
          </label>

          <label>
            Speed{" "}
            <input
              type="range"
              min="10"
              max="400"
              step="10"
              value={410 - speed}
              style={{ width: 110 }}
              onChange={(e) => setSpeed(410 - Number(e.target.value))}
            />
          </label>
        </div>

        <div className="row-inline" style={{ flexWrap: "wrap" }}>
          {playing ? (
            <button onClick={() => setPlaying(false)}>Pause</button>
          ) : (
            <button onClick={play}>{finished ? "Replay" : stepIndex > 0 ? "Resume" : "Start"}</button>
          )}
          <button className="secondary" onClick={stepOnce} disabled={finished}>
            Step
          </button>
          <button className="secondary" onClick={reset}>
            Reset
          </button>
          <button className="secondary" onClick={() => newArray()}>
            New array
          </button>
        </div>

        <div className="bars">
          {bars.map((value, i) => (
            <div
              key={i}
              className="bar"
              style={{
                height: `${(value / maxValue) * 100}%`,
                background: barColor(i),
              }}
              title={value}
            />
          ))}
        </div>

        <div className="legend">
          <span><i style={{ background: "#2952e3" }} /> waiting</span>
          <span><i style={{ background: "#e37c29" }} /> being compared</span>
          <span><i style={{ background: "#e32952" }} /> moved / written</span>
          <span><i style={{ background: "#29a86b" }} /> sorted</span>
        </div>

        <div className="summary-line">
          <div>
            Comparisons
            <strong>{current ? current.comparisons : 0}</strong>
          </div>
          <div>
            Moves
            <strong>{current ? current.moves : 0}</strong>
          </div>
          <div>
            Step
            <strong>
              {Math.max(stepIndex + 1, 0)} / {run.steps.length}
            </strong>
          </div>
        </div>

        {finished && (
          <p style={{ fontSize: "0.85rem", color: "#55607a" }}>
            Sorted! {saved ? "Attempt saved to your progress." : ""}
          </p>
        )}
      </div>

      <div className="panel">
        <h2>Compare all algorithms on this array</h2>
        <table>
          <thead>
            <tr>
              <th>Algorithm</th>
              <th>Comparisons</th>
              <th>Moves</th>
              <th>Typical complexity</th>
            </tr>
          </thead>
          <tbody>
            {comparison.map((c) => (
              <tr key={c.key} style={c.key === algorithm ? { background: "#f1f5ff" } : undefined}>
                <td>{c.label}</td>
                <td>{c.comparisons}</td>
                <td>{c.moves}</td>
                <td>{c.complexity}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p style={{ fontSize: "0.82rem", color: "#55607a", marginBottom: 0 }}>
          Try 40 items: Bubble Sort's comparisons grow much faster than Merge or Quick Sort's.
          Merge Sort counts each write back into the array as a move.
        </p>
      </div>
    </div>
  );
}
