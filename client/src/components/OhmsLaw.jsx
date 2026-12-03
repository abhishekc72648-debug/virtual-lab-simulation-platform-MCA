import { useState } from "react";
import { analyzeCircuit, makeChallenge, checkAnswer } from "../circuit.js";
import { recordActivity } from "../api.js";

function fmtCurrent(amps) {
  return amps < 1 ? `${(amps * 1000).toFixed(1)} mA` : `${amps.toFixed(2)} A`;
}

function fmtOhms(ohms) {
  return ohms >= 1000 ? `${(ohms / 1000).toFixed(2)} kΩ` : `${ohms.toFixed(1)} Ω`;
}

// Picks a sensible full-scale value for the ammeter so the needle is always readable.
function ammeterScale(amps) {
  const scales = [0.01, 0.05, 0.1, 0.5, 1, 5, 10];
  return scales.find((s) => amps <= s) || 10;
}

function CircuitDrawing({ mode, voltage, resistors, result }) {
  const n = resistors.length;
  const left = 60;
  const right = 500;
  const top = 50;
  const bottom = 210;

  const brightness = Math.min(1, result.current / 0.1);
  const scale = ammeterScale(result.current);
  const needleDeg = -60 + Math.min(result.current / scale, 1) * 120;
  const rad = (needleDeg * Math.PI) / 180;
  const ax = 280;
  const ay = bottom;

  // x positions for resistors
  const seriesX = (i) => 130 + (i * (right - 130 - 60)) / Math.max(n - 1, 1);
  const parallelX = (i) => (n === 1 ? 280 : 140 + (i * 290) / (n - 1));

  const wire = { stroke: "#1c2431", strokeWidth: 2.5, fill: "none" };

  return (
    <svg viewBox="0 0 560 260" style={{ width: "100%", maxWidth: 620 }}>
      {/* Main loop */}
      <path d={`M ${left} 160 L ${left} ${top} L ${right} ${top} L ${right} 95`} {...wire} />
      <path d={`M ${right} 165 L ${right} ${bottom} L ${ax + 24} ${bottom}`} {...wire} />
      <path d={`M ${ax - 24} ${bottom} L ${left} ${bottom} L ${left} 175`} {...wire} />

      {/* Battery */}
      <line x1={left - 18} y1="160" x2={left + 18} y2="160" stroke="#1c2431" strokeWidth="4" />
      <line x1={left - 10} y1="172" x2={left + 10} y2="172" stroke="#1c2431" strokeWidth="2.5" />
      <text x={left + 26} y="170" fontSize="12" fill="#1c2431">
        {voltage} V
      </text>

      {/* Lamp: brightness follows total current */}
      <circle cx={right} cy="130" r="28" fill="#ffd54a" opacity={brightness * 0.35} />
      <circle cx={right} cy="130" r="18" fill="#ffd54a" opacity={0.1 + brightness * 0.9} stroke="#1c2431" strokeWidth="2" />
      <path d={`M ${right - 8} 122 L ${right + 8} 138 M ${right + 8} 122 L ${right - 8} 138`} stroke="#1c2431" strokeWidth="1.5" />
      <text x={right - 28} y="170" fontSize="10" fill="#55607a">
        lamp
      </text>

      {/* Ammeter */}
      <circle cx={ax} cy={ay} r="24" fill="white" stroke="#1c2431" strokeWidth="2" />
      <line
        x1={ax}
        y1={ay + 6}
        x2={ax + 18 * Math.sin(rad)}
        y2={ay + 6 - 20 * Math.cos(rad)}
        stroke="#e32952"
        strokeWidth="2.5"
        strokeLinecap="round"
      />
      <text x={ax - 4} y={ay + 20} fontSize="10" fill="#1c2431" fontWeight="700">
        A
      </text>
      <text x={ax} y={ay + 40} fontSize="11" textAnchor="middle" fill="#1c2431">
        {fmtCurrent(result.current)} (full scale {scale >= 1 ? `${scale} A` : `${scale * 1000} mA`})
      </text>

      {/* Resistors */}
      {mode === "series" &&
        resistors.map((r, i) => {
          const x = seriesX(i);
          const b = result.branches[i];
          return (
            <g key={i}>
              <rect x={x - 28} y={top - 11} width="56" height="22" fill="white" stroke="#2952e3" strokeWidth="2.5" rx="3" />
              <text x={x} y={top - 18} fontSize="11" textAnchor="middle" fill="#1c2431" fontWeight="600">
                R{i + 1} = {r} Ω
              </text>
              {b && (
                <text x={x} y={top + 28} fontSize="10" textAnchor="middle" fill="#55607a">
                  {b.drop.toFixed(2)} V
                </text>
              )}
            </g>
          );
        })}

      {mode === "parallel" && (
        <>
          {resistors.map((r, i) => {
            const x = parallelX(i);
            const b = result.branches[i];
            return (
              <g key={i}>
                <line x1={x} y1={top} x2={x} y2="102" {...wire} />
                <line x1={x} y1="158" x2={x} y2={bottom} {...wire} />
                <circle cx={x} cy={top} r="3.5" fill="#1c2431" />
                <circle cx={x} cy={bottom} r="3.5" fill="#1c2431" />
                <rect x={x - 11} y="102" width="22" height="56" fill="white" stroke="#2952e3" strokeWidth="2.5" rx="3" />
                <text x={x + 16} y="125" fontSize="11" fill="#1c2431" fontWeight="600">
                  R{i + 1} = {r} Ω
                </text>
                {b && (
                  <text x={x + 16} y="140" fontSize="10" fill="#55607a">
                    {fmtCurrent(b.current)}
                  </text>
                )}
              </g>
            );
          })}
        </>
      )}
    </svg>
  );
}

export default function OhmsLaw({ onBack }) {
  const [mode, setMode] = useState("series");
  const [voltage, setVoltage] = useState(12);
  const [resistors, setResistors] = useState([100, 220]);

  const [challenge, setChallenge] = useState(() => makeChallenge());
  const [guess, setGuess] = useState("");
  const [outcome, setOutcome] = useState(null); // null | { ok, answerMa }
  const [tally, setTally] = useState({ correct: 0, total: 0 });
  const [challengeError, setChallengeError] = useState("");

  const result = analyzeCircuit(mode, voltage, resistors);

  const updateResistor = (i, value) => {
    const next = [...resistors];
    next[i] = Number(value);
    setResistors(next);
  };

  const submitGuess = async () => {
    setChallengeError("");
    const value = parseFloat(guess);
    if (Number.isNaN(value)) {
      setChallengeError("Enter your answer as a number in mA.");
      return;
    }
    const ok = checkAnswer(challenge.answerMa, value);
    setOutcome({ ok, answerMa: challenge.answerMa });
    setTally((t) => ({ correct: t.correct + (ok ? 1 : 0), total: t.total + 1 }));

    recordActivity({
      experimentId: "ohms-law",
      title: "Ohm's Law Circuit Builder",
      summary: `Challenge: ${challenge.voltage} V, ${challenge.mode}, ${challenge.resistors.join(" Ω + ")} Ω — answered ${value} mA (correct: ${challenge.answerMa.toFixed(1)} mA)`,
      score: ok ? 1 : 0,
    }).catch(() => {});
  };

  const nextChallenge = () => {
    setChallenge(makeChallenge());
    setGuess("");
    setOutcome(null);
    setChallengeError("");
  };

  const loadChallenge = () => {
    setMode(challenge.mode);
    setVoltage(challenge.voltage);
    setResistors([...challenge.resistors]);
  };

  const explanation = () => {
    const [r1, r2] = challenge.resistors;
    const rt = analyzeCircuit(challenge.mode, challenge.voltage, challenge.resistors).total;
    if (challenge.mode === "series") {
      return `Series: R_total = R1 + R2 = ${r1} + ${r2} = ${rt} Ω. Then I = V / R_total = ${challenge.voltage} / ${rt} = ${challenge.answerMa.toFixed(2)} mA.`;
    }
    return `Parallel: R_total = (R1 × R2) / (R1 + R2) = (${r1} × ${r2}) / (${r1 + r2}) = ${rt.toFixed(2)} Ω. Then I = V / R_total = ${challenge.voltage} / ${rt.toFixed(2)} = ${challenge.answerMa.toFixed(2)} mA.`;
  };

  return (
    <div>
      <button className="back-link" onClick={onBack}>
        ← Back to catalogue
      </button>

      <div className="panel">
        <h2>Ohm's Law Circuit Builder</h2>

        <div className="row-inline" style={{ flexWrap: "wrap" }}>
          <select value={mode} onChange={(e) => setMode(e.target.value)}>
            <option value="series">Series circuit</option>
            <option value="parallel">Parallel circuit</option>
          </select>
          <label>
            Voltage: <strong>{voltage} V</strong>{" "}
            <input
              type="range"
              min="1"
              max="24"
              value={voltage}
              style={{ width: 140 }}
              onChange={(e) => setVoltage(Number(e.target.value))}
            />
          </label>
        </div>

        {resistors.map((r, i) => (
          <div className="row-inline" key={i}>
            <strong>R{i + 1}</strong>
            <input
              type="number"
              min="1"
              value={r}
              style={{ width: 90 }}
              onChange={(e) => updateResistor(i, e.target.value)}
            />
            <span>Ω</span>
            {resistors.length > 1 && (
              <button className="secondary" onClick={() => setResistors(resistors.filter((_, k) => k !== i))}>
                Remove
              </button>
            )}
          </div>
        ))}
        {resistors.length < 4 && (
          <button className="secondary" onClick={() => setResistors([...resistors, 100])}>
            + Add resistor
          </button>
        )}

        <CircuitDrawing mode={mode} voltage={voltage} resistors={resistors} result={result} />

        <div className="summary-line">
          <div>
            Total resistance
            <strong>{fmtOhms(result.total)}</strong>
          </div>
          <div>
            Total current
            <strong>{fmtCurrent(result.current)}</strong>
          </div>
          <div>
            Power
            <strong>{result.power.toFixed(2)} W</strong>
          </div>
        </div>

        <table style={{ marginTop: 16 }}>
          <thead>
            <tr>
              <th>Resistor</th>
              <th>Resistance</th>
              <th>Voltage across</th>
              <th>Current through</th>
              <th>Power</th>
            </tr>
          </thead>
          <tbody>
            {result.branches.map((b, i) => (
              <tr key={i}>
                <td>R{i + 1}</td>
                <td>{b.resistance} Ω</td>
                <td>{b.drop.toFixed(2)} V</td>
                <td>{fmtCurrent(b.current)}</td>
                <td>{b.power.toFixed(3)} W</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p style={{ fontSize: "0.82rem", color: "#55607a", marginBottom: 0 }}>
          Series: the same current flows through every resistor and the voltages add up. Parallel:
          every resistor sees the full voltage and the currents add up.
        </p>
      </div>

      <div className="panel">
        <h2>Challenge: predict the current</h2>
        <p style={{ marginTop: 0 }}>
          A <strong>{challenge.voltage} V</strong> supply is connected to{" "}
          <strong>
            {challenge.resistors[0]} Ω
          </strong>{" "}
          and{" "}
          <strong>
            {challenge.resistors[1]} Ω
          </strong>{" "}
          resistors in <strong>{challenge.mode}</strong>. What is the total current from the battery, in mA?
        </p>

        <div className="row-inline" style={{ flexWrap: "wrap" }}>
          <input
            type="number"
            step="any"
            placeholder="mA"
            value={guess}
            style={{ width: 110 }}
            disabled={outcome !== null}
            onChange={(e) => setGuess(e.target.value)}
          />
          <span>mA</span>
          <button onClick={submitGuess} disabled={outcome !== null || guess === ""}>
            Check answer
          </button>
          <button className="secondary" onClick={loadChallenge}>
            Load circuit into simulator
          </button>
          <button className="secondary" onClick={nextChallenge}>
            New challenge
          </button>
        </div>

        {challengeError && <p className="error-text">{challengeError}</p>}

        {outcome && (
          <p style={{ color: outcome.ok ? "#1f8a57" : "#c0392b", fontSize: "0.9rem" }}>
            <strong>{outcome.ok ? "Correct!" : "Not quite."}</strong> {explanation()}
          </p>
        )}

        <p style={{ fontSize: "0.85rem", color: "#55607a", marginBottom: 0 }}>
          Score this session: {tally.correct} / {tally.total}. Answers within 2% are accepted, and each
          attempt is saved to your progress.
        </p>
      </div>
    </div>
  );
}
