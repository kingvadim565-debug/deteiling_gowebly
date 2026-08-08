/* =========================================================
   Warstwa danych.

   Dwa tryby, wybierane automatycznie:
   • DATABASE_URL ustawiony  → PostgreSQL (Neon / Supabase) — produkcja na Vercelu
   • brak DATABASE_URL       → pliki JSON w data/ — praca lokalna

   Dzięki temu ten sam kod działa na komputerze bez żadnej bazy
   i na serwerze bezstanowym, gdzie zapis do plików nie przetrwa.
   ========================================================= */
'use strict';

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const F = {
  bookings: path.join(DATA_DIR, 'bookings.json'),
  settings: path.join(DATA_DIR, 'settings.json'),
  admin: path.join(DATA_DIR, 'admin.json'),
};

const URL_BAZY = process.env.DATABASE_URL || '';
const uzywaBazy = !!URL_BAZY;

// Środowiska bezstanowe (Vercel, Lambda) mają system plików tylko do odczytu.
// Tryb plikowy nie ma tam prawa działać — lepiej powiedzieć to wprost,
// niż pozwolić, by użytkownik był co chwilę wylogowywany.
const bezstanowe = !!(process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME);

function problemKonfiguracji() {
  if (bezstanowe && !uzywaBazy) {
    return 'Brak zmiennej DATABASE_URL. Na Vercelu dane muszą trafiać do bazy — '
         + 'zapis do plików jest tam niemożliwy, a konto administratora kasowałoby się '
         + 'przy każdym uśpieniu funkcji. Dodaj DATABASE_URL w ustawieniach projektu.';
  }
  return null;
}

/** Szybki test łączności — na potrzeby /api/health. */
async function sprawdzPolaczenie() {
  if (!uzywaBazy) return { ok: true, tryb: 'pliki' };
  try {
    await ensureSchema();
    await q('SELECT 1');
    return { ok: true, tryb: 'postgres' };
  } catch (e) {
    return { ok: false, tryb: 'postgres', blad: e.message };
  }
}

/* ---------------------------------------------------------
   Tryb plikowy
--------------------------------------------------------- */
function readJSON(file, fallback) {
  try { return JSON.parse(fs.readFileSync(file, 'utf8')); }
  catch { return fallback; }
}

function writeJSON(file, data) {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

/* ---------------------------------------------------------
   Tryb bazodanowy
--------------------------------------------------------- */
let pula = null;
function pool() {
  if (!pula) {
    const { Pool } = require('pg');
    pula = new Pool({
      connectionString: URL_BAZY,
      max: 2,                                   // środowisko bezstanowe — mało połączeń
      idleTimeoutMillis: 10_000,
      connectionTimeoutMillis: 12_000,
      ssl: { rejectUnauthorized: false },
    });
  }
  return pula;
}

const q = (sql, params) => pool().query(sql, params);

let schematGotowy = null;
function ensureSchema() {
  if (!uzywaBazy) return Promise.resolve();
  if (!schematGotowy) {
    schematGotowy = (async () => {
      await q(`CREATE TABLE IF NOT EXISTS bookings (
        id     text PRIMARY KEY,
        date   text NOT NULL,
        time   text NOT NULL,
        status text NOT NULL,
        data   jsonb NOT NULL
      )`);
      await q(`CREATE INDEX IF NOT EXISTS bookings_date_idx ON bookings (date)`);
      await q(`CREATE TABLE IF NOT EXISTS kv (
        klucz text PRIMARY KEY,
        wartosc jsonb NOT NULL
      )`);
    })().catch(err => { schematGotowy = null; throw err; });
  }
  return schematGotowy;
}

async function kvGet(klucz, fallback) {
  await ensureSchema();
  const r = await q('SELECT wartosc FROM kv WHERE klucz = $1', [klucz]);
  return r.rows.length ? r.rows[0].wartosc : fallback;
}

async function kvSet(klucz, wartosc) {
  await ensureSchema();
  await q(
    `INSERT INTO kv (klucz, wartosc) VALUES ($1, $2)
     ON CONFLICT (klucz) DO UPDATE SET wartosc = EXCLUDED.wartosc`,
    [klucz, JSON.stringify(wartosc)],
  );
}

/* ---------------------------------------------------------
   Publiczne API magazynu — zawsze asynchroniczne
--------------------------------------------------------- */

async function listBookings() {
  if (!uzywaBazy) return readJSON(F.bookings, []);
  await ensureSchema();
  const r = await q('SELECT data FROM bookings ORDER BY date, time');
  return r.rows.map(x => x.data);
}

async function saveBooking(b) {
  if (!uzywaBazy) {
    const all = readJSON(F.bookings, []);
    const i = all.findIndex(x => x.id === b.id);
    if (i === -1) all.push(b); else all[i] = b;
    writeJSON(F.bookings, all);
    return b;
  }
  await ensureSchema();
  await q(
    `INSERT INTO bookings (id, date, time, status, data) VALUES ($1, $2, $3, $4, $5)
     ON CONFLICT (id) DO UPDATE SET date = EXCLUDED.date, time = EXCLUDED.time,
       status = EXCLUDED.status, data = EXCLUDED.data`,
    [b.id, b.date, b.time, b.status, JSON.stringify(b)],
  );
  return b;
}

async function removeBooking(id) {
  if (!uzywaBazy) {
    const all = readJSON(F.bookings, []).filter(x => x.id !== id);
    writeJSON(F.bookings, all);
    return;
  }
  await ensureSchema();
  await q('DELETE FROM bookings WHERE id = $1', [id]);
}

async function getSettingsRaw() {
  if (!uzywaBazy) return readJSON(F.settings, null);
  return kvGet('settings', null);
}

async function setSettingsRaw(s) {
  if (!uzywaBazy) { writeJSON(F.settings, s); return s; }
  await kvSet('settings', s);
  return s;
}

async function getAdminRaw() {
  if (!uzywaBazy) return readJSON(F.admin, null);
  return kvGet('admin', null);
}

async function setAdminRaw(a) {
  if (!uzywaBazy) { writeJSON(F.admin, a); return a; }
  await kvSet('admin', a);
  return a;
}

module.exports = {
  uzywaBazy, bezstanowe,
  problemKonfiguracji, sprawdzPolaczenie,
  listBookings, saveBooking, removeBooking,
  getSettingsRaw, setSettingsRaw,
  getAdminRaw, setAdminRaw,
};
