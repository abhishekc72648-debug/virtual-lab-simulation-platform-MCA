// Core simulation logic for the CPU Scheduling experiment.
// Each function takes a list of processes: [{ id, arrival, burst }]
// and returns { gantt: [{id, start, end}], results: [{id, waiting, turnaround}] }

function fcfs(processes) {
  const sorted = [...processes].sort((a, b) => a.arrival - b.arrival);
  let time = 0;
  const gantt = [];
  const results = [];

  for (const p of sorted) {
    const start = Math.max(time, p.arrival);
    const end = start + p.burst;
    gantt.push({ id: p.id, start, end });
    const turnaround = end - p.arrival;
    const waiting = turnaround - p.burst;
    results.push({ id: p.id, waiting, turnaround });
    time = end;
  }
  return { gantt, results };
}

function sjf(processes) {
  const remaining = [...processes];
  let time = 0;
  const gantt = [];
  const results = [];

  while (remaining.length) {
    const available = remaining.filter((p) => p.arrival <= time);
    let next;
    if (available.length) {
      next = available.reduce((a, b) => (a.burst <= b.burst ? a : b));
    } else {
      // jump to the next arrival if nothing is ready yet
      next = remaining.reduce((a, b) => (a.arrival <= b.arrival ? a : b));
      time = next.arrival;
    }
    const start = time;
    const end = start + next.burst;
    gantt.push({ id: next.id, start, end });
    const turnaround = end - next.arrival;
    const waiting = turnaround - next.burst;
    results.push({ id: next.id, waiting, turnaround });
    time = end;
    remaining.splice(remaining.indexOf(next), 1);
  }
  return { gantt, results };
}

function roundRobin(processes, quantum = 2) {
  const queue = [];
  const remainingBurst = new Map(processes.map((p) => [p.id, p.burst]));
  const arrived = new Set();
  const sortedByArrival = [...processes].sort((a, b) => a.arrival - b.arrival);
  let time = 0;
  let i = 0;
  const gantt = [];
  const finishTime = new Map();

  // seed the queue with anything arriving at time 0
  while (i < sortedByArrival.length && sortedByArrival[i].arrival <= time) {
    queue.push(sortedByArrival[i]);
    arrived.add(sortedByArrival[i].id);
    i++;
  }

  while (queue.length) {
    const p = queue.shift();
    const remaining = remainingBurst.get(p.id);
    const run = Math.min(quantum, remaining);
    const start = time;
    const end = start + run;
    gantt.push({ id: p.id, start, end });
    time = end;
    remainingBurst.set(p.id, remaining - run);

    // enqueue anyone who has arrived by now (before re-adding current process)
    while (i < sortedByArrival.length && sortedByArrival[i].arrival <= time) {
      queue.push(sortedByArrival[i]);
      arrived.add(sortedByArrival[i].id);
      i++;
    }

    if (remainingBurst.get(p.id) > 0) {
      queue.push(p);
    } else {
      finishTime.set(p.id, time);
    }
  }

  const results = processes.map((p) => {
    const end = finishTime.get(p.id);
    const turnaround = end - p.arrival;
    const waiting = turnaround - p.burst;
    return { id: p.id, waiting, turnaround };
  });

  return { gantt, results };
}

export function runScheduler(algorithm, processes, quantum) {
  switch (algorithm) {
    case "fcfs":
      return fcfs(processes);
    case "sjf":
      return sjf(processes);
    case "rr":
      return roundRobin(processes, quantum || 2);
    default:
      throw new Error(`Unknown algorithm: ${algorithm}`);
  }
}
