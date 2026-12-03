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
- **Experiment Catalogue module** — `GET /api/experiments`, rendered as cards.
- **Simulation Engine module** — `server/scheduler.js` implements FCFS, SJF,
  and Round Robin. `POST /api/experiments/cpu-scheduling/run` runs it.
- **Result Recording module** — every run is stored in-memory on the server
  (`savedResults` array in `server/index.js`) and returned with computed
  waiting/turnaround times.
- **Frontend interaction** — add/remove processes, pick an algorithm, run
  the simulation, see an animated-looking Gantt chart and a results table.

## What's intentionally NOT built yet (your next steps)
- **Auth module** — no login/signup yet. Add a `User` model and JWT-based
  auth in `server/`, and a login page in `client/src/components/`.
- **Persistent database** — results are in-memory and reset when the server
  restarts. Swap the `savedResults` array for MongoDB (Atlas free tier is
  easiest) — the route logic barely changes, just the storage calls.
- **Guided Instruction module** — add step-by-step tooltips/help text to
  `CpuScheduler.jsx`.
- **Instructor Dashboard** — build a new page that calls
  `GET /api/experiments/cpu-scheduling/results` and charts the aggregate data.
- **Second and third experiments** — Sorting Visualizer and Ohm's Law
  Circuit Builder are listed in the catalogue as "Coming soon". Copy the
  pattern in `CpuScheduler.jsx` + `scheduler.js` to build them.

## Project structure
```
virtual-lab-platform/
├── server/
│   ├── index.js        → Express app, routes
│   ├── scheduler.js     → FCFS / SJF / Round Robin logic (the simulation engine)
│   └── package.json
├── client/
│   ├── src/
│   │   ├── App.jsx
│   │   ├── api.js       → calls to the backend
│   │   ├── components/
│   │   │   ├── Catalogue.jsx
│   │   │   └── CpuScheduler.jsx   → the working experiment
│   │   └── index.css
│   └── package.json
└── README.md
```
