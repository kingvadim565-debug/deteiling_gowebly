/* =========================================================
   DIAMENT | Mobile Detailing — serwer + API rezerwacji
   Czysty Node.js, bez zewnętrznych zależności.
   Uruchomienie:  node server.js      (lub: npm start)
   ========================================================= */
'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT = __dirname;
const DATA_DIR = path.join(ROOT, 'data');
const PORT = Number(process.env.PORT) || 3000;

// Strona pokazowa: rezerwacje są próbne i nie zapisujemy w nich danych osób.
// Dla prawdziwej firmy ustaw false i usuń informacje o pokazie z index.html.
const POKAZ = true;

const F = {
  bookings: path.join(DATA_DIR, 'bookings.json'),
  settings: path.join(DATA_DIR, 'settings.json'),
  admin: path.join(DATA_DIR, 'admin.json'),
};

/* ---------------------------------------------------------
   Domyślne dane
--------------------------------------------------------- */
const DEFAULT_SETTINGS = {
  company: {
    name: 'DIAMENT Mobile Detailing',
    phone: '601 666 113',
    email: 'diamentmobiledetailing@gmail.com',
  },
  slotStep: 30,        // co ile minut może zaczynać się wizyta
  bufferMin: 30,       // przerwa między wizytami (dojazd, rozpakowanie)
  leadTimeHours: 12,   // minimalne wyprzedzenie rezerwacji
  maxPerDay: 2,        // maksymalna liczba wizyt dziennie
  horizonDays: 45,     // jak daleko w przód można rezerwować
  blockedDates: [],    // ['2026-08-15']
  workDays: {
    mon: { enabled: true,  from: '08:00', to: '18:00' },
    tue: { enabled: true,  from: '08:00', to: '18:00' },
    wed: { enabled: true,  from: '08:00', to: '18:00' },
    thu: { enabled: true,  from: '08:00', to: '18:00' },
    fri: { enabled: true,  from: '08:00', to: '18:00' },
    sat: { enabled: true,  from: '09:00', to: '15:00' },
    sun: { enabled: false, from: '10:00', to: '14:00' },
  },
  // Dodatki doliczane do pakietu. priceInPackage pozwala dać inną cenę,
  // gdy dodatek idzie razem z konkretnym pakietem (np. skóra taniej do Diamentu).
  // includedIn: pakiety, które już to zawierają, więc strona nie proponuje dodatku.
  addons: [
    { id: 'wycieraczka', name: 'Niewidzialna wycieraczka',                 price: 50,  duration: 20, active: true, priceInPackage: {}, includedIn: ['blask', 'diament', 'sprzedaz'] },
    { id: 'felgi',       name: 'Mycie felg',                               price: 40,  duration: 20, active: true, priceInPackage: {}, includedIn: ['diament', 'sprzedaz'] },
    { id: 'rinseless',   name: 'Mycie z zewnątrz i woskowanie',            price: 80,  duration: 45, active: true, priceInPackage: {}, includedIn: ['blask', 'diament', 'sprzedaz'] },
    { id: 'skora',       name: 'Pranie tapicerki skórzanej',               price: 150, duration: 60, active: true, priceInPackage: { diament: 50 } },
  ],

  // Przypomnienia SMS przed wizytą
  reminders: {
    enabled: true,
    hoursBefore: 24,        // ile godzin przed wizytą przypominamy
    sendAtHour: 18,         // o której godzinie wysyłać (przy trybie automatycznym)
    provider: 'manual',     // 'manual' = jednym kliknięciem z telefonu, 'smsapi' = automat
    smsapiToken: '',
    smsapiSender: '',       // zatwierdzone pole nadawcy; puste = nadawca domyślny bramki
    template: 'Dzień dobry {imie}! Przypominamy o jutrzejszej wizycie: {usluga}, {data} o {godzina}. W razie zmian prosimy o telefon: {telefon}. {firma}',
    confirmTemplate: 'Dzień dobry {imie}! Potwierdzamy rezerwację: {usluga}, {data} o {godzina}. Do zobaczenia! {firma}',
  },

  // Cena 0 = „wycena indywidualna" (tak wyświetla się na stronie i w panelu).
  services: [
    { id: 'odswiezenie', name: 'Pakiet Odświeżenie',    desc: 'Wnętrze, plastiki i szyby.',             price: 200, duration: 120, active: true },
    { id: 'blask',       name: 'Pakiet Blask',          desc: 'Wnętrze i mycie z zewnątrz.',             price: 300, duration: 180, active: true },
    { id: 'diament',     name: 'Pakiet Diament',        desc: 'Wosk, pranie tapicerki, felgi i opony.',  price: 450, duration: 300, active: true },
    { id: 'sprzedaz',    name: 'Pakiet Szybka sprzedaż', desc: 'Pakiet Diament i sesja zdjęciowa auta.',  price: 0,   duration: 360, active: true },
  ],
};

const STATUSES = ['new', 'confirmed', 'done', 'cancelled'];

/* ---------------------------------------------------------
   Magazyn danych — pliki JSON lokalnie, PostgreSQL na produkcji.
   O wyborze decyduje obecność zmiennej DATABASE_URL (patrz lib/store.js).
--------------------------------------------------------- */
const store = require('./lib/store');

const getBookings = () => store.listBookings();
const saveBooking = (b) => store.saveBooking(b);
const removeBooking = (id) => store.removeBooking(id);

async function getSettings() {
  const s = (await store.getSettingsRaw()) || {};
  return { ...DEFAULT_SETTINGS, ...s, workDays: { ...DEFAULT_SETTINGS.workDays, ...(s.workDays || {}) } };
}
const setSettings = (s) => store.setSettingsRaw(s);

/** Konto administratora — tworzone przy pierwszym uruchomieniu. */
async function getAdmin() {
  let a = await store.getAdminRaw();
  if (!a || !a.passwordHash) {
    const pass = process.env.ADMIN_PASSWORD || 'diament2026';
    a = {
      passwordHash: hashPassword(pass),
      secret: crypto.randomBytes(32).toString('hex'),
      isDefaultPassword: !process.env.ADMIN_PASSWORD,
      createdAt: new Date().toISOString(),
    };
    await store.setAdminRaw(a);
    console.log('\n  ⚑ Utworzono konto administratora.');
    console.log('    Hasło: ' + pass + (process.env.ADMIN_PASSWORD ? ' (z ADMIN_PASSWORD)' : ' — ZMIEŃ JE W PANELU!'));
  }
  return a;
}
const setAdmin = (a) => store.setAdminRaw(a);

/* ---------------------------------------------------------
   Hasła i sesje
--------------------------------------------------------- */
function hashPassword(pass) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(pass), salt, 64).toString('hex');
  return `${salt}:${hash}`;
}

function verifyPassword(pass, stored) {
  if (typeof stored !== 'string' || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  const test = crypto.scryptSync(String(pass), salt, 64).toString('hex');
  const a = Buffer.from(hash, 'hex'), b = Buffer.from(test, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const SESSION_DAYS = 7;

async function makeToken() {
  const exp = Date.now() + SESSION_DAYS * 864e5;
  const payload = String(exp);
  const admin = await getAdmin();
  const sig = crypto.createHmac('sha256', admin.secret || '').update(payload).digest('hex');
  return `${payload}.${sig}`;
}

async function checkToken(token) {
  if (!token || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  const admin = await getAdmin();
  const expected = crypto.createHmac('sha256', admin.secret || '').update(payload).digest('hex');
  if (sig.length !== expected.length) return false;
  if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return false;
  return Number(payload) > Date.now();
}

function parseCookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach(part => {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  });
  return out;
}

const isAuthed = (req) => checkToken(parseCookies(req).diament_session);   // zwraca Promise

// Prosty limiter prób logowania (w pamięci)
const loginAttempts = new Map();
function tooManyAttempts(ip) {
  const rec = loginAttempts.get(ip);
  if (!rec) return false;
  if (Date.now() - rec.first > 15 * 60e3) { loginAttempts.delete(ip); return false; }
  return rec.count >= 8;
}
function noteAttempt(ip, ok) {
  if (ok) { loginAttempts.delete(ip); return; }
  const rec = loginAttempts.get(ip) || { count: 0, first: Date.now() };
  rec.count++;
  loginAttempts.set(ip, rec);
}

/* ---------------------------------------------------------
   Daty i godziny (bez zależności od stref czasowych)
--------------------------------------------------------- */
const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

const pad = (n) => String(n).padStart(2, '0');
const toISO = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fromISO = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
const toMin = (hhmm) => { const [h, m] = String(hhmm).split(':').map(Number); return h * 60 + (m || 0); };
const toHHMM = (min) => `${pad(Math.floor(min / 60))}:${pad(min % 60)}`;
const isISODate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(fromISO(s).getTime());
const isHHMM = (s) => /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

function serviceById(settings, id) {
  return settings.services.find(s => s.id === id) || null;
}

/** Dodatki wybrane przez klienta — z ceną zależną od pakietu. */
function resolveAddons(settings, ids, service) {
  const wybrane = String(ids || '').split(',').map(s => s.trim()).filter(Boolean);
  const out = [];
  for (const id of wybrane) {
    const a = (settings.addons || []).find(x => x.id === id && x.active !== false);
    if (!a || (a.includedIn || []).includes(service?.id)) continue;
    const nadpisana = a.priceInPackage && service ? a.priceInPackage[service.id] : undefined;
    out.push({
      id: a.id,
      name: a.name,
      price: nadpisana !== undefined ? Number(nadpisana) : Number(a.price) || 0,
      duration: Number(a.duration) || 0,
    });
  }
  return out;
}

const sumaCeny = (service, addons) =>
  (Number(service.price) || 0) + addons.reduce((s, a) => s + a.price, 0);

const sumaCzasu = (service, addons) =>
  (Number(service.duration) || 60) + addons.reduce((s, a) => s + a.duration, 0);

/** Podmienia {znaczniki} w treści wiadomości na dane rezerwacji. */
function renderTemplate(tpl, b, settings) {
  const d = fromISO(b.date);
  const dane = {
    imie: String(b.name || '').trim().split(/\s+/)[0] || '',
    klient: b.name || '',
    data: d.toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' }),
    dzien: d.toLocaleDateString('pl-PL', { weekday: 'long' }),
    godzina: b.time || '',
    usluga: b.serviceName || '',
    dodatki: (b.addons || []).map(a => a.name).join(', ') || 'brak',
    cena: Number(b.price) > 0 ? `${b.price} zł` : 'do ustalenia',
    czas: `${Math.floor((b.duration || 0) / 60)} h`,
    adres: b.address || '',
    kod: b.code || '',
    firma: settings.company?.name || '',
    telefon: settings.company?.phone || '',
  };
  return String(tpl || '').replace(/\{(\w+)\}/g, (m, k) => (k in dane ? String(dane[k]) : m));
}

/** Wysyłka przez bramkę SMSAPI (używana tylko gdy provider = 'smsapi'). */
async function sendSMS(settings, phone, message) {
  const r = settings.reminders || {};
  if (r.provider !== 'smsapi' || !r.smsapiToken) {
    throw new Error('Automatyczna wysyłka nie jest skonfigurowana.');
  }
  let numer = String(phone).replace(/\D/g, '');
  if (numer.length === 9) numer = '48' + numer;

  const body = new URLSearchParams({
    to: numer,
    message,
    format: 'json',
    encoding: 'utf-8',
  });
  if (r.smsapiSender) body.set('from', r.smsapiSender);

  const res = await fetch('https://api.smsapi.pl/sms.do', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${r.smsapiToken}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  });
  const dane = await res.json().catch(() => ({}));
  if (!res.ok || dane.error) {
    throw new Error(`Bramka SMS odrzuciła wysyłkę: ${dane.message || dane.error || res.status}`);
  }
  return dane;
}

/** Rezerwacje, do których należy wysłać przypomnienie. */
function doPrzypomnienia(settings, bookings, dataISO) {
  return bookings
    .filter(b => b.date === dataISO)
    .filter(b => b.status === 'new' || b.status === 'confirmed')
    .sort((a, b) => a.time.localeCompare(b.time))
    .map(b => ({
      id: b.id, code: b.code, name: b.name, phone: b.phone,
      date: b.date, time: b.time, serviceName: b.serviceName,
      reminderSentAt: b.reminderSentAt || null,
      message: renderTemplate(settings.reminders?.template, b, settings),
    }));
}

/** Zajęte przedziały danego dnia (z buforem). */
function busyRanges(bookings, date, bufferMin) {
  return bookings
    .filter(b => b.date === date && b.status !== 'cancelled')
    .map(b => {
      const start = toMin(b.time);
      return [start - bufferMin, start + (b.duration || 60) + bufferMin];
    });
}

/** Dni ustawowo wolne w Polsce: tych dat nie da się zarezerwować. */
function jestSwieto(date) {
  if (['01-01', '01-06', '05-01', '05-03', '08-15', '11-01', '11-11', '12-24', '12-25', '12-26'].includes(date.slice(5))) return true;
  const r = Number(date.slice(0, 4)), a = r % 19, b = Math.floor(r / 100), c = r % 100;
  const h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30;
  const l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7;
  const n = h + l - 7 * Math.floor((a + 11 * h + 22 * l) / 451) + 114;
  // niedziela wielkanocna + 1 = poniedziałek, + 60 = Boże Ciało
  return [1, 60].some(ile => toISO(new Date(r, Math.floor(n / 31) - 1, (n % 31) + 1 + ile)) === date);
}

/** Lista wolnych godzin dla daty i usługi. */
function slotsFor(date, service, settings, bookings) {
  if (!isISODate(date)) return [];
  const d = fromISO(date);
  const key = DAY_KEYS[d.getDay()];
  const wd = settings.workDays[key];
  if (!wd || !wd.enabled) return [];
  if ((settings.blockedDates || []).includes(date) || jestSwieto(date)) return [];

  const dayBookings = bookings.filter(b => b.date === date && b.status !== 'cancelled');
  if (dayBookings.length >= (settings.maxPerDay || 99)) return [];

  const open = toMin(wd.from), close = toMin(wd.to);
  const dur = service.duration || 120;
  const step = settings.slotStep || 30;
  const busy = busyRanges(bookings, date, settings.bufferMin || 0);

  const minStart = new Date(Date.now() + (settings.leadTimeHours || 0) * 36e5);
  const out = [];

  for (let t = open; t + dur <= close; t += step) {
    const when = new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(t / 60), t % 60);
    if (when < minStart) continue;
    const overlaps = busy.some(([bs, be]) => t < be && (t + dur) > bs);
    if (!overlaps) out.push(toHHMM(t));
  }
  return out;
}

/** Podgląd dostępności na kolejne dni (dla paska dat). */
function daysOverview(service, settings, bookings, days) {
  const out = [];
  const today = new Date();
  for (let i = 0; i < days; i++) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() + i);
    const date = toISO(d);
    out.push({ date, free: slotsFor(date, service, settings, bookings).length });
  }
  return out;
}

/* ---------------------------------------------------------
   Pomocnicze HTTP
--------------------------------------------------------- */
function send(res, status, body, headers = {}) {
  const data = typeof body === 'string' ? body : JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    ...headers,
  });
  res.end(data);
}

const ok = (res, body) => send(res, 200, body);
const bad = (res, msg, status = 400) => send(res, status, { error: msg });

function readBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', c => {
      raw += c;
      if (raw.length > 1e5) { reject(new Error('too_large')); req.destroy(); }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try { resolve(JSON.parse(raw)); } catch { reject(new Error('bad_json')); }
    });
    req.on('error', reject);
  });
}

const clean = (v, max = 200) => String(v == null ? '' : v).replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.txt': 'text/plain; charset=utf-8',
};

const BLOCKED = ['data', 'node_modules', '.git', 'server.js', 'package.json', 'package-lock.json'];

function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname).replace(/^\/+/, '');
  if (rel === '' || rel.endsWith('/')) rel += 'index.html';
  if (rel === 'admin') rel = 'admin/index.html';

  const first = rel.split('/')[0].toLowerCase();
  if (BLOCKED.includes(first) || rel.includes('..')) return send(res, 403, { error: 'forbidden' });

  const file = path.join(ROOT, rel);
  if (!file.startsWith(ROOT)) return send(res, 403, { error: 'forbidden' });

  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      // /admin bez ukośnika
      if (!path.extname(rel)) {
        const alt = path.join(ROOT, rel, 'index.html');
        if (alt.startsWith(ROOT) && fs.existsSync(alt)) {
          return fs.stat(alt, (e2, s2) => e2 ? send(res, 404, { error: 'not_found' }) : streamFile(req, res, alt, s2));
        }
      }
      return send(res, 404, { error: 'not_found' });
    }
    streamFile(req, res, file, st);
  });
}

function streamFile(req, res, file, st) {
  const ext = path.extname(file).toLowerCase();
  const lastMod = st.mtime.toUTCString();

  // Przeglądarka pyta „czy się zmieniło?" — jeśli nie, odsyłamy 304 (szybko i bez starych wersji).
  if (req.headers['if-modified-since'] === lastMod) {
    res.writeHead(304, { 'Cache-Control': 'no-cache', 'Last-Modified': lastMod });
    return res.end();
  }

  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Content-Length': st.size,
    'Cache-Control': 'no-cache',
    'Last-Modified': lastMod,
    'X-Content-Type-Options': 'nosniff',
  });
  if (req.method === 'HEAD') return res.end();
  fs.createReadStream(file).pipe(res);
}

/* ---------------------------------------------------------
   API
--------------------------------------------------------- */
function makeCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let s = '';
  for (let i = 0; i < 5; i++) s += chars[crypto.randomInt(chars.length)];
  return 'DM-' + s;
}

async function handleAPI(req, res, pathname, query) {
  const method = req.method;

  /* ---------- DIAGNOSTYKA ---------- */

  // Publiczny podgląd stanu wdrożenia — bez żadnych danych wrażliwych.
  // Pod tym adresem najszybciej sprawdzisz, czy serwer widzi bazę.
  if (pathname === '/api/health') {
    const polaczenie = await store.sprawdzPolaczenie();
    let kontoAdmina = null;
    try { kontoAdmina = !!(await store.getAdminRaw())?.passwordHash; } catch { kontoAdmina = null; }
    return ok(res, {
      magazyn: store.uzywaBazy ? 'postgres' : 'pliki',
      srodowiskoBezstanowe: store.bezstanowe,
      bazaDziala: polaczenie.ok,
      bladBazy: polaczenie.blad || null,
      kontoAdministratora: kontoAdmina,
      problem: store.problemKonfiguracji(),
    });
  }

  // Jeśli wdrożenie jest źle skonfigurowane, mówimy to wprost zamiast
  // pozwalać, by panel w kółko wyrzucał użytkownika na ekran logowania.
  const problem = store.problemKonfiguracji();
  if (problem) return send(res, 503, { error: problem, konfiguracja: true });

  const settings = await getSettings();

  /* ---------- PUBLICZNE ---------- */

  if (pathname === '/api/services' && method === 'GET') {
    return ok(res, {
      services: settings.services.filter(s => s.active !== false)
        .map(({ id, name, desc, price, duration }) => ({ id, name, desc, price, duration })),
      addons: (settings.addons || []).filter(a => a.active !== false)
        .map(({ id, name, price, duration, priceInPackage, includedIn }) => ({ id, name, price, duration, priceInPackage: priceInPackage || {}, includedIn: includedIn || [] })),
      company: settings.company,
      workDays: settings.workDays,
    });
  }

  if (pathname === '/api/days' && method === 'GET') {
    const service = serviceById(settings, query.get('service'));
    if (!service) return bad(res, 'Nieznana usługa.');
    const addons = resolveAddons(settings, query.get('addons'), service);
    const wariant = { ...service, duration: sumaCzasu(service, addons) };
    const days = Math.min(Number(query.get('days')) || settings.horizonDays, 90);
    return ok(res, { days: daysOverview(wariant, settings, await getBookings(), days) });
  }

  if (pathname === '/api/availability' && method === 'GET') {
    const service = serviceById(settings, query.get('service'));
    const date = query.get('date');
    if (!service) return bad(res, 'Nieznana usługa.');
    if (!isISODate(date)) return bad(res, 'Nieprawidłowa data.');
    const addons = resolveAddons(settings, query.get('addons'), service);
    const wariant = { ...service, duration: sumaCzasu(service, addons) };
    return ok(res, { date, duration: wariant.duration, slots: slotsFor(date, wariant, settings, await getBookings()) });
  }

  if (pathname === '/api/bookings' && method === 'POST') {
    const body = await readBody(req);
    const service = serviceById(settings, body.service);
    if (!service) return bad(res, 'Wybierz usługę.');

    const date = clean(body.date, 10), time = clean(body.time, 5);
    if (!isISODate(date)) return bad(res, 'Nieprawidłowa data.');
    if (!isHHMM(time)) return bad(res, 'Nieprawidłowa godzina.');

    const name = clean(body.name, 80);
    const phone = clean(body.phone, 24);
    if (name.length < 2) return bad(res, 'Podaj imię.');
    if (phone.replace(/\D/g, '').length < 9) return bad(res, 'Podaj poprawny numer telefonu.');

    const addons = resolveAddons(settings, Array.isArray(body.addons) ? body.addons.join(',') : body.addons, service);
    const wariant = { ...service, duration: sumaCzasu(service, addons) };

    const bookings = await getBookings();
    if (!slotsFor(date, wariant, settings, bookings).includes(time)) {
      return bad(res, 'Ten termin został właśnie zajęty. Wybierz inny.', 409);
    }

    const booking = {
      id: crypto.randomUUID(),
      code: makeCode(),
      service: service.id,
      serviceName: service.name,
      addons,
      basePrice: Number(service.price) || 0,
      price: sumaCeny(service, addons),
      duration: wariant.duration,
      date, time,
      name, phone,
      email: clean(body.email, 120),
      car: clean(body.car, 80),
      address: clean(body.address, 160),
      notes: clean(body.notes, 600),
      status: 'new',
      adminNotes: '',
      reminderSentAt: null,
      createdAt: new Date().toISOString(),
    };
    if (POKAZ) Object.assign(booking, { name: 'Klient próbny', phone: '000 000 000', email: '', car: '', address: '', notes: '' });

    await saveBooking(booking);
    console.log(`  ✚ Nowa rezerwacja ${booking.code}: ${booking.name}, ${booking.date} ${booking.time} — ${service.name}`
      + (addons.length ? ` + ${addons.map(a => a.name).join(', ')}` : ''));

    return ok(res, {
      booking: {
        code: booking.code, date: booking.date, time: booking.time,
        serviceName: booking.serviceName, addons: booking.addons,
        price: booking.price, duration: booking.duration,
      },
    });
  }

  /* ---------- CRON (Vercel) ---------- */

  // Wywoływane przez harmonogram Vercela raz dziennie. Chronione sekretem,
  // żeby nikt z zewnątrz nie mógł wywołać wysyłki SMS-ów.
  if (pathname === '/api/cron/reminders') {
    const sekret = process.env.CRON_SECRET || '';
    const naglowek = req.headers.authorization || '';
    const zQuery = query.get('key') || '';
    if (sekret && naglowek !== `Bearer ${sekret}` && zQuery !== sekret) {
      return bad(res, 'Brak uprawnień.', 401);
    }
    const wynik = await przebiegPrzypomnien(true);
    console.log('  ⏰ Cron przypomnień:', JSON.stringify(wynik));
    return ok(res, wynik);
  }

  /* ---------- LOGOWANIE ---------- */

  if (pathname === '/api/admin/login' && method === 'POST') {
    const ip = req.socket.remoteAddress || 'ip';
    if (tooManyAttempts(ip)) return bad(res, 'Zbyt wiele prób. Spróbuj za 15 minut.', 429);
    const body = await readBody(req);
    const good = verifyPassword(body.password || '', (await getAdmin()).passwordHash);
    noteAttempt(ip, good);
    if (!good) return bad(res, 'Nieprawidłowe hasło.', 401);
    return send(res, 200, { ok: true, isDefaultPassword: !!(await getAdmin()).isDefaultPassword }, {
      'Set-Cookie': `diament_session=${await makeToken()}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_DAYS * 86400}`,
    });
  }

  if (pathname === '/api/admin/logout' && method === 'POST') {
    return send(res, 200, { ok: true }, { 'Set-Cookie': 'diament_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
  }

  if (pathname === '/api/admin/me' && method === 'GET') {
    return ok(res, { authed: await isAuthed(req), isDefaultPassword: !!(await getAdmin()).isDefaultPassword });
  }

  /* ---------- STREFA CHRONIONA ---------- */

  if (pathname.startsWith('/api/admin/')) {
    if (!(await isAuthed(req))) return bad(res, 'Wymagane logowanie.', 401);

    if (pathname === '/api/admin/bookings' && method === 'GET') {
      const status = query.get('status');
      const q = (query.get('q') || '').toLowerCase();
      const from = query.get('from'), to = query.get('to');
      let list = await getBookings();
      if (status && status !== 'all') list = list.filter(b => b.status === status);
      if (from) list = list.filter(b => b.date >= from);
      if (to) list = list.filter(b => b.date <= to);
      if (q) list = list.filter(b =>
        [b.name, b.phone, b.car, b.code, b.serviceName, b.address].join(' ').toLowerCase().includes(q));
      list.sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
      return ok(res, { bookings: list });
    }

    const m = pathname.match(/^\/api\/admin\/bookings\/([\w-]+)$/);
    if (m) {
      const bookings = await getBookings();
      const rezerwacja = bookings.find(x => x.id === m[1]);
      if (!rezerwacja) return bad(res, 'Nie znaleziono rezerwacji.', 404);

      if (method === 'PATCH') {
        const body = await readBody(req);
        const b = rezerwacja;
        if (body.status !== undefined) {
          if (!STATUSES.includes(body.status)) return bad(res, 'Nieprawidłowy status.');
          b.status = body.status;
        }
        if (body.adminNotes !== undefined) b.adminNotes = clean(body.adminNotes, 600);
        if (body.date !== undefined) {
          if (!isISODate(body.date)) return bad(res, 'Nieprawidłowa data.');
          b.date = body.date;
        }
        if (body.time !== undefined) {
          if (!isHHMM(body.time)) return bad(res, 'Nieprawidłowa godzina.');
          b.time = body.time;
        }
        if (body.price !== undefined) b.price = Math.max(0, Number(body.price) || 0);
        b.updatedAt = new Date().toISOString();
        await saveBooking(b);
        return ok(res, { booking: b });
      }

      if (method === 'DELETE') {
        await removeBooking(rezerwacja.id);
        return ok(res, { ok: true });
      }
    }

    if (pathname === '/api/admin/bookings' && method === 'POST') {
      // Rezerwacja dodana ręcznie przez panel (np. telefonicznie) — bez sprawdzania dostępności.
      const body = await readBody(req);
      const service = serviceById(settings, body.service);
      if (!isISODate(clean(body.date, 10))) return bad(res, 'Nieprawidłowa data.');
      if (!isHHMM(clean(body.time, 5))) return bad(res, 'Nieprawidłowa godzina.');
      const booking = {
        id: crypto.randomUUID(),
        code: makeCode(),
        service: service ? service.id : 'custom',
        serviceName: service ? service.name : clean(body.serviceName || 'Usługa własna', 80),
        price: Number(body.price) || (service ? service.price : 0),
        duration: Number(body.duration) || (service ? service.duration : 120),
        date: clean(body.date, 10),
        time: clean(body.time, 5),
        name: clean(body.name, 80) || 'Bez nazwy',
        phone: clean(body.phone, 24),
        email: clean(body.email, 120),
        car: clean(body.car, 80),
        address: clean(body.address, 160),
        notes: clean(body.notes, 600),
        status: 'confirmed',
        adminNotes: 'Dodane ręcznie',
        createdAt: new Date().toISOString(),
      };
      await saveBooking(booking);
      return ok(res, { booking });
    }

    if (pathname === '/api/admin/stats' && method === 'GET') {
      const bookings = await getBookings();
      const today = toISO(new Date());
      const month = today.slice(0, 7);
      const active = bookings.filter(b => b.status !== 'cancelled');
      return ok(res, {
        stats: {
          newCount: bookings.filter(b => b.status === 'new').length,
          today: active.filter(b => b.date === today).length,
          upcoming: active.filter(b => b.date >= today).length,
          monthCount: active.filter(b => b.date.startsWith(month)).length,
          monthRevenue: bookings.filter(b => b.status === 'done' && b.date.startsWith(month))
            .reduce((s, b) => s + (Number(b.price) || 0), 0),
          totalRevenue: bookings.filter(b => b.status === 'done')
            .reduce((s, b) => s + (Number(b.price) || 0), 0),
        },
      });
    }

    /* ---------- PRZYPOMNIENIA ---------- */

    if (pathname === '/api/admin/reminders' && method === 'GET') {
      // domyślnie: wizyty jutrzejsze
      const godzin = Number(settings.reminders?.hoursBefore) || 24;
      const cel = new Date(Date.now() + godzin * 36e5);
      const data = isISODate(query.get('date')) ? query.get('date') : toISO(cel);
      return ok(res, {
        date: data,
        provider: settings.reminders?.provider || 'manual',
        enabled: settings.reminders?.enabled !== false,
        items: doPrzypomnienia(settings, await getBookings(), data),
      });
    }

    const mr = pathname.match(/^\/api\/admin\/reminders\/([\w-]+)\/(sent|send)$/);
    if (mr && method === 'POST') {
      const bookings = await getBookings();
      const i = bookings.findIndex(b => b.id === mr[1]);
      if (i === -1) return bad(res, 'Nie znaleziono rezerwacji.', 404);
      const b = bookings[i];

      if (mr[2] === 'send') {
        // wysyłka przez bramkę
        try {
          await sendSMS(settings, b.phone, renderTemplate(settings.reminders?.template, b, settings));
        } catch (e) {
          return bad(res, e.message, 502);
        }
      }
      b.reminderSentAt = new Date().toISOString();
      await saveBooking(b);
      return ok(res, { booking: b });
    }

    if (pathname === '/api/admin/reminders/preview' && method === 'POST') {
      const body = await readBody(req);
      const przyklad = {
        name: 'Jan Kowalski', date: toISO(new Date(Date.now() + 864e5)), time: '10:30',
        serviceName: 'Pakiet Diament', addons: [{ name: 'Mycie felg' }],
        price: 490, duration: 320, address: 'Rynek 1, Mogilno', code: 'DM-ABC12',
      };
      return ok(res, { text: renderTemplate(body.template, przyklad, settings) });
    }

    if (pathname === '/api/admin/settings') {
      if (method === 'GET') return ok(res, { settings });
      if (method === 'PUT') {
        const body = await readBody(req);
        const next = { ...settings };

        if (Array.isArray(body.services)) {
          next.services = body.services.slice(0, 30).map(s => ({
            id: clean(s.id, 40).toLowerCase().replace(/[^a-z0-9-]/g, '') || crypto.randomUUID().slice(0, 8),
            name: clean(s.name, 80) || 'Usługa',
            desc: clean(s.desc, 200),
            price: Math.max(0, Number(s.price) || 0),
            duration: Math.min(1440, Math.max(15, Number(s.duration) || 120)),
            active: s.active !== false,
          }));
        }
        if (Array.isArray(body.addons)) {
          next.addons = body.addons.slice(0, 30).map(a => ({
            id: clean(a.id, 40).toLowerCase().replace(/[^a-z0-9-]/g, '') || crypto.randomUUID().slice(0, 8),
            name: clean(a.name, 80) || 'Dodatek',
            price: Math.max(0, Number(a.price) || 0),
            duration: Math.min(600, Math.max(0, Number(a.duration) || 0)),
            active: a.active !== false,
            priceInPackage: (() => {
              const src = a.priceInPackage && typeof a.priceInPackage === 'object' ? a.priceInPackage : {};
              const out = {};
              for (const [k, v] of Object.entries(src).slice(0, 10)) {
                const id = clean(k, 40).toLowerCase().replace(/[^a-z0-9-]/g, '');
                if (id) out[id] = Math.max(0, Number(v) || 0);
              }
              return out;
            })(),
            includedIn: (settings.addons || []).find(x => x.id === a.id)?.includedIn || [],
          }));
        }

        if (body.reminders && typeof body.reminders === 'object') {
          const r = body.reminders;
          const stare = settings.reminders || {};
          next.reminders = {
            enabled: r.enabled !== undefined ? !!r.enabled : stare.enabled !== false,
            hoursBefore: Math.min(168, Math.max(1, Number(r.hoursBefore) || stare.hoursBefore || 24)),
            sendAtHour: Math.min(23, Math.max(0, Number(r.sendAtHour ?? stare.sendAtHour ?? 18))),
            provider: ['manual', 'smsapi'].includes(r.provider) ? r.provider : (stare.provider || 'manual'),
            smsapiToken: r.smsapiToken !== undefined ? clean(r.smsapiToken, 200) : (stare.smsapiToken || ''),
            smsapiSender: r.smsapiSender !== undefined ? clean(r.smsapiSender, 32) : (stare.smsapiSender || ''),
            template: r.template !== undefined ? clean(r.template, 600) : (stare.template || ''),
            confirmTemplate: r.confirmTemplate !== undefined ? clean(r.confirmTemplate, 600) : (stare.confirmTemplate || ''),
          };
        }

        if (body.workDays && typeof body.workDays === 'object') {
          const wd = {};
          for (const k of DAY_KEYS) {
            const src = body.workDays[k] || settings.workDays[k];
            wd[k] = {
              enabled: !!src.enabled,
              from: isHHMM(src.from) ? src.from : '08:00',
              to: isHHMM(src.to) ? src.to : '18:00',
            };
          }
          next.workDays = wd;
        }
        if (Array.isArray(body.blockedDates)) {
          next.blockedDates = [...new Set(body.blockedDates.filter(isISODate))].sort();
        }
        if (body.company && typeof body.company === 'object') {
          next.company = {
            name: clean(body.company.name, 80) || settings.company.name,
            phone: clean(body.company.phone, 30) || settings.company.phone,
            email: clean(body.company.email, 120) || settings.company.email,
          };
        }
        const nums = { slotStep: [15, 120], bufferMin: [0, 240], leadTimeHours: [0, 168], maxPerDay: [1, 20], horizonDays: [7, 90] };
        for (const [key, [min, max]] of Object.entries(nums)) {
          if (body[key] !== undefined) next[key] = Math.min(max, Math.max(min, Number(body[key]) || min));
        }
        await setSettings(next);
        return ok(res, { settings: next });
      }
    }

    if (pathname === '/api/admin/password' && method === 'POST') {
      const body = await readBody(req);
      const admin = await getAdmin();
      if (!verifyPassword(body.current || '', admin.passwordHash)) return bad(res, 'Aktualne hasło jest nieprawidłowe.', 401);
      const next = String(body.next || '');
      if (next.length < 8) return bad(res, 'Nowe hasło musi mieć co najmniej 8 znaków.');
      admin.passwordHash = hashPassword(next);
      admin.isDefaultPassword = false;
      await setAdmin(admin);
      return ok(res, { ok: true });
    }

    if (pathname === '/api/admin/export' && method === 'GET') {
      const rows = [['Kod', 'Data', 'Godzina', 'Usługa', 'Cena', 'Status', 'Imię', 'Telefon', 'E-mail', 'Auto', 'Adres', 'Uwagi']];
      for (const b of await getBookings()) {
        rows.push([b.code, b.date, b.time, b.serviceName, b.price, b.status, b.name, b.phone, b.email, b.car, b.address, (b.notes || '').replace(/\s+/g, ' ')]);
      }
      const csv = '﻿' + rows.map(r => r.map(c => `"${String(c ?? '').replace(/"/g, '""')}"`).join(';')).join('\r\n');
      return send(res, 200, csv, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="rezerwacje-${toISO(new Date())}.csv"`,
      });
    }
  }

  return bad(res, 'Nieznany endpoint.', 404);
}

/* ---------------------------------------------------------
   Obsługa żądań — wspólna dla serwera lokalnego i dla Vercela
--------------------------------------------------------- */
async function handleRequest(req, res) {
  const parsed = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = parsed.pathname;

  try {
    if (pathname.startsWith('/api/')) {
      return await handleAPI(req, res, pathname, parsed.searchParams);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return bad(res, 'Method not allowed', 405);
    return serveStatic(req, res, pathname);
  } catch (err) {
    if (err && err.message === 'bad_json') return bad(res, 'Nieprawidłowe dane.');
    if (err && err.message === 'too_large') return bad(res, 'Zbyt duże żądanie.', 413);
    console.error('Błąd serwera:', err);
    return bad(res, 'Błąd serwera.', 500);
  }
}

const server = http.createServer(handleRequest);

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.log(`\n  ⚑ Port ${PORT} jest już zajęty.\n`);
    console.log('    Najczęstsza przyczyna: serwer już działa w innym oknie terminala.');
    console.log(`    Sprawdź, czy strona nie jest po prostu gotowa: http://localhost:${PORT}/\n`);
    console.log('    Jeśli chcesz zatrzymać poprzedni serwer, wklej w PowerShell:');
    console.log(`      Get-NetTCPConnection -LocalPort ${PORT} -State Listen | Select-Object -ExpandProperty OwningProcess | ForEach-Object { Stop-Process -Id $_ -Force }\n`);
    console.log('    Albo uruchom ten na innym porcie:');
    console.log(`      $env:PORT=3001; npm run dev\n`);
  } else {
    console.error('\n  ⚑ Nie udało się uruchomić serwera:', err.message, '\n');
  }
  process.exit(1);
});

/* ---------------------------------------------------------
   Automatyczne przypomnienia (tylko przy provider = 'smsapi')
   Sprawdzamy co 15 minut; wysyłamy raz dziennie, po ustawionej godzinie.
--------------------------------------------------------- */
let ostatniPrzebieg = '';

/**
 * @param {boolean} wymuszone – true przy wywołaniu z Vercel Cron:
 *   pomijamy sprawdzanie godziny i blokadę „raz dziennie", bo o porze
 *   decyduje harmonogram po stronie Vercela.
 */
async function przebiegPrzypomnien(wymuszone = false) {
  const settings = await getSettings();
  const r = settings.reminders || {};
  if (!r.enabled) return { pominiete: 'przypomnienia wyłączone' };
  if (r.provider !== 'smsapi' || !r.smsapiToken) return { pominiete: 'tryb ręczny — brak automatycznej wysyłki' };

  const teraz = new Date();
  const znacznik = toISO(teraz);
  if (!wymuszone) {
    if (teraz.getHours() < (r.sendAtHour ?? 18)) return { pominiete: 'za wcześnie' };
    if (ostatniPrzebieg === znacznik) return { pominiete: 'dziś już wysłano' };
  }

  const cel = toISO(new Date(Date.now() + (r.hoursBefore || 24) * 36e5));
  const bookings = await getBookings();
  const doWyslania = bookings.filter(b =>
    b.date === cel && !b.reminderSentAt && (b.status === 'new' || b.status === 'confirmed'));

  let wyslane = 0;
  const bledy = [];

  if (!doWyslania.length) { ostatniPrzebieg = znacznik; return { date: cel, wyslane: 0, bledy }; }

  for (const b of doWyslania) {
    try {
      await sendSMS(settings, b.phone, renderTemplate(r.template, b, settings));
      b.reminderSentAt = new Date().toISOString();
      await saveBooking(b);
      wyslane++;
      console.log(`  ✉ Przypomnienie wysłane: ${b.code} → ${b.phone}`);
    } catch (e) {
      bledy.push(`${b.code}: ${e.message}`);
      console.error(`  ⚑ Nie udało się wysłać przypomnienia ${b.code}: ${e.message}`);
    }
  }
  ostatniPrzebieg = znacznik;
  return { date: cel, wyslane, bledy };
}

/* ---------------------------------------------------------
   Uruchomienie

   • lokalnie / na VPS (`npm start`) — pełny serwer HTTP, który serwuje
     też pliki statyczne, plus pętla przypomnień co 15 minut,
   • na Vercelu — plik jest tylko importowany przez api/index.js,
     serwer się nie uruchamia, a przypomnienia odpala Vercel Cron.
--------------------------------------------------------- */
if (require.main === module) {
  setInterval(() => { przebiegPrzypomnien().catch(() => {}); }, 15 * 60e3);

  server.listen(PORT, () => {
    console.log('\n  ◆ DIAMENT Mobile Detailing');
    console.log(`    Strona:  http://localhost:${PORT}/`);
    console.log(`    Panel:   http://localhost:${PORT}/admin/`);
    console.log(`    Dane:    ${store.uzywaBazy ? 'PostgreSQL (DATABASE_URL)' : 'pliki w data/'}`);
    console.log('    Zatrzymanie: Ctrl+C\n');
  });
}

module.exports = { handleRequest, handleAPI, przebiegPrzypomnien };
