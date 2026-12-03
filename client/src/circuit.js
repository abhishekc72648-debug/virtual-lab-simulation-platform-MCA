// Ohm's Law: V = I × R.  Power: P = V × I.
//
// Series:   same current through every resistor, voltages add up.
//           R_total = R1 + R2 + ...
// Parallel: same voltage across every resistor, currents add up.
//           1/R_total = 1/R1 + 1/R2 + ...

export function analyzeCircuit(mode, voltage, resistors) {
  const rs = resistors.map(Number).filter((r) => r > 0);
  if (rs.length === 0 || !(voltage > 0)) {
    return { total: 0, current: 0, power: 0, branches: [] };
  }

  if (mode === "series") {
    const total = rs.reduce((sum, r) => sum + r, 0);
    const current = voltage / total;
    const branches = rs.map((r) => ({
      resistance: r,
      current,
      drop: current * r,
      power: current * current * r,
    }));
    return { total, current, power: voltage * current, branches };
  }

  // parallel
  const total = 1 / rs.reduce((sum, r) => sum + 1 / r, 0);
  const current = voltage / total;
  const branches = rs.map((r) => ({
    resistance: r,
    current: voltage / r,
    drop: voltage,
    power: (voltage * voltage) / r,
  }));
  return { total, current, power: voltage * current, branches };
}

const VOLTAGES = [5, 6, 9, 12, 24];
const RESISTANCES = [47, 100, 150, 220, 330, 470, 680, 1000];

function pick(list) {
  return list[Math.floor(Math.random() * list.length)];
}

// A "predict the current" challenge: two resistors, random mode.
export function makeChallenge() {
  const mode = Math.random() < 0.5 ? "series" : "parallel";
  const voltage = pick(VOLTAGES);
  const r1 = pick(RESISTANCES);
  let r2 = pick(RESISTANCES);
  if (r2 === r1) r2 = pick(RESISTANCES.filter((r) => r !== r1));
  const answerMa = analyzeCircuit(mode, voltage, [r1, r2]).current * 1000;
  return { mode, voltage, resistors: [r1, r2], answerMa };
}

// Accept answers within 2% (or 0.5 mA for tiny currents).
export function checkAnswer(answerMa, guessMa) {
  const tolerance = Math.max(answerMa * 0.02, 0.5);
  return Math.abs(answerMa - guessMa) <= tolerance;
}
