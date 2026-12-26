// MongoDB-backed application database.
// Local development can use Docker; hosted deployments use MONGODB_URI.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { MongoClient } from 'mongodb';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LEGACY_DATA_FILE = path.join(__dirname, '..', 'data', 'db.json');
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017';
const MONGODB_DB = process.env.MONGODB_DB || 'apnabuzz';
const STATE_ID = 'main';

const COLLECTIONS = ['users', 'tables', 'categories', 'items', 'offers', 'orders', 'reservations'];
let db = null;
let timer = null;
let client = null;
let stateCollection = null;

function emptyDB() {
  const base = { cafe: null, counters: {} };
  for (const c of COLLECTIONS) base[c] = [];
  return base;
}

export async function connect() {
  if (stateCollection) return stateCollection;
  client = new MongoClient(MONGODB_URI);
  await client.connect();
  stateCollection = client.db(MONGODB_DB).collection('app_state');
  return stateCollection;
}

export async function close() {
  if (client) await client.close();
  client = null;
  stateCollection = null;
}

export async function load() {
  const collection = await connect();
  db = emptyDB();
  const stored = await collection.findOne({ _id: STATE_ID });
  if (stored) {
    for (const key of Object.keys(db)) {
      if (stored[key] !== undefined) db[key] = stored[key];
    }
  } else if (fs.existsSync(LEGACY_DATA_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(LEGACY_DATA_FILE, 'utf8'));
      for (const key of Object.keys(db)) if (parsed[key] !== undefined) db[key] = parsed[key];
      await saveNow();
      console.log('[mongo] Migrated existing server/data/db.json into MongoDB.');
    } catch (e) {
      console.error('Could not migrate legacy db.json:', e.message);
    }
  }
  return db;
}

export function resetDB() {
  db = emptyDB();
  return db;
}

export function data() {
  if (!db) throw new Error('Database not initialized. Call load() before starting the server.');
  return db;
}

export async function writeNow() {
  if (!db) throw new Error('Database not initialized.');
  const collection = await connect();
  await collection.updateOne(
    { _id: STATE_ID },
    { $set: { ...db, updatedAt: new Date().toISOString() } },
    { upsert: true }
  );
}

export function save() {
  if (!db) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    writeNow().catch((e) => console.error('[mongo] Save failed:', e.message));
  }, 40);
}

export async function saveNow() {
  clearTimeout(timer);
  await writeNow();
}

export const newId = () => randomUUID().replace(/-/g, '').slice(0, 24);
export const newToken = () => randomUUID().replace(/-/g, '') + randomUUID().replace(/-/g, '').slice(0, 10);

// Date key in Indian Standard Time, e.g. "2026-12-26". Token numbers are keyed by this,
// so every order gets token #1, #2, #3 ... each day and the count resets at midnight IST.
export function istDateKey(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
