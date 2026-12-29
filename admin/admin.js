/* =========================================================
   GoWebly Detailing — panel administracyjny
   ========================================================= */
(() => {
  'use strict';

  const $  = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => [...c.querySelectorAll(s)];

  const STATUS_PL = { new: 'Nowa', confirmed: 'Potwierdzona', done: 'Zakończona', cancelled: 'Anulowana' };
  const DAY_KEYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  const DAY_PL = { mon: 'Poniedziałek', tue: 'Wtorek', wed: 'Środa', thu: 'Czwartek', fri: 'Piątek', sat: 'Sobota', sun: 'Niedziela' };

  const state = {
    bookings: [],
    settings: null,
    stats: null,
    filter: { status: 'all', q: '' },
    calDate: new Date(),
    calSelected: null,
    view: 'today',
  };

  /* ---------------------------------------------------------
     Narzędzia
  --------------------------------------------------------- */
  const pad = n => String(n).padStart(2, '0');
  const toISO = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const fromISO = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const todayISO = () => toISO(new Date());
  // cena 0 = usługa jeszcze niewyceniona (np. pakiet „Szybka sprzedaż")
  const fmtPrice = n => Number(n) > 0
    ? new Intl.NumberFormat('pl-PL').format(Number(n)) + ' zł'
    : 'do wyceny';
  const fmtDur = min => { const h = Math.floor(min / 60), m = min % 60; return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`; };
  const fmtDate = iso => fromISO(iso).toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' });
  const telHref = p => 'tel:' + String(p || '').replace(/[^\d+]/g, '');
  const waHref = p => {
    let d = String(p || '').replace(/\D/g, '');
    if (d.length === 9) d = '48' + d;
    return 'https://wa.me/' + d;
  };

  /** Nazwa → identyfikator (bez polskich znaków). */
  const slug = (s) => String(s).toLowerCase().normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '').slice(0, 30);

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  let toastTimer;
  function toast(msg, isError) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.toggle('is-err', !!isError);
    t.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('is-on'), 3200);
  }

  async function api(path, options = {}) {
    const res = await fetch(path, {
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      ...options,
    });
    if (res.status === 401 && !path.endsWith('/login')) { showLogin(); throw new Error('Sesja wygasła.'); }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Błąd połączenia.');
    return data;
  }

  /* ---------------------------------------------------------
     Logowanie
  --------------------------------------------------------- */
  function showLogin() {
    $('#loginView').hidden = false;
    $('#appView').hidden = true;
    document.body.classList.remove('is-loading');
    setTimeout(() => $('#pass').focus(), 60);
  }

  async function showApp() {
    $('#loginView').hidden = true;
    $('#appView').hidden = false;
    document.body.classList.remove('is-loading');
    await loadAll();
  }

  $('#loginForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = $('#loginBtn');
    btn.disabled = true;
    btn.textContent = 'Logowanie…';
    $('#loginError').textContent = '';
    try {
      const r = await api('/api/admin/login', { method: 'POST', body: JSON.stringify({ password: $('#pass').value }) });
      $('#pass').value = '';
      $('#passBanner').hidden = !r.isDefaultPassword;
      await showApp();
    } catch (err) {
      $('#loginError').textContent = err.message;
    } finally {
      btn.disabled = false;
      btn.textContent = 'Zaloguj';
    }
  });

  async function logout() {
    await api('/api/admin/logout', { method: 'POST' }).catch(() => {});
    showLogin();
  }
  $('#logoutBtn').addEventListener('click', logout);
  $('#logoutBtn2').addEventListener('click', logout);

  /* ---------------------------------------------------------
     Wczytywanie danych
  --------------------------------------------------------- */
  async function loadAll() {
    try {
      const [b, s, st] = await Promise.all([
        api('/api/admin/bookings'),
        api('/api/admin/settings'),
        api('/api/admin/stats'),
      ]);
      state.bookings = b.bookings;
      state.settings = s.settings;
      state.stats = st.stats;
      renderAll();
    } catch (err) {
      toast(err.message, true);
    }
  }

  function renderAll() {
    renderToday();
    renderList();
    renderCalendar();
    renderServices();
    renderSettings();
  }

  $('#refreshBtn').addEventListener('click', async () => {
    await loadAll();
    toast('Odświeżono');
  });

  /* ---------------------------------------------------------
     Nawigacja
  --------------------------------------------------------- */
  function go(view) {
    state.view = view;
    $$('.view').forEach(v => v.classList.toggle('is-active', v.dataset.view === view));
    $$('.tab').forEach(t => t.classList.toggle('is-active', t.dataset.go === view));
    scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }
  $$('.tab').forEach(t => t.addEventListener('click', () => go(t.dataset.go)));
  $('#goChangePass').addEventListener('click', () => { go('settings'); $('#curPass').focus(); });

  /* ---------------------------------------------------------
     Kafelek rezerwacji
  --------------------------------------------------------- */
  function bookingCard(b, opts = {}) {
    const card = el('button', 'bk' + (b.status === 'cancelled' ? ' is-cancelled' : ''));
    card.type = 'button';

    const when = el('div', 'bk-when');
    const d = fromISO(b.date);
    if (opts.showDate !== false) {
      when.append(
        el('b', null, String(d.getDate())),
        el('small', null, d.toLocaleDateString('pl-PL', { month: 'short' }).replace('.', '')),
      );
    }
    when.append(el('i', null, b.time));

    const main = el('div', 'bk-main');
    main.append(
      el('div', 'bk-name', b.name),
      el('div', 'bk-meta', [b.serviceName, b.car, b.phone].filter(Boolean).join(' · ')),
    );

    const side = el('div', 'bk-side');
    side.append(
      el('span', 'status status-' + b.status, STATUS_PL[b.status] || b.status),
      el('span', 'bk-price', fmtPrice(b.price)),
    );

    card.append(when, main, side);
    card.addEventListener('click', () => openSheet(b.id));
    return card;
  }

  function fillList(node, items, emptyMsg, opts) {
    node.innerHTML = '';
    if (!items.length) { node.append(el('p', 'empty', emptyMsg)); return; }
    items.forEach(b => node.append(bookingCard(b, opts)));
  }

  /* ---------------------------------------------------------
     Widok: DZIŚ
  --------------------------------------------------------- */
  function renderToday() {
    const s = state.stats || {};
    $('#todayDate').textContent = new Date().toLocaleDateString('pl-PL', { day: 'numeric', month: 'long' });

    const stats = [
      ['Nowe', s.newCount, true],
      ['Dziś', s.today],
      ['Nadchodzące', s.upcoming],
      ['Przychód / mies.', s.monthRevenue ? fmtPrice(s.monthRevenue) : '0 zł'],
    ];
    const box = $('#stats');
    box.innerHTML = '';
    stats.forEach(([lab, val, accent]) => {
      const card = el('div', 'stat' + (accent && val ? ' stat-accent' : ''));
      card.append(el('div', 'stat-val', String(val ?? 0)), el('div', 'stat-lab', lab));
      box.append(card);
    });

    const t = todayISO();
    fillList($('#todayList'), state.bookings.filter(b => b.date === t && b.status !== 'cancelled'),
      'Dziś nie ma zaplanowanych wizyt.', { showDate: false });

    const news = state.bookings.filter(b => b.status === 'new');
    $('#newCount').textContent = news.length;
    fillList($('#newList'), news, 'Brak nowych zgłoszeń.');

    renderReminders();
  }

  /* ---------------------------------------------------------
     Przypomnienia o jutrzejszych wizytach
  --------------------------------------------------------- */
  async function renderReminders() {
    const box = $('#remList');
    const info = $('#remInfo');
    try {
      const r = await api('/api/admin/reminders');
      state.reminders = r;
      $('#remCount').textContent = r.items.filter(i => !i.reminderSentAt).length;

      const dzien = fmtDate(r.date);
      info.textContent = r.enabled
        ? (r.provider === 'smsapi'
            ? `Wysyłka automatyczna przez bramkę SMS — wizyty na ${dzien}.`
            : `Wizyty na ${dzien}. Kliknij „Wyślij SMS", treść wpisze się sama w aplikacji wiadomości.`)
        : 'Przypomnienia są wyłączone w ustawieniach.';

      box.innerHTML = '';
      if (!r.items.length) {
        box.append(el('p', 'empty', 'Na ten dzień nie ma umówionych wizyt.'));
        return;
      }
      r.items.forEach(i => box.append(reminderCard(i, r.provider)));
    } catch (err) {
      box.innerHTML = '';
      box.append(el('p', 'empty', 'Nie udało się pobrać przypomnień.'));
    }
  }

  function reminderCard(item, provider) {
    const card = el('div', 'rem' + (item.reminderSentAt ? ' is-sent' : ''));

    const head = el('div', 'rem-head');
    const kto = el('div', 'rem-who');
    kto.append(el('strong', null, item.name), el('span', null, `${item.time} · ${item.serviceName}`));
    head.append(kto);
    if (item.reminderSentAt) {
      head.append(el('span', 'status status-confirmed', 'wysłane'));
    }
    card.append(head);

    const tresc = el('p', 'rem-msg', item.message);
    card.append(tresc);

    const akcje = el('div', 'rem-actions');

    if (provider === 'smsapi') {
      const wyslij = el('button', 'btn btn-primary btn-sm', item.reminderSentAt ? 'Wyślij ponownie' : 'Wyślij SMS');
      wyslij.type = 'button';
      wyslij.addEventListener('click', async () => {
        wyslij.disabled = true;
        try {
          await api(`/api/admin/reminders/${item.id}/send`, { method: 'POST' });
          toast('SMS wysłany');
          renderReminders();
        } catch (e) { toast(e.message, true); wyslij.disabled = false; }
      });
      akcje.append(wyslij);
    } else {
      const sms = document.createElement('a');
      sms.className = 'btn btn-primary btn-sm';
      sms.href = `sms:${String(item.phone).replace(/[^\d+]/g, '')}?&body=${encodeURIComponent(item.message)}`;
      sms.textContent = 'Wyślij SMS';
      akcje.append(sms);

      const wa = document.createElement('a');
      wa.className = 'btn btn-outline btn-sm';
      wa.href = `${waHref(item.phone)}?text=${encodeURIComponent(item.message)}`;
      wa.target = '_blank'; wa.rel = 'noopener';
      wa.textContent = 'WhatsApp';
      akcje.append(wa);
    }

    if (!item.reminderSentAt) {
      const oznacz = el('button', 'btn btn-ghost btn-sm', 'Oznacz jako wysłane');
      oznacz.type = 'button';
      oznacz.addEventListener('click', async () => {
        try {
          await api(`/api/admin/reminders/${item.id}/sent`, { method: 'POST' });
          renderReminders();
          toast('Oznaczono');
        } catch (e) { toast(e.message, true); }
      });
      akcje.append(oznacz);
    }

    card.append(akcje);
    return card;
  }

  /* ---------------------------------------------------------
     Widok: LISTA
  --------------------------------------------------------- */
  function renderList() {
    const q = state.filter.q.toLowerCase();
    let items = state.bookings;
    if (state.filter.status !== 'all') items = items.filter(b => b.status === state.filter.status);
    if (q) items = items.filter(b => [b.name, b.phone, b.car, b.code, b.serviceName, b.address].join(' ').toLowerCase().includes(q));
    items = [...items].sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
    fillList($('#allList'), items, 'Brak rezerwacji spełniających kryteria.');
  }

  $('#search').addEventListener('input', (e) => { state.filter.q = e.target.value; renderList(); });
  $$('#statusChips .chip').forEach(chip => {
    chip.addEventListener('click', () => {
      state.filter.status = chip.dataset.status;
      $$('#statusChips .chip').forEach(c => c.classList.toggle('is-on', c === chip));
      renderList();
    });
  });

  /* ---------------------------------------------------------
     Widok: KALENDARZ
  --------------------------------------------------------- */
  function renderCalendar() {
    const grid = $('#calGrid');
    const base = state.calDate;
    const year = base.getFullYear(), month = base.getMonth();

    $('#calLabel').textContent = base.toLocaleDateString('pl-PL', { month: 'long', year: 'numeric' });

    const first = new Date(year, month, 1);
    const offset = (first.getDay() + 6) % 7;           // poniedziałek = 0
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const blocked = new Set(state.settings?.blockedDates || []);
    const today = todayISO();

    grid.innerHTML = '';
    for (let i = 0; i < offset; i++) grid.append(el('div', 'cal-cell is-empty'));

    for (let day = 1; day <= daysInMonth; day++) {
      const iso = `${year}-${pad(month + 1)}-${pad(day)}`;
      const dayBookings = state.bookings.filter(b => b.date === iso);

      const cell = el('button', 'cal-cell');
      cell.type = 'button';
      if (iso === today) cell.classList.add('is-today');
      if (iso < today) cell.classList.add('is-past');
      if (blocked.has(iso)) cell.classList.add('is-blocked');
      if (state.calSelected === iso) cell.classList.add('is-selected');

      cell.append(el('span', null, String(day)));
      const dots = el('div', 'cal-dots');
      dayBookings.slice(0, 4).forEach(b => dots.append(el('i', 'dot dot-' + b.status)));
      cell.append(dots);

      cell.addEventListener('click', () => {
        state.calSelected = state.calSelected === iso ? null : iso;
        renderCalendar();
      });
      grid.append(cell);
    }

    renderCalDay();
  }

  function renderCalDay() {
    const box = $('#calDay');
    box.innerHTML = '';
    if (!state.calSelected) return;

    const iso = state.calSelected;
    const blocked = (state.settings?.blockedDates || []).includes(iso);

    box.append(el('h3', 'block-title', fmtDate(iso)));

    const list = el('div', 'list');
    fillList(list, state.bookings.filter(b => b.date === iso), 'Brak wizyt tego dnia.', { showDate: false });
    box.append(list);

    const toggle = el('button', 'btn ' + (blocked ? 'btn-outline' : 'btn-danger') + ' btn-block',
      blocked ? 'Odblokuj ten dzień' : 'Zablokuj ten dzień (urlop, wolne)');
    toggle.type = 'button';
    toggle.addEventListener('click', async () => {
      const set = new Set(state.settings.blockedDates || []);
      blocked ? set.delete(iso) : set.add(iso);
      await saveSettings({ blockedDates: [...set] }, blocked ? 'Dzień odblokowany' : 'Dzień zablokowany');
      renderCalendar();
    });
    box.append(toggle);

    const add = el('button', 'btn btn-outline btn-block', '+ Dodaj wizytę tego dnia');
    add.type = 'button';
    add.addEventListener('click', () => openManualForm(iso));
    box.append(add);
  }

  $('#calPrev').addEventListener('click', () => { state.calDate = new Date(state.calDate.getFullYear(), state.calDate.getMonth() - 1, 1); renderCalendar(); });
  $('#calNext').addEventListener('click', () => { state.calDate = new Date(state.calDate.getFullYear(), state.calDate.getMonth() + 1, 1); renderCalendar(); });

  /* ---------------------------------------------------------
     Widok: USŁUGI
  --------------------------------------------------------- */
  function renderServices() {
    const box = $('#svcList');
    box.innerHTML = '';
    (state.settings?.services || []).forEach((svc, i) => box.append(serviceRow(svc, i)));

    const dod = $('#addonList');
    dod.innerHTML = '';
    (state.settings?.addons || []).forEach((a, i) => dod.append(addonRow(a, i)));
  }

  /** Wiersz edycji dodatku. */
  function addonRow(a, index) {
    const wrap = el('div', 'svc');
    wrap.dataset.index = index;
    wrap.dataset.id = a.id || '';

    const top = el('div', 'svc-top');
    const name = document.createElement('input');
    name.type = 'text'; name.value = a.name; name.dataset.k = 'name';
    name.setAttribute('aria-label', 'Nazwa dodatku');
    const del = el('button', 'icon-btn');
    del.type = 'button';
    del.setAttribute('aria-label', 'Usuń dodatek');
    del.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 7h12l-1 13H7L6 7Zm3-4h6l1 2h4v2H4V5h4l1-2Z"/></svg>';
    del.addEventListener('click', () => wrap.remove());
    top.append(name, del);

    const grid = el('div', 'svc-grid');
    const pole = (etykieta, k, val, attrs) => {
      const f = el('div', 'field');
      const l = el('label', null, etykieta);
      const i = document.createElement('input');
      i.type = 'number'; i.value = val; i.dataset.k = k;
      Object.entries(attrs || {}).forEach(([n, v]) => i.setAttribute(n, v));
      l.htmlFor = i.id = `addon-${k}-${index}`;
      f.append(l, i);
      return f;
    };
    grid.append(
      pole('Cena (zł)', 'price', a.price, { min: 0, step: 10 }),
      pole('Czas (min)', 'duration', a.duration, { min: 0, step: 5 }),
    );

    // cena promocyjna w zestawie z konkretnym pakietem
    const wPakiecie = Object.entries(a.priceInPackage || {})[0] || ['', ''];
    const zestaw = el('div', 'svc-grid');
    const fs = el('div', 'field');
    const ls = el('label', null, 'Taniej w pakiecie');
    const sel = document.createElement('select');
    sel.dataset.k = 'bundleService';
    ls.htmlFor = sel.id = `addon-bundle-${index}`;
    const pusta = document.createElement('option');
    pusta.value = ''; pusta.textContent = '— brak —';
    sel.append(pusta);
    (state.settings?.services || []).forEach(s => {
      const o = document.createElement('option');
      o.value = s.id; o.textContent = s.name;
      if (s.id === wPakiecie[0]) o.selected = true;
      sel.append(o);
    });
    fs.append(ls, sel);
    zestaw.append(fs, pole('Cena w tym pakiecie (zł)', 'bundlePrice', wPakiecie[1] === '' ? '' : wPakiecie[1], { min: 0, step: 10 }));

    const row = el('div', 'svc-row');
    const sw = el('label', 'switch');
    const cb = document.createElement('input');
    cb.type = 'checkbox'; cb.checked = a.active !== false; cb.dataset.k = 'active';
    sw.append(cb, el('span', null, 'Widoczny w rezerwacji'));
    row.append(sw);

    wrap.append(top, grid, zestaw, row);
    return wrap;
  }

  function serviceRow(svc, index) {
    const wrap = el('div', 'svc');
    wrap.dataset.index = index;

    const top = el('div', 'svc-top');
    const name = document.createElement('input');
    name.type = 'text'; name.value = svc.name; name.dataset.k = 'name';
    name.setAttribute('aria-label', 'Nazwa usługi');
    const del = el('button', 'icon-btn');
    del.type = 'button';
    del.setAttribute('aria-label', 'Usuń usługę');
    del.innerHTML = '<svg viewBox="0 0 24 24"><path d="M6 7h12l-1 13H7L6 7Zm3-4h6l1 2h4v2H4V5h4l1-2Z"/></svg>';
    del.addEventListener('click', () => { wrap.remove(); });
    top.append(name, del);

    const desc = document.createElement('input');
    desc.type = 'text'; desc.value = svc.desc || ''; desc.dataset.k = 'desc';
    desc.placeholder = 'Krótki opis widoczny przy wyborze';
    desc.setAttribute('aria-label', 'Opis usługi');

    const grid = el('div', 'svc-grid');
    const priceF = el('div', 'field');
    const priceL = el('label', null, 'Cena od (zł)');
    const price = document.createElement('input');
    price.type = 'number'; price.min = '0'; price.step = '10'; price.value = svc.price; price.dataset.k = 'price';
    priceL.htmlFor = price.id = 'svc-price-' + index;
    priceF.append(priceL, price);

    const durF = el('div', 'field');
    const durL = el('label', null, 'Czas (min)');
    const dur = document.createElement('input');
    dur.type = 'number'; dur.min = '15'; dur.step = '15'; dur.value = svc.duration; dur.dataset.k = 'duration';
    durL.htmlFor = dur.id = 'svc-dur-' + index;
    durF.append(durL, dur);
    grid.append(priceF, durF);

    const row = el('div', 'svc-row');
    const sw = el('label', 'switch');
    const cb = document.createElement('input');
    cb.type = 'checkbox'; cb.checked = svc.active !== false; cb.dataset.k = 'active';
    sw.append(cb, el('span', null, 'Widoczna na stronie'));
    row.append(sw, el('span', 'bk-price', fmtDur(svc.duration)));

    wrap.dataset.id = svc.id || '';
    wrap.append(top, desc, grid, row);
    return wrap;
  }

  $('#addSvcBtn').addEventListener('click', () => {
    const box = $('#svcList');
    box.append(serviceRow({ id: '', name: 'Nowa usługa', desc: '', price: 200, duration: 120, active: true }, box.children.length));
  });

  $('#addAddonBtn').addEventListener('click', () => {
    const box = $('#addonList');
    box.append(addonRow({ id: '', name: 'Nowy dodatek', price: 50, duration: 15, active: true, priceInPackage: {} }, box.children.length));
  });

  $('#saveSvcBtn').addEventListener('click', async () => {
    const addons = $$('#addonList .svc').map((row, i) => {
      const get = k => $(`[data-k="${k}"]`, row);
      const name = get('name').value.trim() || 'Dodatek';
      const pakiet = get('bundleService').value;
      const cenaPakiet = get('bundlePrice').value;
      return {
        id: row.dataset.id || slug(name) || 'dodatek-' + i,
        name,
        price: Number(get('price').value) || 0,
        duration: Number(get('duration').value) || 0,
        active: get('active').checked,
        priceInPackage: pakiet && cenaPakiet !== '' ? { [pakiet]: Number(cenaPakiet) || 0 } : {},
      };
    });

    const services = $$('#svcList .svc').map((row, i) => {
      const get = k => $(`[data-k="${k}"]`, row);
      const name = get('name').value.trim() || 'Usługa';
      return {
        id: row.dataset.id || slug(name) || 'usluga-' + i,
        name,
        desc: get('desc').value.trim(),
        price: Number(get('price').value) || 0,
        duration: Number(get('duration').value) || 120,
        active: get('active').checked,
      };
    });
    await saveSettings({ services, addons }, 'Usługi i dodatki zapisane');
    renderServices();
  });

  /* ---------------------------------------------------------
     Widok: USTAWIENIA
  --------------------------------------------------------- */
  function renderSettings() {
    const s = state.settings;
    if (!s) return;

    const box = $('#daysCfg');
    box.innerHTML = '';
    DAY_KEYS.forEach(key => {
      const cfg = s.workDays[key];
      const row = el('div', 'day-cfg' + (cfg.enabled ? '' : ' is-off'));
      row.dataset.day = key;

      const sw = el('label', 'switch');
      const cb = document.createElement('input');
      cb.type = 'checkbox'; cb.checked = !!cfg.enabled; cb.dataset.k = 'enabled';
      cb.addEventListener('change', () => row.classList.toggle('is-off', !cb.checked));
      sw.append(cb, el('span', null, DAY_PL[key]));

      const times = el('div', 'times');
      const from = document.createElement('input');
      from.type = 'time'; from.value = cfg.from; from.dataset.k = 'from';
      from.setAttribute('aria-label', DAY_PL[key] + ' — od');
      const to = document.createElement('input');
      to.type = 'time'; to.value = cfg.to; to.dataset.k = 'to';
      to.setAttribute('aria-label', DAY_PL[key] + ' — do');
      times.append(from, el('span', null, '–'), to);

      row.append(sw, times);
      box.append(row);
    });

    $('#setSlot').value = s.slotStep;
    $('#setBuffer').value = s.bufferMin;
    $('#setLead').value = s.leadTimeHours;
    $('#setMax').value = s.maxPerDay;
    $('#setHorizon').value = s.horizonDays;
    $('#coName').value = s.company?.name || '';
    $('#coPhone').value = s.company?.phone || '';
    $('#coEmail').value = s.company?.email || '';

    // przypomnienia
    const r = s.reminders || {};
    $('#remEnabled').checked = r.enabled !== false;
    $('#remHours').value = r.hoursBefore ?? 24;
    $('#remHour').value = r.sendAtHour ?? 18;
    $('#remProvider').value = r.provider || 'manual';
    $('#remToken').value = r.smsapiToken || '';
    $('#remSender').value = r.smsapiSender || '';
    $('#remTemplate').value = r.template || '';
    $('#remConfirm').value = r.confirmTemplate || '';
    $('#smsapiBox').hidden = (r.provider || 'manual') !== 'smsapi';
    odswiezPodglad();

    const bl = $('#blockedList');
    bl.innerHTML = '';
    if (!(s.blockedDates || []).length) bl.append(el('p', 'view-sub', 'Brak zablokowanych dni.'));
    (s.blockedDates || []).forEach(date => {
      const chip = el('span', 'blocked-chip', date);
      const x = el('button', null, '×');
      x.type = 'button';
      x.setAttribute('aria-label', 'Usuń blokadę ' + date);
      x.addEventListener('click', async () => {
        await saveSettings({ blockedDates: s.blockedDates.filter(d => d !== date) }, 'Odblokowano ' + date);
      });
      chip.append(x);
      bl.append(chip);
    });
  }

  async function saveSettings(patch, msg) {
    try {
      const { settings } = await api('/api/admin/settings', { method: 'PUT', body: JSON.stringify(patch) });
      state.settings = settings;
      renderSettings();
      renderCalendar();
      toast(msg || 'Zapisano');
    } catch (err) {
      toast(err.message, true);
    }
  }

  $('#addBlockBtn').addEventListener('click', async () => {
    const v = $('#blockDate').value;
    if (!v) return toast('Wybierz datę', true);
    const set = new Set(state.settings.blockedDates || []);
    set.add(v);
    await saveSettings({ blockedDates: [...set] }, 'Dzień zablokowany');
    $('#blockDate').value = '';
  });

  $('#saveSettingsBtn').addEventListener('click', async () => {
    const workDays = {};
    $$('#daysCfg .day-cfg').forEach(row => {
      const get = k => $(`[data-k="${k}"]`, row);
      workDays[row.dataset.day] = {
        enabled: get('enabled').checked,
        from: get('from').value || '08:00',
        to: get('to').value || '18:00',
      };
    });
    await saveSettings({
      workDays,
      slotStep: Number($('#setSlot').value),
      bufferMin: Number($('#setBuffer').value),
      leadTimeHours: Number($('#setLead').value),
      maxPerDay: Number($('#setMax').value),
      horizonDays: Number($('#setHorizon').value),
      company: { name: $('#coName').value, phone: $('#coPhone').value, email: $('#coEmail').value },
    }, 'Ustawienia zapisane');
  });

  /* ---------- przypomnienia: podgląd i zapis ---------- */
  let podgladTimer;
  async function odswiezPodglad() {
    clearTimeout(podgladTimer);
    podgladTimer = setTimeout(async () => {
      try {
        const { text } = await api('/api/admin/reminders/preview', {
          method: 'POST',
          body: JSON.stringify({ template: $('#remTemplate').value }),
        });
        const znakow = text.length;
        const smsow = Math.max(1, Math.ceil(znakow / (/[ąćęłńóśżźĄĆĘŁŃÓŚŻŹ]/.test(text) ? 70 : 160)));
        $('#remPreview').textContent = `Podgląd: „${text}"  ·  ${znakow} znaków ≈ ${smsow} SMS`;
      } catch { /* podgląd jest opcjonalny */ }
    }, 350);
  }

  $('#remTemplate').addEventListener('input', odswiezPodglad);
  $('#remProvider').addEventListener('change', () => {
    $('#smsapiBox').hidden = $('#remProvider').value !== 'smsapi';
  });

  $('#saveRemBtn').addEventListener('click', async () => {
    await saveSettings({
      reminders: {
        enabled: $('#remEnabled').checked,
        hoursBefore: Number($('#remHours').value),
        sendAtHour: Number($('#remHour').value),
        provider: $('#remProvider').value,
        smsapiToken: $('#remToken').value,
        smsapiSender: $('#remSender').value,
        template: $('#remTemplate').value,
        confirmTemplate: $('#remConfirm').value,
      },
    }, 'Przypomnienia zapisane');
    renderReminders();
  });

  $('#passForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    try {
      await api('/api/admin/password', {
        method: 'POST',
        body: JSON.stringify({ current: $('#curPass').value, next: $('#newPass').value }),
      });
      $('#curPass').value = $('#newPass').value = '';
      $('#passBanner').hidden = true;
      toast('Hasło zmienione');
    } catch (err) {
      toast(err.message, true);
    }
  });

  /* ---------------------------------------------------------
     Szuflada — szczegóły rezerwacji
  --------------------------------------------------------- */
  const sheet = $('#sheet'), backdrop = $('#sheetBackdrop');
  let lastFocus = null;

  function openSheetShell(title) {
    lastFocus = document.activeElement;
    $('#sheetTitle').textContent = title;
    sheet.hidden = backdrop.hidden = false;
    requestAnimationFrame(() => { sheet.classList.add('is-open'); backdrop.classList.add('is-open'); });
    document.body.style.overflow = 'hidden';
    $('#sheetClose').focus();
  }

  function closeSheet() {
    sheet.classList.remove('is-open');
    backdrop.classList.remove('is-open');
    document.body.style.overflow = '';
    setTimeout(() => { sheet.hidden = backdrop.hidden = true; }, 320);
    lastFocus?.focus?.();
  }
  $('#sheetClose').addEventListener('click', closeSheet);
  backdrop.addEventListener('click', closeSheet);
  addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.hidden) closeSheet(); });

  function detail(label, value) {
    const d = el('div', 'detail');
    d.append(el('dt', null, label), el('dd', null, value || '—'));
    return d;
  }

  function openSheet(id) {
    const b = state.bookings.find(x => x.id === id);
    if (!b) return;

    const body = $('#sheetBody');
    body.innerHTML = '';
    openSheetShell(`${b.name} · ${b.code}`);

    // status + termin
    const head = el('div', 'detail-grid');
    const st = el('div', 'detail');
    st.append(el('dt', null, 'Status'));
    const ddSt = el('dd');
    ddSt.append(el('span', 'status status-' + b.status, STATUS_PL[b.status]));
    st.append(ddSt);
    head.append(st, detail('Termin', `${fmtDate(b.date)}, ${b.time}`));
    body.append(head);

    // szybkie akcje
    const quick = el('div', 'quick');
    const mkQuick = (href, label, icon) => {
      const a = document.createElement('a');
      a.href = href;
      if (href.startsWith('http')) { a.target = '_blank'; a.rel = 'noopener'; }
      a.innerHTML = icon;
      a.append(el('span', null, label));
      return a;
    };
    quick.append(
      mkQuick(telHref(b.phone), 'Zadzwoń', '<svg viewBox="0 0 24 24"><path d="M2.5 5.5c0-1.1.9-2 2-2h2.1c.9 0 1.7.6 1.9 1.5l.7 2.6c.2.8-.1 1.6-.8 2l-1.3.8a13.5 13.5 0 0 0 6.5 6.5l.8-1.3c.4-.7 1.2-1 2-.8l2.6.7c.9.2 1.5 1 1.5 1.9v2.1c0 1.1-.9 2-2 2A17.5 17.5 0 0 1 2.5 5.5Z"/></svg>'),
      mkQuick(waHref(b.phone), 'WhatsApp', '<svg viewBox="0 0 24 24"><path d="M12 2a10 10 0 0 0-8.6 15l-1.3 4.8 5-1.3A10 10 0 1 0 12 2Zm0 1.9a8.1 8.1 0 1 1-4.2 15l-.3-.2-2.9.8.8-2.9-.2-.3A8.1 8.1 0 0 1 12 3.9Z"/></svg>'),
      mkQuick('sms:' + String(b.phone).replace(/[^\d+]/g, ''), 'SMS', '<svg viewBox="0 0 24 24"><path d="M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-5.2l-2 3.3-2-3.3H5a2 2 0 0 1-2-2V6Z"/></svg>'),
    );
    body.append(quick);

    // dane
    const grid = el('div', 'detail-grid');
    grid.append(
      detail('Telefon', b.phone),
      detail('Usługa', b.serviceName),
      detail('Cena', fmtPrice(b.price)),
      detail('Czas trwania', fmtDur(b.duration)),
      detail('Auto', b.car),
      detail('E-mail', b.email),
    );
    body.append(grid);
    if (b.address) body.append(detail('Adres', b.address));
    if (b.notes) { body.append(el('dt', null, '')); body.append(el('div', 'detail-note', b.notes)); }

    // zmiana terminu i ceny
    const edit = el('div', 'detail-grid');
    const dF = el('div', 'field'); const dL = el('label', null, 'Data'); const dI = document.createElement('input');
    dI.type = 'date'; dI.value = b.date; dL.htmlFor = dI.id = 'ed-date'; dF.append(dL, dI);
    const tF = el('div', 'field'); const tL = el('label', null, 'Godzina'); const tI = document.createElement('input');
    tI.type = 'time'; tI.value = b.time; tL.htmlFor = tI.id = 'ed-time'; tF.append(tL, tI);
    edit.append(dF, tF);
    body.append(edit);

    const pF = el('div', 'field');
    const pL = el('label', null, Number(b.price) > 0 ? 'Cena (zł)' : 'Cena (zł) — do ustalenia');
    const pI = document.createElement('input');
    pI.type = 'number'; pI.min = '0'; pI.step = '10'; pI.value = Number(b.price) || '';
    pI.placeholder = 'np. 450';
    pL.htmlFor = pI.id = 'ed-price';
    pF.append(pL, pI);
    body.append(pF);

    const noteF = el('div', 'field');
    const noteL = el('label', null, 'Notatka wewnętrzna');
    const noteI = document.createElement('textarea');
    noteI.value = b.adminNotes || '';
    noteI.placeholder = 'Np. brama od podwórka, klient prosi o telefon dzień wcześniej.';
    noteL.htmlFor = noteI.id = 'ed-note';
    noteF.append(noteL, noteI);
    body.append(noteF);

    const saveBtn = el('button', 'btn btn-primary btn-block', 'Zapisz zmiany');
    saveBtn.type = 'button';
    saveBtn.addEventListener('click', () => patchBooking(b.id, {
      date: dI.value, time: tI.value, adminNotes: noteI.value, price: Number(pI.value) || 0,
    }, 'Zapisano zmiany'));
    body.append(saveBtn);

    // statusy
    const actions = el('div', 'sheet-actions');
    const mkAction = (label, cls, patch) => {
      const btn = el('button', 'btn ' + cls, label);
      btn.type = 'button';
      btn.addEventListener('click', () => patchBooking(b.id, patch, 'Status zmieniony'));
      return btn;
    };
    if (b.status !== 'confirmed') actions.append(mkAction('Potwierdź', 'btn-outline', { status: 'confirmed' }));
    if (b.status !== 'done') actions.append(mkAction('Zakończ', 'btn-outline', { status: 'done' }));
    if (b.status !== 'cancelled') actions.append(mkAction('Anuluj', 'btn-danger', { status: 'cancelled' }));
    if (b.status === 'cancelled') actions.append(mkAction('Przywróć', 'btn-outline', { status: 'new' }));
    body.append(actions);

    const delBtn = el('button', 'btn btn-ghost btn-block', 'Usuń trwale');
    delBtn.type = 'button';
    delBtn.addEventListener('click', async () => {
      if (!confirm(`Usunąć rezerwację ${b.code} (${b.name})? Tej operacji nie da się cofnąć.`)) return;
      try {
        await api('/api/admin/bookings/' + b.id, { method: 'DELETE' });
        closeSheet();
        await loadAll();
        toast('Rezerwacja usunięta');
      } catch (err) { toast(err.message, true); }
    });
    body.append(delBtn);
  }

  async function patchBooking(id, patch, msg) {
    try {
      await api('/api/admin/bookings/' + id, { method: 'PATCH', body: JSON.stringify(patch) });
      await loadAll();
      closeSheet();
      toast(msg);
    } catch (err) {
      toast(err.message, true);
    }
  }

  /* ---------------------------------------------------------
     Ręczne dodanie rezerwacji
  --------------------------------------------------------- */
  function openManualForm(dateISO) {
    const body = $('#sheetBody');
    body.innerHTML = '';
    openSheetShell('Nowa rezerwacja');

    const mkField = (label, type, id, value = '', attrs = {}) => {
      const f = el('div', 'field');
      const l = el('label', null, label);
      const i = document.createElement(type === 'textarea' ? 'textarea' : 'select' === type ? 'select' : 'input');
      if (type !== 'textarea' && type !== 'select') i.type = type;
      i.value = value;
      Object.entries(attrs).forEach(([k, v]) => i.setAttribute(k, v));
      l.htmlFor = i.id = id;
      f.append(l, i);
      return { field: f, input: i };
    };

    const svc = el('div', 'field');
    const svcL = el('label', null, 'Usługa');
    const svcS = document.createElement('select');
    svcS.id = 'mf-service';
    svcL.htmlFor = svcS.id;
    (state.settings?.services || []).forEach(s => {
      const o = document.createElement('option');
      o.value = s.id;
      o.textContent = `${s.name} — ${fmtPrice(s.price)} (${fmtDur(s.duration)})`;
      svcS.append(o);
    });
    svc.append(svcL, svcS);

    const name = mkField('Imię i nazwisko', 'text', 'mf-name');
    const phone = mkField('Telefon', 'tel', 'mf-phone');
    const date = mkField('Data', 'date', 'mf-date', dateISO || todayISO());
    const time = mkField('Godzina', 'time', 'mf-time', '10:00');
    const car = mkField('Auto', 'text', 'mf-car');
    const addr = mkField('Adres', 'text', 'mf-addr');
    const notes = mkField('Uwagi', 'textarea', 'mf-notes');

    const grid = el('div', 'detail-grid');
    grid.append(name.field, phone.field, date.field, time.field, car.field, addr.field);
    body.append(svc, grid, notes.field);

    const save = el('button', 'btn btn-primary btn-block', 'Dodaj rezerwację');
    save.type = 'button';
    save.addEventListener('click', async () => {
      if (name.input.value.trim().length < 2) return toast('Podaj imię', true);
      try {
        await api('/api/admin/bookings', {
          method: 'POST',
          body: JSON.stringify({
            service: svcS.value,
            date: date.input.value,
            time: time.input.value,
            name: name.input.value,
            phone: phone.input.value,
            car: car.input.value,
            address: addr.input.value,
            notes: notes.input.value,
          }),
        });
        closeSheet();
        await loadAll();
        toast('Rezerwacja dodana');
      } catch (err) { toast(err.message, true); }
    });
    body.append(save);
  }

  $('#addBookingBtn').addEventListener('click', () => openManualForm(null));

  /* ---------------------------------------------------------
     Start
  --------------------------------------------------------- */
  (async () => {
    // Najpierw sprawdzamy, czy wdrożenie w ogóle ma gdzie zapisywać dane.
    // Bez tego panel wyglądałby na zepsuty bez żadnego wyjaśnienia.
    try {
      const health = await (await fetch('/api/health')).json();
      if (health.problem || (health.magazyn === 'postgres' && !health.bazaDziala)) {
        showLogin();
        const box = $('#loginError');
        box.classList.add('is-config');
        box.textContent = health.problem
          || ('Serwer nie może połączyć się z bazą danych. ' + (health.bladBazy || ''));
        $('#loginForm').querySelector('button').disabled = true;
        return;
      }
    } catch { /* brak /api/health — starsze wdrożenie, lecimy dalej */ }

    try {
      const me = await api('/api/admin/me');
      if (!me.authed) return showLogin();
      $('#passBanner').hidden = !me.isDefaultPassword;
      await showApp();
    } catch {
      showLogin();
    }
  })();
})();
