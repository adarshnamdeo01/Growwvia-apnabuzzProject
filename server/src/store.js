// Tiny JSON-file database. No external database is needed for a single cafe.
// Data is stored in server/data/db.json and saved after every change.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const DATA_FILE = path.join(DATA_DIR, 'db.json');

const COLLECTIONS = ['users', 'tables', 'categories', 'items', 'offers', 'orders', 'reservations'];
let db = null;
let timer = null;

function emptyDB() {
  const base = { cafe: null, counters: {} };
  for (const c of COLLECTIONS) base[c] = [];
  return base;
}

export function load() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  db = emptyDB();
  if (fs.existsSync(DATA_FILE)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
      for (const key of Object.keys(db)) if (parsed[key] !== undefined) db[key] = parsed[key];
    } catch (e) {
      console.error('Could not read db.json, starting with empty data:', e.message);
    }
  }
  return db;
}

export function resetDB() {
  db = emptyDB();
  return db;
}

export function data() {
  if (!db) load();
  return db;
}

function writeNow() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db, null, 2));
  fs.renameSync(tmp, DATA_FILE);
}

export function save() {
  if (!db) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    try { writeNow(); } catch (e) { console.error('Save failed:', e.message); }
  }, 40);
}

export function saveNow() {
  clearTimeout(timer);
  writeNow();
}

export const newId = () => randomUUID().replace(/-/g, '').slice(0, 24);
export const newToken = () => randomUUID().replace(/-/g, '') + randomUUID().replace(/-/g, '').slice(0, 10);

// Date key in Indian Standard Time, e.g. "2026-12-26". Token numbers are keyed by this,
// so every order gets token #1, #2, #3 ... each day and the count resets at midnight IST.
export function istDateKey(date = new Date()) {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(date);
}
