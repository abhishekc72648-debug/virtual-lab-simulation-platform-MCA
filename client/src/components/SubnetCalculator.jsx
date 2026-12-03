import { useMemo, useState } from "react";
import { parseInput, analyzeSubnet, splitSubnet, makeQuestion, checkQuestion } from "../subnet.js";
import { recordActivity } from "../api.js";

// Shows 32 bits as 4 octets. Network bits are blue, host bits are orange.
function BitRow({ label, octets, prefix }) {
  return (
    <div className="bit-row">
      <span className="bit-label">{label}</span>
      {octets.map((octet, o) => (
        <span className="bit-octet" key={o}>
          {octet.split("").map((bit, b) => (
            <span key={b} className={o * 8 + b < prefix ? "bit net" : "bit host"}>
              {bit}
            </span>
          ))}
        </span>
      ))}
    </div>
  );
}

export default function SubnetCalculator({ onBack }) {
  const [ipText, setIpText] = useState("192.168.1.10");
  const [maskText, setMaskText] = useState("27");
  const [splitPrefix, setSplitPrefix] = useState(null);

  const [question, setQuestion] = useState(() => makeQuestion());
  const [response, setResponse] = useState("");
  const [showHint, setShowHint] = useState(false);
  const [outcome, setOutcome] = useState(null); // null | { ok }
  const [tally, setTally] = useState({ correct: 0, total: 0 });

  const parsed = useMemo(() => parseInput(ipText, maskText), [ipText, maskText]);
  const info = useMemo(
    () => (parsed.error ? null : analyzeSubnet(parsed.ipInt, parsed.prefix)),
    [parsed]
  );

  // Subnet splitting
  const canSplit = info && info.prefix < 32;
  const splitOptions = canSplit
    ? Array.from({ length: Math.min(8, 32 - info.prefix) }, (_, i) => info.prefix + 1 + i)
    : [];
  const effectiveSplit = canSplit
    ? Math.min(Math.max(splitPrefix ?? info.prefix + 2, info.prefix + 1), Math.min(info.prefix + 8, 32))
    : null;
  const split = canSplit ? splitSubnet(info.networkInt, info.prefix, effectiveSplit) : null;

  const submit = () => {
    if (response.trim() === "") return;
    const ok = checkQuestion(question, response);
    setOutcome({ ok });
    setTally((t) => ({ correct: t.correct + (ok ? 1 : 0), total: t.total + 1 }));
    recordActivity({
      experimentId: "subnetting",
      title: "Subnetting Calculator and Practice",
      summary: `${question.text} Answered "${response.trim()}" (correct: ${question.answer})`,
      score: ok ? 1 : 0,
    }).catch(() => {});
  };

  const next = () => {
    setQuestion(makeQuestion());
    setResponse("");
    setOutcome(null);
    setShowHint(false);
  };

  const rows = info
    ? [
        ["Network address", `${info.network}/${info.prefix}`],
        ["Subnet mask", info.mask],
        ["Wildcard mask", info.wildcard],
        ["Broadcast address", info.broadcast],
        ["First usable host", info.firstHost],
        ["Last usable host", info.lastHost],
        ["Usable hosts", info.usableHosts.toLocaleString()],
        ["Total addresses", info.totalAddresses.toLocaleString()],
        ["Address class", info.ipClass],
        ["Private address?", info.isPrivate ? "Yes (RFC 1918)" : "No"],
      ]
    : [];

  return (
    <div>
      <button className="back-link" onClick={onBack}>
        ← Back to catalogue
      </button>

      <div className="panel">
        <h2>Subnet Calculator</h2>

        <div className="row-inline" style={{ flexWrap: "wrap" }}>
          <label>
            IP address{" "}
            <input
              style={{ width: 150 }}
              value={ipText}
              onChange={(e) => setIpText(e.target.value)}
              placeholder="192.168.1.10"
            />
          </label>
          <label>
            Prefix or mask{" "}
            <input
              style={{ width: 150 }}
              value={maskText}
              onChange={(e) => setMaskText(e.target.value)}
              placeholder="27 or 255.255.255.224"
            />
          </label>
          <label>
            Slide prefix{" "}
            <input
              type="range"
              min="0"
              max="32"
              value={info ? info.prefix : 0}
              style={{ width: 140 }}
              onChange={(e) => setMaskText(e.target.value)}
              disabled={!info}
            />
          </label>
        </div>
        <p style={{ fontSize: "0.8rem", color: "#55607a", margin: "0 0 8px" }}>
          You can also type the whole thing in the IP box, like <code>10.0.5.9/20</code>.
        </p>

        {parsed.error && <p className="error-text">{parsed.error}</p>}

        {info && (
          <>
            <table>
              <tbody>
                {rows.map(([label, value]) => (
                  <tr key={label}>
                    <td style={{ width: "40%", color: "#55607a" }}>{label}</td>
                    <td>
                      <strong>{value}</strong>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            <h3 style={{ fontSize: "0.95rem", marginBottom: 6 }}>Binary view</h3>
            <BitRow label="IP address" octets={info.ipBinary} prefix={info.prefix} />
            <BitRow label="Subnet mask" octets={info.maskBinary} prefix={info.prefix} />
            <div className="legend" style={{ marginTop: 8 }}>
              <span>
                <i style={{ background: "#2952e3" }} /> network bits ({info.prefix})
              </span>
              <span>
                <i style={{ background: "#e37c29" }} /> host bits ({32 - info.prefix})
              </span>
            </div>
            <p style={{ fontSize: "0.82rem", color: "#55607a", marginBottom: 0 }}>
              The network address is the IP with every host bit set to 0. The broadcast address is the
              IP with every host bit set to 1.
            </p>
          </>
        )}
      </div>

      {canSplit && (
        <div className="panel">
          <h2>Split into smaller subnets</h2>
          <div className="row-inline" style={{ flexWrap: "wrap" }}>
            <span>
              Divide {info.network}/{info.prefix} into
            </span>
            <select value={effectiveSplit} onChange={(e) => setSplitPrefix(Number(e.target.value))}>
              {splitOptions.map((p) => (
                <option key={p} value={p}>
                  /{p} subnets
                </option>
              ))}
            </select>
            <span>
              = <strong>{split.total.toLocaleString()}</strong> subnets of{" "}
              <strong>{(2 ** (32 - effectiveSplit)).toLocaleString()}</strong> addresses each
            </span>
          </div>

          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Network</th>
                <th>Usable range</th>
                <th>Broadcast</th>
              </tr>
            </thead>
            <tbody>
              {split.subnets.map((s, i) => (
                <tr key={i}>
                  <td>{i + 1}</td>
                  <td>
                    {s.network}/{s.prefix}
                  </td>
                  <td>
                    {s.firstHost} – {s.lastHost}
                  </td>
                  <td>{s.broadcast}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {split.total > split.subnets.length && (
            <p style={{ fontSize: "0.82rem", color: "#55607a", marginBottom: 0 }}>
              Showing the first {split.subnets.length} of {split.total.toLocaleString()} subnets.
            </p>
          )}
        </div>
      )}

      <div className="panel">
        <h2>Practice</h2>
        <p style={{ marginTop: 0 }}>{question.text}</p>

        <div className="row-inline" style={{ flexWrap: "wrap" }}>
          <input
            style={{ width: 190 }}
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
            <strong>{outcome.ok ? "Correct!" : `Not quite. The answer is ${question.answer}.`}</strong>{" "}
            {question.explanation}
          </p>
        )}

        <p style={{ fontSize: "0.85rem", color: "#55607a", marginBottom: 0 }}>
          Score this session: {tally.correct} / {tally.total}. Each checked answer is saved to your
          progress.
        </p>
      </div>
    </div>
  );
}
