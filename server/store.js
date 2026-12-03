// All data the platform keeps (accounts, CPU-scheduling results, activity log) goes through here.
//
// Two backends with exactly the same methods:
//   * MongoDB  - used when MONGODB_URI is set (Atlas free tier or a local MongoDB).
//   * Local file - used otherwise: server/data/vlab-data.json. Needs no setup and survives restarts.
//
// Every method is async, ids are strings, and records are plain objects, so index.js does not care
// which backend it is talking to.

import crypto from "crypto";
import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";

const here = path.dirname(fileURLToPath(import.meta.url));

export const normEmail = (email) => String(email).trim().toLowerCase();

class DuplicateEmailError extends Error {
  constructor() {
    super("An account with that email already exists");
    this.code = "DUPLICATE_EMAIL";
  }
}

const newId = () => crypto.randomBytes(12).toString("hex");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// hide the password inside a connection string before it is printed
export const redactUri = (uri) => String(uri).replace(/\/\/([^:@/\s]+):([^@\s]*)@/, "//$1:***@");

// ------------------------------------------------------------------ local file backend

async function renameWithRetry(from, to) {
  // on Windows an antivirus scan can briefly lock the file, so try a few times
  for (let attempt = 0; ; attempt++) {
    try {
      await fs.rename(from, to);
      return;
    } catch (e) {
      if (attempt >= 4 || !["EPERM", "EBUSY", "EACCES"].includes(e.code)) throw e;
      await sleep(60 * (attempt + 1));
    }
  }
}

export async function createFileStore(file) {
  await fs.mkdir(path.dirname(file), { recursive: true });

  let data = { users: [], results: [], activity: [] };
  try {
    const parsed = JSON.parse(await fs.readFile(file, "utf8"));
    data = { users: [], results: [], activity: [], ...parsed };
  } catch (e) {
    if (e.code !== "ENOENT") {
      // unreadable or damaged: keep a copy so nothing is lost, then start with an empty file
      const backup = `${file}.corrupt-${Date.now()}`;
      await fs.rename(file, backup).catch(() => {});
      console.warn(`The data file could not be read (${e.message}). It was kept as ${backup} and a new one will be started.`);
    }
  }

  // writes are queued one at a time and go through a temp file, so a crash can never leave half a file
  let queue = Promise.resolve();
  const write = async () => {
    const tmp = `${file}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(data), "utf8");
    await renameWithRetry(tmp, file);
  };
  const save = () => {
    const job = queue.then(write);
    queue = job.catch(() => {});
    return job;
  };

  const adder = (list) => async (record) => {
    const stored = { id: newId(), ...record };
    data[list].push(stored);
    await save();
    return stored;
  };

  return {
    info: { kind: "file", description: `local file ${file} (set MONGODB_URI to use MongoDB)` },
    users: {
      async findByEmail(email) {
        return data.users.find((u) => u.email === normEmail(email)) || null;
      },
      async create({ name, email, passwordHash, role }) {
        const key = normEmail(email);
        if (data.users.some((u) => u.email === key)) throw new DuplicateEmailError(); // no await before push: atomic
        const user = { id: newId(), name, email: key, passwordHash, role, createdAt: new Date().toISOString() };
        data.users.push(user);
        await save();
        return user;
      },
    },
    results: {
      add: adder("results"),
      async forStudent(studentId) {
        return data.results.filter((r) => r.studentId === studentId);
      },
      async all() {
        return [...data.results];
      },
    },
    activity: {
      add: adder("activity"),
      async forStudent(studentId) {
        return data.activity.filter((a) => a.studentId === studentId);
      },
      async all() {
        return [...data.activity];
      },
    },
    async close() {
      await queue;
    },
  };
}

// ------------------------------------------------------------------ MongoDB backend

const LIST_LIMIT = 5000; // the dashboard shows the newest 5000 records

export async function createMongoStore({ uri, dbName = "vlab", driver } = {}) {
  let MongoClient;
  try {
    ({ MongoClient } = driver || (await import("mongodb")));
  } catch (e) {
    if (e.code === "ERR_MODULE_NOT_FOUND" || e.code === "MODULE_NOT_FOUND") {
      throw new Error("The 'mongodb' package is not installed. Open a terminal in the server folder and run: npm install");
    }
    throw e;
  }

  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
  try {
    await client.connect();
  } catch (e) {
    throw new Error(
      `Could not connect to MongoDB (${e.message}). Check MONGODB_URI, the database user's password, and, ` +
        "for Atlas, that your IP address is allowed under Network Access."
    );
  }

  const db = client.db(dbName);
  const users = db.collection("users");
  const results = db.collection("results");
  const activity = db.collection("activity");
  await users.createIndex({ email: 1 }, { unique: true });
  await results.createIndex({ studentId: 1, timestamp: 1 });
  await activity.createIndex({ studentId: 1, timestamp: 1 });

  const out = (doc) => {
    if (!doc) return null;
    const { _id, ...rest } = doc;
    return { id: String(_id), ...rest };
  };
  const adder = (col) => async (record) => {
    const doc = { ...record };
    const r = await col.insertOne(doc);
    return out({ _id: r.insertedId, ...record });
  };
  const forStudent = (col) => async (studentId) =>
    (await col.find({ studentId }).sort({ timestamp: 1 }).toArray()).map(out);
  const newest = (col) => async () =>
    (await col.find({}).sort({ timestamp: -1 }).limit(LIST_LIMIT).toArray()).reverse().map(out);

  return {
    info: { kind: "mongodb", description: `MongoDB, database "${dbName}" (${redactUri(uri)})` },
    users: {
      async findByEmail(email) {
        return out(await users.findOne({ email: normEmail(email) }));
      },
      async create({ name, email, passwordHash, role }) {
        const doc = { name, email: normEmail(email), passwordHash, role, createdAt: new Date().toISOString() };
        try {
          const r = await users.insertOne({ ...doc });
          return out({ _id: r.insertedId, ...doc });
        } catch (e) {
          if (e && e.code === 11000) throw new DuplicateEmailError();
          throw e;
        }
      },
    },
    results: { add: adder(results), forStudent: forStudent(results), all: newest(results) },
    activity: { add: adder(activity), forStudent: forStudent(activity), all: newest(activity) },
    async close() {
      await client.close();
    },
  };
}

// ------------------------------------------------------------------ choosing a backend

export async function createStore({ mongoUri = process.env.MONGODB_URI, dbName = process.env.MONGODB_DB || "vlab", dataFile = process.env.DATA_FILE, driver } = {}) {
  if (mongoUri && mongoUri.trim()) return createMongoStore({ uri: mongoUri.trim(), dbName, driver });
  return createFileStore(dataFile || path.join(here, "data", "vlab-data.json"));
}
