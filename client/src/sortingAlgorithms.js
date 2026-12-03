// Each algorithm records its work as a list of "steps" instead of just sorting.
// The visualizer then replays those steps one by one to animate the sort.
//
// A step looks like:
//   { array: [...snapshot], active: [i, j], type: "compare" | "move" | "done",
//     comparisons: n, moves: n }

function makeRecorder(initial) {
  const arr = [...initial];
  const steps = [];
  let comparisons = 0;
  let moves = 0;

  const snap = (active, type) =>
    steps.push({ array: [...arr], active, type, comparisons, moves });

  return {
    arr,
    steps,
    compare(i, j) {
      comparisons++;
      snap([i, j], "compare");
    },
    swap(i, j) {
      [arr[i], arr[j]] = [arr[j], arr[i]];
      moves++;
      snap([i, j], "move");
    },
    write(i, value) {
      arr[i] = value;
      moves++;
      snap([i], "move");
    },
    finish() {
      snap([], "done");
      return { steps, comparisons, moves };
    },
  };
}

function bubbleSort(initial) {
  const r = makeRecorder(initial);
  const a = r.arr;
  for (let i = 0; i < a.length - 1; i++) {
    let swapped = false;
    for (let j = 0; j < a.length - 1 - i; j++) {
      r.compare(j, j + 1);
      if (a[j] > a[j + 1]) {
        r.swap(j, j + 1);
        swapped = true;
      }
    }
    if (!swapped) break; // already sorted, stop early
  }
  return r.finish();
}

function mergeSort(initial) {
  const r = makeRecorder(initial);
  const a = r.arr;

  function merge(lo, mid, hi) {
    const left = a.slice(lo, mid + 1);
    const right = a.slice(mid + 1, hi + 1);
    let i = 0;
    let j = 0;
    let k = lo;
    while (i < left.length && j < right.length) {
      r.compare(lo + i, mid + 1 + j);
      if (left[i] <= right[j]) r.write(k++, left[i++]);
      else r.write(k++, right[j++]);
    }
    while (i < left.length) r.write(k++, left[i++]);
    while (j < right.length) r.write(k++, right[j++]);
  }

  function sort(lo, hi) {
    if (lo >= hi) return;
    const mid = Math.floor((lo + hi) / 2);
    sort(lo, mid);
    sort(mid + 1, hi);
    merge(lo, mid, hi);
  }

  sort(0, a.length - 1);
  return r.finish();
}

function quickSort(initial) {
  const r = makeRecorder(initial);
  const a = r.arr;

  function partition(lo, hi) {
    const pivot = a[hi];
    let i = lo;
    for (let j = lo; j < hi; j++) {
      r.compare(j, hi);
      if (a[j] < pivot) {
        if (i !== j) r.swap(i, j);
        i++;
      }
    }
    if (i !== hi) r.swap(i, hi);
    return i;
  }

  function sort(lo, hi) {
    if (lo >= hi) return;
    const p = partition(lo, hi);
    sort(lo, p - 1);
    sort(p + 1, hi);
  }

  sort(0, a.length - 1);
  return r.finish();
}

export const ALGORITHMS = {
  bubble: { label: "Bubble Sort", run: bubbleSort, complexity: "O(n²)" },
  merge: { label: "Merge Sort", run: mergeSort, complexity: "O(n log n)" },
  quick: { label: "Quick Sort", run: quickSort, complexity: "O(n log n) average" },
};

export function randomArray(size) {
  return Array.from({ length: size }, () => Math.floor(Math.random() * 90) + 10);
}
