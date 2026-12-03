import { useEffect, useRef, useState } from "react";
import { fetchRunnerLanguages, runCode } from "../api.js";

const TEMPLATES = {
  python: [
    { name: "Hello, World!", code: String.raw`print("Hello, World!")`, stdin: "" },
    {
      name: "Sum of two numbers (uses input)",
      code: String.raw`a = int(input("First number: "))
b = int(input("Second number: "))
print("Sum =", a + b)`,
      stdin: "12\n30\n",
    },
    {
      name: "Fibonacci series",
      code: String.raw`def fib(n):
    a, b = 0, 1
    for _ in range(n):
        print(a, end=" ")
        a, b = b, a + b
    print()

fib(10)`,
      stdin: "",
    },
    {
      name: "Factorial (recursion)",
      code: String.raw`def fact(n):
    return 1 if n <= 1 else n * fact(n - 1)

for i in range(1, 11):
    print(i, "! =", fact(i))`,
      stdin: "",
    },
    { name: "Error demo: syntax error", code: String.raw`print("Hello"`, stdin: "" },
  ],
  c: [
    {
      name: "Hello, World!",
      code: String.raw`#include <stdio.h>

int main(void) {
    printf("Hello, World!\n");
    return 0;
}`,
      stdin: "",
    },
    {
      name: "Sum of two numbers (uses input)",
      code: String.raw`#include <stdio.h>

int main(void) {
    int a, b;
    printf("Enter two numbers: ");
    scanf("%d %d", &a, &b);
    printf("Sum = %d\n", a + b);
    return 0;
}`,
      stdin: "12 30\n",
    },
    {
      name: "Fibonacci series",
      code: String.raw`#include <stdio.h>

int main(void) {
    int n = 10;
    long long a = 0, b = 1;
    for (int i = 0; i < n; i++) {
        printf("%lld ", a);
        long long next = a + b;
        a = b;
        b = next;
    }
    printf("\n");
    return 0;
}`,
      stdin: "",
    },
    {
      name: "Factorial (recursion)",
      code: String.raw`#include <stdio.h>

long long fact(int n) {
    return n <= 1 ? 1 : n * fact(n - 1);
}

int main(void) {
    for (int i = 1; i <= 10; i++) {
        printf("%d! = %lld\n", i, fact(i));
    }
    return 0;
}`,
      stdin: "",
    },
    {
      name: "Error demo: missing semicolon",
      code: String.raw`#include <stdio.h>

int main(void) {
    printf("Hello, World!\n")
    return 0;
}`,
      stdin: "",
    },
  ],
  cpp: [
    {
      name: "Hello, World!",
      code: String.raw`#include <iostream>

int main() {
    std::cout << "Hello, World!" << std::endl;
    return 0;
}`,
      stdin: "",
    },
    {
      name: "Sum of two numbers (uses input)",
      code: String.raw`#include <iostream>
using namespace std;

int main() {
    int a, b;
    cout << "Enter two numbers: ";
    cin >> a >> b;
    cout << "Sum = " << a + b << endl;
    return 0;
}`,
      stdin: "12 30\n",
    },
    {
      name: "Fibonacci series",
      code: String.raw`#include <iostream>
using namespace std;

int main() {
    int n = 10;
    long long a = 0, b = 1;
    for (int i = 0; i < n; i++) {
        cout << a << " ";
        long long next = a + b;
        a = b;
        b = next;
    }
    cout << endl;
    return 0;
}`,
      stdin: "",
    },
    {
      name: "Factorial (recursion)",
      code: String.raw`#include <iostream>
using namespace std;

long long fact(int n) {
    return n <= 1 ? 1 : n * fact(n - 1);
}

int main() {
    for (int i = 1; i <= 10; i++) {
        cout << i << "! = " << fact(i) << endl;
    }
    return 0;
}`,
      stdin: "",
    },
    {
      name: "Error demo: undeclared variable",
      code: String.raw`#include <iostream>

int main() {
    std::cout << total << std::endl;
    return 0;
}`,
      stdin: "",
    },
  ],
  java: [
    {
      name: "Hello, World!",
      code: String.raw`public class Main {
    public static void main(String[] args) {
        System.out.println("Hello, World!");
    }
}`,
      stdin: "",
    },
    {
      name: "Sum of two numbers (uses input)",
      code: String.raw`import java.util.Scanner;

public class Main {
    public static void main(String[] args) {
        Scanner in = new Scanner(System.in);
        System.out.print("Enter two numbers: ");
        int a = in.nextInt();
        int b = in.nextInt();
        System.out.println("Sum = " + (a + b));
    }
}`,
      stdin: "12 30\n",
    },
    {
      name: "Fibonacci series",
      code: String.raw`public class Main {
    public static void main(String[] args) {
        int n = 10;
        long a = 0, b = 1;
        for (int i = 0; i < n; i++) {
            System.out.print(a + " ");
            long next = a + b;
            a = b;
            b = next;
        }
        System.out.println();
    }
}`,
      stdin: "",
    },
    {
      name: "Factorial (recursion)",
      code: String.raw`public class Main {
    static long fact(int n) {
        return n <= 1 ? 1 : n * fact(n - 1);
    }

    public static void main(String[] args) {
        for (int i = 1; i <= 10; i++) {
            System.out.println(i + "! = " + fact(i));
        }
    }
}`,
      stdin: "",
    },
    {
      name: "Error demo: missing semicolon",
      code: String.raw`public class Main {
    public static void main(String[] args) {
        System.out.println("Hello, World!")
    }
}`,
      stdin: "",
    },
  ],
};

const LANGUAGE_ORDER = ["python", "c", "cpp", "java"];
const NAMES = { python: "Python 3", c: "C", cpp: "C++", java: "Java" };

const SIGNAL_NOTES = {
  SIGSEGV: "segmentation fault: the program touched invalid memory",
  SIGFPE: "arithmetic error, such as division by zero",
  SIGABRT: "the program aborted",
  SIGKILL: "the program was killed",
};

function statusOf(r, limits) {
  if (r.stage === "compile") return { good: false, text: "Compilation failed. Fix the errors below and run again." };
  if (r.timedOut) return { good: false, text: `Time limit exceeded (${limits?.runSeconds ?? 5} seconds). The program was stopped. Is there an infinite loop?` };
  if (r.outputLimit) return { good: false, text: `Output limit exceeded (${limits?.outputKb ?? 64} KB). The program was stopped.` };
  if (r.ok) return { good: true, text: `Finished successfully in ${r.ms} ms (exit code 0).` };
  const sig = r.signal ? ` (${r.signal}${SIGNAL_NOTES[r.signal] ? ": " + SIGNAL_NOTES[r.signal] : ""})` : "";
  return { good: false, text: `The program stopped with exit code ${r.exitCode ?? "?"}${sig}.` };
}

export default function CodeRunner({ onBack }) {
  const [languages, setLanguages] = useState(null);
  const [limits, setLimits] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [language, setLanguage] = useState("python");
  const [codes, setCodes] = useState(() => Object.fromEntries(LANGUAGE_ORDER.map((l) => [l, TEMPLATES[l][0].code])));
  const [stdins, setStdins] = useState(() => Object.fromEntries(LANGUAGE_ORDER.map((l) => [l, TEMPLATES[l][0].stdin])));
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [runError, setRunError] = useState("");
  const [exampleKey, setExampleKey] = useState(0);
  const codeRef = useRef(null);

  const load = (refresh = false) =>
    fetchRunnerLanguages(refresh)
      .then(({ languages: list, limits: lim }) => {
        setLanguages(list);
        setLimits(lim);
        setLoadError("");
        setLanguage((cur) => (list.find((l) => l.id === cur)?.available ? cur : list.find((l) => l.available)?.id || cur));
      })
      .catch((e) => setLoadError(e.message));

  useEffect(() => {
    load();
  }, []);

  const info = Object.fromEntries((languages || []).map((l) => [l.id, l]));
  const current = info[language];
  const canRun = !!current?.available && !running;

  const run = async () => {
    if (!canRun) return;
    setRunning(true);
    setRunError("");
    setResult(null);
    try {
      setResult(await runCode({ language, code: codes[language], stdin: stdins[language] }));
    } catch (e) {
      setRunError(e.message);
    } finally {
      setRunning(false);
    }
  };

  const onKeyDown = (e) => {
    if (e.key === "Tab") {
      e.preventDefault();
      const ta = e.target;
      const start = ta.selectionStart;
      const next = ta.value.slice(0, start) + "    " + ta.value.slice(ta.selectionEnd);
      setCodes((c) => ({ ...c, [language]: next }));
      requestAnimationFrame(() => {
        ta.selectionStart = ta.selectionEnd = start + 4;
      });
    } else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      run();
    }
  };

  const loadExample = (i) => {
    if (i === "") return;
    const ex = TEMPLATES[language][Number(i)];
    setCodes((c) => ({ ...c, [language]: ex.code }));
    setStdins((s) => ({ ...s, [language]: ex.stdin }));
    setResult(null);
    setRunError("");
    setExampleKey((k) => k + 1); // resets the example drop-down to "Choose…"
  };

  const status = result ? statusOf(result, limits) : null;
  const missing = (languages || []).filter((l) => !l.available);

  return (
    <div>
      <button className="back-link" onClick={onBack}>
        ← Back to catalogue
      </button>

      <div className="panel">
        <h2>Online Code Compiler</h2>
        <p style={{ margin: "0 0 10px", fontSize: "0.9rem", color: "#55607a" }}>
          Write a program in C, C++, Python or Java, give it input if it needs any, and run it on the lab server
          {limits ? ` (limit: ${limits.runSeconds} seconds per run)` : ""}. Press <strong>Ctrl + Enter</strong> to run.
        </p>

        {loadError && <div className="err-list">{loadError}</div>}
        {!languages && !loadError && <p style={{ fontSize: "0.9rem" }}>Checking which compilers are installed…</p>}

        {languages && (
          <>
            <div className="row-inline" style={{ flexWrap: "wrap" }}>
              <label>
                Language{" "}
                <select
                  value={language}
                  onChange={(e) => {
                    setLanguage(e.target.value);
                    setResult(null);
                    setRunError("");
                  }}
                >
                  {LANGUAGE_ORDER.map((id) => (
                    <option key={id} value={id} disabled={!info[id]?.available}>
                      {NAMES[id]}
                      {info[id]?.available ? "" : " (not installed)"}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Example{" "}
                <select key={exampleKey} defaultValue="" onChange={(e) => loadExample(e.target.value)}>
                  <option value="">Choose…</option>
                  {TEMPLATES[language].map((ex, i) => (
                    <option key={ex.name} value={i}>
                      {ex.name}
                    </option>
                  ))}
                </select>
              </label>
              <button onClick={run} disabled={!canRun}>
                {running ? "Running…" : "▶ Run"}
              </button>
            </div>

            {current && !current.available && (
              <div className="err-list">
                {NAMES[language]} is not installed on the server. {current.hint}
              </div>
            )}
            {current?.available && current.version && (
              <p style={{ margin: "0 0 4px", fontSize: "0.78rem", color: "#7a8399" }}>Using {current.version}</p>
            )}

            <textarea
              ref={codeRef}
              className="code-area"
              style={{ minHeight: 280 }}
              rows={14}
              spellCheck={false}
              value={codes[language]}
              onChange={(e) => setCodes((c) => ({ ...c, [language]: e.target.value }))}
              onKeyDown={onKeyDown}
              aria-label={`${NAMES[language]} source code`}
            />

            <div className="out-label">Input (stdin): what the program reads with input(), scanf, cin or Scanner</div>
            <textarea
              className="code-area"
              style={{ marginTop: 0 }}
              rows={3}
              spellCheck={false}
              value={stdins[language]}
              onChange={(e) => setStdins((s) => ({ ...s, [language]: e.target.value }))}
              aria-label="Program input"
            />

            {missing.length > 0 && (
              <p style={{ fontSize: "0.82rem", color: "#55607a" }}>
                {missing.map((m) => m.label).join(", ")} {missing.length === 1 ? "is" : "are"} not installed on this server.{" "}
                <button className="back-link" onClick={() => load(true)}>
                  Check again
                </button>
              </p>
            )}
          </>
        )}
      </div>

      {(runError || result || running) && (
        <div className="panel">
          <h2>Result</h2>
          {running && <p style={{ margin: 0 }}>Compiling and running…</p>}
          {runError && <div className="err-list">{runError}</div>}
          {result && (
            <>
              <div className={status.good ? "ok-line" : "err-list"}>{status.text}</div>

              {result.compile?.output && (
                <>
                  <div className="out-label">{result.stage === "compile" ? "Compiler errors" : "Compiler warnings"}</div>
                  <pre className={result.stage === "compile" ? "out-box err" : "out-box"}>{result.compile.output}</pre>
                </>
              )}

              {result.stage === "run" && (
                <>
                  <div className="out-label">Output</div>
                  <pre className="out-box">{result.stdout !== "" ? result.stdout : "(the program printed nothing)"}</pre>
                  {result.stderr && (
                    <>
                      <div className="out-label">Errors (stderr)</div>
                      <pre className="out-box err">{result.stderr}</pre>
                    </>
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
