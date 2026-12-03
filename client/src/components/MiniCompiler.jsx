import { useMemo, useState } from "react";
import {
  analyze,
  layoutTree,
  stmtRoot,
  formatInstr,
  fmt,
  GRAMMAR,
  TOKEN_LABELS,
  EXAMPLES,
  makeCompilerQuestion,
  checkCompilerAnswer,
} from "../compiler.js";
import { recordActivity } from "../api.js";

const PHASES = [
  { id: "lexer", label: "1  Lexical analysis" },
  { id: "parser", label: "2  Syntax analysis" },
  { id: "code", label: "3  Intermediate code" },
  { id: "run", label: "4  Execution" },
];

const KIND_COLORS = {
  op: { fill: "#E5ECFF", stroke: "#254085" },
  num: { fill: "#E3F5EC", stroke: "#1F8A57" },
  var: { fill: "#FDEEDC", stroke: "#C4620F" },
  assign: { fill: "#F0E7FA", stroke: "#6B2FB3" },
};

function TreeView({ root }) {
  const lay = useMemo(() => layoutTree(root), [root]);
  const xGap = 74;
  const yGap = 66;
  const pad = 38;
  const width = Math.max(220, (lay.leaves - 1) * xGap + pad * 2 + 40);
  const height = lay.depth * yGap + pad * 2;
  const byId = Object.fromEntries(lay.nodes.map((n) => [n.id, n]));
  const px = (n) => pad + 20 + n.x * xGap;
  const py = (n) => pad + n.y * yGap;

  return (
    <div className="tree-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} role="img" aria-label="Syntax tree">
        {lay.edges.map((e, i) => {
          const a = byId[e.from];
          const b = byId[e.to];
          return <line key={i} x1={px(a)} y1={py(a)} x2={px(b)} y2={py(b)} stroke="#9aa6c0" strokeWidth="1.6" />;
        })}
        {lay.nodes.map((n) => {
          const w = Math.max(40, n.label.length * 9 + 18);
          const c = KIND_COLORS[n.kind];
          return (
            <g key={n.id}>
              <rect x={px(n) - w / 2} y={py(n) - 15} width={w} height={30} rx={n.kind === "op" || n.kind === "assign" ? 15 : 6}
                fill={c.fill} stroke={c.stroke} strokeWidth="1.8" />
              <text x={px(n)} y={py(n) + 5} textAnchor="middle" fontSize="14" fontFamily="ui-monospace, Consolas, monospace"
                fontWeight="600" fill="#1c2431">
                {n.label}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function Notice({ children }) {
  return <p style={{ color: "#55607a", fontSize: "0.9rem", margin: "6px 0" }}>{children}</p>;
}

export default function MiniCompiler({ onBack }) {
  const [source, setSource] = useState(EXAMPLES[0].code);
  const [phase, setPhase] = useState("lexer");
  const [stmtIndex, setStmtIndex] = useState(0);

  const [question, setQuestion] = useState(() => makeCompilerQuestion());
  const [response, setResponse] = useState("");
  const [showHint, setShowHint] = useState(false);
  const [outcome, setOutcome] = useState(null);
  const [tally, setTally] = useState({ correct: 0, total: 0 });

  const a = useMemo(() => analyze(source), [source]);
  const idx = Math.min(stmtIndex, Math.max(a.stmts.length - 1, 0));
  const current = a.stmts[idx];

  const submit = () => {
    if (response.trim() === "") return;
    const ok = checkCompilerAnswer(question, response);
    setOutcome({ ok });
    setTally((t) => ({ correct: t.correct + (ok ? 1 : 0), total: t.total + 1 }));
    recordActivity({
      experimentId: "compiler-lab",
      title: "Mini Compiler Lab",
      summary: `${question.text} Answered "${response.trim()}" (correct: ${question.answer})`,
      score: ok ? 1 : 0,
    }).catch(() => {});
  };

  const next = () => {
    setQuestion(makeCompilerQuestion());
    setResponse("");
    setOutcome(null);
    setShowHint(false);
  };

  const runErrors = a.ok ? a.run.errors : [];

  return (
    <div>
      <button className="back-link" onClick={onBack}>
        ← Back to catalogue
      </button>

      <div className="panel">
        <h2>Mini Compiler Lab</h2>
        <p style={{ margin: "0 0 10px", fontSize: "0.9rem", color: "#55607a" }}>
          Type a small program and watch it pass through the phases of a compiler. Statements end with{" "}
          <code>;</code> and can use <code>+ - * / ^</code>, brackets, variables and <code>//</code> comments.
        </p>

        <div className="row-inline" style={{ flexWrap: "wrap" }}>
          <label>
            Load an example{" "}
            <select value="" onChange={(e) => { if (e.target.value !== "") { setSource(EXAMPLES[Number(e.target.value)].code); setStmtIndex(0); } }}>
              <option value="">Choose…</option>
              {EXAMPLES.map((ex, i) => (
                <option key={ex.name} value={i}>
                  {ex.name}
                </option>
              ))}
            </select>
          </label>
          <button className="secondary" onClick={() => setSource("")}>
            Clear
          </button>
        </div>

        <textarea
          className="code-area"
          value={source}
          rows={7}
          spellCheck={false}
          onChange={(e) => setSource(e.target.value)}
          aria-label="Source program"
        />

        {a.errors.length > 0 && (
          <div className="err-list">
            {a.errors.map((e, i) => (
              <div key={i}>
                <strong>{e.phase} error</strong> at line {e.line}, column {e.col}: {e.message}
              </div>
            ))}
            {a.stoppedAt === "Lexical" && <div>Compilation stopped after lexical analysis. Fix the characters above first.</div>}
          </div>
        )}
        {a.ok && runErrors.length > 0 && (
          <div className="err-list">
            {runErrors.map((e, i) => (
              <div key={i}>
                <strong>Run-time error:</strong> {e.message}
              </div>
            ))}
          </div>
        )}
        {a.ok && runErrors.length === 0 && (
          <div className="ok-line">Compiled successfully: {a.stmts.length} statement{a.stmts.length === 1 ? "" : "s"}, {a.tokens.length} tokens.</div>
        )}

        <div className="tabs" role="tablist">
          {PHASES.map((p) => (
            <button key={p.id} role="tab" aria-selected={phase === p.id} className={phase === p.id ? "tab active" : "tab"} onClick={() => setPhase(p.id)}>
              {p.label}
            </button>
          ))}
        </div>

        {phase === "lexer" && (
          <div>
            <Notice>
              The lexical analyzer reads characters and groups them into <strong>tokens</strong>. Spaces and comments are thrown away.
            </Notice>
            {a.tokens.length === 0 ? (
              <Notice>No tokens yet. Type a program above.</Notice>
            ) : (
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Lexeme</th>
                    <th>Token type</th>
                    <th>Line:Col</th>
                  </tr>
                </thead>
                <tbody>
                  {a.tokens.map((t, i) => (
                    <tr key={i}>
                      <td>{i + 1}</td>
                      <td>
                        <code>{t.value}</code>
                      </td>
                      <td>
                        <span className={`tok tok-${t.type}`}>{TOKEN_LABELS[t.type]}</span>
                      </td>
                      <td>
                        {t.line}:{t.col}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {phase === "parser" && (
          <div>
            <Notice>
              The parser checks the tokens against the grammar and builds a <strong>syntax tree</strong>. Operators with higher precedence end up lower in the tree.
            </Notice>
            {a.stoppedAt === "Lexical" ? (
              <Notice>Skipped: fix the lexical errors first.</Notice>
            ) : a.stmts.length === 0 ? (
              <Notice>{a.errors.length ? "No statement could be parsed." : "No statements yet. Type a program above."}</Notice>
            ) : (
              <>
                {a.stmts.length > 1 && (
                  <div className="row-inline">
                    <label>
                      Statement{" "}
                      <select value={idx} onChange={(e) => setStmtIndex(Number(e.target.value))}>
                        {a.stmts.map((s, i) => (
                          <option key={i} value={i}>
                            {i + 1} (line {s.line})
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}
                <TreeView root={stmtRoot(current)} />
                {a.ok && (
                  <p style={{ margin: "6px 0", fontSize: "0.9rem" }}>
                    Postfix (reverse Polish) form: <code>{a.postfix[idx]}</code>
                  </p>
                )}
              </>
            )}
            <details style={{ marginTop: 8 }}>
              <summary style={{ cursor: "pointer", fontSize: "0.9rem" }}>Show the grammar</summary>
              <pre className="grammar">{GRAMMAR}</pre>
            </details>
          </div>
        )}

        {phase === "code" && (
          <div>
            <Notice>
              <strong>Three-address code</strong> uses at most one operator per instruction and stores results in temporaries. The optimiser then folds constant expressions at compile time.
            </Notice>
            {!a.ok ? (
              <Notice>Intermediate code is generated only when lexical and syntax analysis succeed.</Notice>
            ) : (
              <>
                <div className="two-col">
                  <div>
                    <h3 className="mini-h">Before optimisation ({a.rawCode.length} instructions)</h3>
                    <ol className="code-box">
                      {a.rawCode.map((c, i) => (
                        <li key={i}>{formatInstr(c, true)}</li>
                      ))}
                    </ol>
                  </div>
                  <div>
                    <h3 className="mini-h">After constant folding ({a.optCode.length} instructions)</h3>
                    <ol className="code-box">
                      {a.optCode.map((c, i) => (
                        <li key={i}>{formatInstr(c, true)}</li>
                      ))}
                    </ol>
                  </div>
                </div>
                <p style={{ fontSize: "0.9rem" }}>
                  {a.rawCode.length - a.optCode.length > 0
                    ? `Folding removed ${a.rawCode.length - a.optCode.length} instruction${a.rawCode.length - a.optCode.length === 1 ? "" : "s"} and ${a.nodesBefore - a.nodesAfter} tree nodes.`
                    : "Nothing could be folded here. Try the Constant folding example."}
                </p>
              </>
            )}
          </div>
        )}

        {phase === "run" && (
          <div>
            <Notice>The optimised code is executed one instruction at a time. Each line shows the value it computes.</Notice>
            {!a.ok ? (
              <Notice>Execution needs a program that compiles without errors.</Notice>
            ) : (
              <>
                <table>
                  <thead>
                    <tr>
                      <th>#</th>
                      <th>Instruction</th>
                      <th>Value</th>
                    </tr>
                  </thead>
                  <tbody>
                    {a.run.trace.map((t) => (
                      <tr key={t.index}>
                        <td>{t.index}</td>
                        <td>
                          <code>{formatInstr(a.optCode[t.index - 1], true)}</code>
                        </td>
                        <td style={t.error ? { color: "#c0392b" } : undefined}>{t.error ? t.error : fmt(t.value)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="two-col" style={{ marginTop: 12 }}>
                  <div>
                    <h3 className="mini-h">Variables</h3>
                    {Object.keys(a.run.variables).length === 0 ? (
                      <Notice>No variables assigned.</Notice>
                    ) : (
                      <table>
                        <tbody>
                          {Object.entries(a.run.variables).map(([k, v]) => (
                            <tr key={k}>
                              <td>
                                <code>{k}</code>
                              </td>
                              <td>{fmt(v)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                  <div>
                    <h3 className="mini-h">Printed output</h3>
                    {a.run.outputs.length === 0 ? (
                      <Notice>An expression statement such as <code>a + b;</code> prints its value.</Notice>
                    ) : (
                      <div className="code-box">{a.run.outputs.map((v, i) => <div key={i}>{fmt(v)}</div>)}</div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        )}
      </div>

      <div className="panel">
        <h2>Practice</h2>
        <p style={{ marginTop: 0 }}>{question.text}</p>
        <div className="row-inline" style={{ flexWrap: "wrap" }}>
          <input
            style={{ width: 220 }}
            value={response}
            disabled={outcome !== null}
            onChange={(e) => setResponse(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && outcome === null) submit();
            }}
            placeholder="Your answer"
          />
          <button onClick={submit} disabled={outcome !== null || response.trim() === ""}>
            Check answer
          </button>
          <button className="secondary" onClick={() => setShowHint((h) => !h)}>
            {showHint ? "Hide hint" : "Show hint"}
          </button>
          <button className="secondary" onClick={next}>
            {outcome ? "Next question" : "Skip"}
          </button>
        </div>
        {showHint && <p style={{ fontSize: "0.85rem", color: "#55607a" }}>Hint: {question.hint}</p>}
        {outcome && (
          <p style={{ color: outcome.ok ? "#1f8a57" : "#c0392b", fontSize: "0.9rem" }}>
            <strong>{outcome.ok ? "Correct!" : `Not quite. The answer is ${question.answer}.`}</strong> {question.explanation}
          </p>
        )}
        <p style={{ fontSize: "0.85rem", color: "#55607a", marginBottom: 0 }}>
          Score this session: {tally.correct} / {tally.total}. For postfix answers, separate the symbols with spaces or not, for example <code>a b c * +</code>. Each checked answer is saved to your progress.
        </p>
      </div>
    </div>
  );
}
