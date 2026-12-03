# Virtual Lab Simulation Platform — Starter Skeleton

This is the day-zero scaffold for the project: a working Express backend
and a React (Vite) frontend, with one fully functional experiment —
the **CPU Scheduling Simulator** (FCFS, SJF, Round Robin) — wired end to end
(input → simulate → Gantt chart → waiting/turnaround times → saved server-side).

## Requirements
- Node.js 18+ installed (check with `node -v`)
- Internet access for the one-time `npm install`

## 1. Run the backend
```bash
cd server
npm install
npm run dev
```
This starts the API at `http://localhost:4000`. You should see
`Server running on http://localhost:4000` in the terminal.

Quick check it's alive: open `http://localhost:4000/api/health` in a browser —
you should see `{"status":"ok"}`.

## 2. Run the frontend
In a **second terminal**:
```bash
cd client
npm install
npm run dev
```
This starts the React app at `http://localhost:5173`. Open that URL —
you should see the experiment catalogue with the CPU Scheduling Simulator
available to open.

## What's already working
- **Persistent storage** — accounts, CPU-scheduling results and the activity log
  are saved and survive server restarts. By default they go to a local file
  (`server/data/vlab-data.json`, no setup). Set `MONGODB_URI` to use MongoDB
  instead (`server/store.js`). See "Database" below.
- **Online Code Compiler** — write, compile and run programs in **C, C++, Python
  and Java** with your own input (stdin). Shows the program output, compiler
  errors or warnings, run-time errors, and clear messages for time-limit,
  output-limit and crash cases (`server/runner.js`, `client/src/components/CodeRunner.jsx`).
  See "Setting up the Online Code Compiler" below.
- **Mini Compiler Lab** — type a small program (`a = 3 + 4 * 2;`) and follow it
  through the compiler phases: a lexical analyzer (token table), a
  recursive-descent parser that draws the syntax tree, three-address code, a
  constant-folding optimiser and a step-by-step executor. Lexical, syntax and
  run-time errors are reported with line and column. Graded practice questions
  (token count, postfix form, temporaries, value) are saved for the dashboard
  (`client/src/compiler.js`).
- **Subnetting Calculator and Practice** — enter an IP with a prefix or mask
  (`192.168.1.10/27`) and get network, broadcast, usable range, host count,
  wildcard mask and class, with a colour-coded 32-bit binary view
  (`client/src/subnet.js`). Includes a subnet splitter and auto-graded
  practice questions (usable hosts, network address, broadcast address,
  subnet mask, smallest prefix for N hosts). Answers are saved for the dashboard.
- **Sorting Algorithm Visualizer** — Bubble, Merge and Quick Sort recorded as
  step lists (`client/src/sortingAlgorithms.js`) and replayed as an animation
  with play/pause/step/speed controls, live comparison and move counters, and
  a side-by-side comparison table. Finished runs are saved for the dashboard.
- **Ohm's Law Circuit Builder** — series and parallel circuits with up to 4
  resistors (`client/src/circuit.js`), a live SVG circuit with an ammeter
  needle and a lamp whose brightness follows the current, per-resistor
  voltage/current/power, and an auto-graded "predict the current" challenge.
- **User Registration & Authentication module** — signup/login with
  hashed passwords (`server/auth.js`, uses Node's built-in `crypto`,
  no extra native dependencies) and signed tokens for session handling.
  Choose "student" or "instructor" at signup.
- **Experiment Catalogue module** — `GET /api/experiments`, rendered as cards.
- **Simulation Engine module** — `server/scheduler.js` implements FCFS, SJF,
  and Round Robin. `POST /api/experiments/cpu-scheduling/run` runs it
  (requires login).
- **Result Recording & Progress Tracking module** — every run is saved
  with the logged-in student's ID and name attached, so results can be
  traced back to a specific student (`GET /api/experiments/cpu-scheduling/my-results`).
- **Instructor Dashboard module** — instructors see a "Dashboard" button
  in the top bar showing total attempts, unique students, and a table of
  every attempt across all students (`GET /api/experiments/cpu-scheduling/results`,
  restricted to the instructor role).
- **Frontend interaction** — add/remove processes, pick an algorithm, run
  the simulation, see a Gantt chart and a results table.

### Try it: create one student account and one instructor account
Sign up twice (different emails), once choosing "Student" and once
choosing "Instructor". Log in as the student, run a few simulations.
Then log out and log in as the instructor — you'll see the "Dashboard"
button showing everything the student did.

## What's intentionally NOT built yet (your next steps)
- **Guided Instruction module** — add step-by-step tooltips/help text to
  `CpuScheduler.jsx`.
- **More experiments** — e.g. a networking lab (subnetting or routing) or a
  chemistry titration. Copy the pattern: a pure logic file, a component, an
  entry in the catalogue, and `recordActivity()` to feed the dashboard.
- **Password reset / email verification** — out of scope for a final-year
  demo, but worth a one-line mention in your report as a "future enhancement".

## Project structure
```
virtual-lab-platform/
├── server/
│   ├── index.js        → Express app, routes
│   ├── store.js         → saves data: MongoDB or a local file
│   ├── env.js           → reads server/.env
│   ├── auth.js          → password hashing, tokens, auth middleware
│   ├── runner.js        → compiles and runs C, C++, Python, Java (with limits)
│   ├── scheduler.js     → FCFS / SJF / Round Robin logic (the simulation engine)
│   └── package.json
├── client/
│   ├── src/
│   │   ├── App.jsx      → auth flow + routing between views
│   │   ├── api.js       → calls to the backend
│   │   ├── sortingAlgorithms.js → step recorder for the 3 sorts
│   │   ├── compiler.js  → lexer, parser, TAC, optimiser, executor
│   │   ├── subnet.js    → IPv4 subnetting maths + question generator
│   │   ├── circuit.js   → Ohm's law / series-parallel maths
│   │   ├── components/
│   │   │   ├── AuthForm.jsx      → login / signup
│   │   │   ├── Catalogue.jsx
│   │   │   ├── CpuScheduler.jsx  → experiment 1
│   │   │   ├── SortingVisualizer.jsx → experiment 2
│   │   │   ├── OhmsLaw.jsx       → experiment 3
│   │   │   ├── CodeRunner.jsx       → online code compiler (C, C++, Python, Java)
│   │   │   ├── MiniCompiler.jsx     → experiment 5 (compiler design)
│   │   │   ├── SubnetCalculator.jsx → experiment 4 (networking)
│   │   │   └── Dashboard.jsx     → instructor view
│   │   └── index.css
│   └── package.json
└── README.md
```


## Setting up the Online Code Compiler

The server runs the student's program on the machine where the server runs, so
the compilers must be installed **on that machine** and be on its PATH. The
screen checks this itself and greys out any language that is missing.

| Language | What to install | Check in a terminal |
|---|---|---|
| Python 3 | Python from python.org (tick "Add Python to PATH") | `python --version` |
| C and C++ | **Windows:** MSYS2 from msys2.org. In the MSYS2 window run `pacman -S --needed base-devel mingw-w64-ucrt-x86_64-toolchain` (press Enter, then Y). **Ubuntu:** `sudo apt install build-essential` | `gcc --version` and `g++ --version` |
| Java | a JDK, for example Eclipse Temurin 21 from adoptium.net | `javac -version` and `java -version` |

The server looks for each compiler on your PATH first. If it is not there, it
also looks in the usual install folders (for example `C:\msys64\ucrt64\bin`,
`C:\MinGW\bin`, and the JDK folders under `C:\Program Files`), so a missing PATH
entry is not a problem for a default install. If your compiler lives somewhere
else, give the server the folder before you start it:

    PowerShell:  $env:RUNNER_EXTRA_PATHS="C:\tools\gcc\bin"; npm run dev
    Linux/macOS: RUNNER_EXTRA_PATHS=/opt/gcc/bin npm run dev

After installing something, restart the server (or click "Check again" on the screen).

**Limits per run:** 5 seconds of run time, 64 KB of output, 20,000 characters of
code, 3 programs at once, 20 runs per user per minute. On Linux and macOS a
program also gets a memory and CPU-time cap. Windows has no equivalent
built-in cap, so there only the time and output limits apply.

**Safety — please read.** A program runs with the same permissions as the
server. That is fine for a local lab or a demonstration you control. Do **not**
put this on a public website as it is: a program could read or delete files on
that machine. For a public deployment, run each program inside a container
(Docker with no network access, memory/CPU limits and a read-only file system)
or use a hosted sandbox service. To switch the feature off, start the server
with the environment variable `RUNNER_ENABLED=false`.


## Database

Your data (accounts, results, activity) is saved, so it is still there after you
stop and start the server.

**Default: a local file.** With no setup the server writes to
`server/data/vlab-data.json`. That folder is created automatically and is
excluded from Git (it contains password hashes). To back up or reset the data,
stop the server and copy or delete that file.

**MongoDB (what the synopsis promises).** Using the free MongoDB Atlas service:

1. Create a free account at mongodb.com/atlas and create a free cluster (M0).
2. *Database Access* -> add a database user with a password. Prefer letters and
   digits in the password; if it has symbols such as `@` or `#`, they must be
   URL-encoded in the connection string.
3. *Network Access* -> add IP address -> "Allow access from anywhere" (fine for
   a demo).
4. *Connect* -> *Drivers* -> copy the connection string. It looks like
   `mongodb+srv://myuser:<password>@cluster0.abcde.mongodb.net/?retryWrites=true&w=majority`.
5. In the `server` folder, copy `.env.example` to a new file named `.env` and
   paste the string (with your real password) after `MONGODB_URI=`.
6. In the `server` folder run `npm install` once (this installs the `mongodb`
   package), then `npm run dev`.

The server prints which storage it is using when it starts:

    Storage: MongoDB, database "vlab" (mongodb+srv://myuser:***@cluster0...)

and `http://localhost:4000/api/health` shows `"storage":"mongodb"`.
MongoDB installed on your own computer works too: use
`MONGODB_URI=mongodb://127.0.0.1:27017`.

If `MONGODB_URI` is set but the connection fails, the server stops with a clear
message instead of quietly switching to the file, so you always know where your
data is going. The data is not copied between the two: switching storage starts
with an empty database.

Hosting note: free hosts such as Render wipe the disk when the app restarts, so
the local file is **not** permanent there. Use MongoDB for any hosted copy.

After this update, log out and log in again once: sessions created by the old
in-memory server are rejected on purpose.
