/* =========================================================
   DIAMENT | Mobile Detailing — logika strony + rezerwacja
   ========================================================= */
(() => {
  'use strict';

  const $  = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------------------------------------------------------
     Rok w stopce
  --------------------------------------------------------- */
  const yearEl = $('#year');
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ---------------------------------------------------------
     Header — tło po przewinięciu + pasek akcji
  --------------------------------------------------------- */
  const header = $('#siteHeader');
  const actionBar = $('#actionBar');
  const progress = $('#scrollProgress');

  // podświetlanie aktywnej pozycji menu
  const sections = $$('main > section[id]');
  const navLinks = new Map();
  $$('.nav-desktop a[href^="#"]').forEach(a => navLinks.set(a.getAttribute('href').slice(1), a));

  const headerH = () => parseInt(getComputedStyle(document.documentElement).getPropertyValue('--header-h')) || 64;

  const onScroll = () => {
    const y = window.scrollY;
    header?.classList.toggle('is-stuck', y > 24);

    // pasek akcji pokazuje się po zjechaniu z hero
    if (actionBar) actionBar.classList.toggle('is-visible', y > window.innerHeight * 0.55);

    // pasek postępu czytania
    if (progress) {
      const max = document.documentElement.scrollHeight - window.innerHeight;
      progress.style.setProperty('--progress', max > 0 ? Math.min(1, y / max) : 0);
    }

    // która sekcja jest teraz na ekranie
    if (navLinks.size) {
      const punkt = y + headerH() + 48;
      let aktywna = null;
      for (const sec of sections) {
        if (sec.offsetTop <= punkt) aktywna = sec.id;
      }
      navLinks.forEach((a, id) => a.classList.toggle('is-current', id === aktywna));
    }
  };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('resize', onScroll, { passive: true });
  onScroll();

  /* ---------------------------------------------------------
     Menu mobilne
  --------------------------------------------------------- */
  const burger = $('#burger');
  const menu = $('#mobileMenu');

  function setMenu(open) {
    if (!menu || !burger) return;
    burger.setAttribute('aria-expanded', String(open));
    burger.setAttribute('aria-label', open ? 'Zamknij menu' : 'Otwórz menu');
    if (open) {
      menu.hidden = false;
      void menu.offsetHeight;               // wymuszenie reflow — start animacji bez czekania na klatkę
      menu.classList.add('is-open');
      document.body.classList.add('menu-open');
      document.body.style.overflow = 'hidden';
    } else {
      menu.classList.remove('is-open');
      document.body.classList.remove('menu-open');
      document.body.style.overflow = '';
      setTimeout(() => { if (!menu.classList.contains('is-open')) menu.hidden = true; }, reduceMotion ? 0 : 280);
    }
  }

  burger?.addEventListener('click', () => setMenu(burger.getAttribute('aria-expanded') !== 'true'));
  menu?.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && burger?.getAttribute('aria-expanded') === 'true') setMenu(false); });

  /* ---------------------------------------------------------
     Animacje wejścia sekcji
  --------------------------------------------------------- */
  const revealables = $$('.reveal');
  if (reduceMotion || !('IntersectionObserver' in window)) {
    revealables.forEach(el => el.classList.add('is-in'));
  } else {
    const io = new IntersectionObserver((entries) => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -12% 0px', threshold: 0.08 });
    revealables.forEach(el => io.observe(el));
  }

  /* ---------------------------------------------------------
     Suwak PRZED / PO
  --------------------------------------------------------- */
  const ba = $('#ba');
  if (ba) {
    const range = $('#baRange');
    const wrap = $('#baBeforeWrap');
    const handle = $('#baHandle');

    // 2–98% zamiast 0–100%: gałka nigdy nie wystaje poza kadr i nie jest ucinana przy krawędzi
    const clamp = (v) => Math.min(98, Math.max(2, v));
    const apply = (v) => {
      v = clamp(Number(v));
      range.value = v;
      wrap.style.clipPath = `inset(0 ${100 - v}% 0 0)`;
      handle.style.left = v + '%';
    };
    const pctFrom = (clientX) => {
      const r = ba.getBoundingClientRect();
      return ((clientX - r.left) / r.width) * 100;
    };

    range.addEventListener('input', () => apply(range.value));
    apply(range.value);

    // Przeciąganie: palcem dopiero po progu ruchu, żeby tapnięcie lub pionowe
    // przewijanie strony nie przerzucało suwaka na krawędź.
    const DRAG_PROG = 8;
    let startX = null, dragging = false;

    ba.addEventListener('pointerdown', (e) => {
      startX = e.clientX;
      if (e.pointerType === 'mouse') {          // myszką klik od razu ustawia pozycję
        dragging = true;
        ba.setPointerCapture(e.pointerId);
        ba.classList.add('is-dragging');
        apply(pctFrom(e.clientX));
      }
    });

    ba.addEventListener('pointermove', (e) => {
      if (startX === null) return;
      if (!dragging) {
        if (Math.abs(e.clientX - startX) < DRAG_PROG) return;
        dragging = true;
        ba.setPointerCapture(e.pointerId);
        ba.classList.add('is-dragging');
      }
      apply(pctFrom(e.clientX));
    });

    const endDrag = () => { startX = null; dragging = false; ba.classList.remove('is-dragging'); };
    ba.addEventListener('pointerup', endDrag);
    ba.addEventListener('pointercancel', endDrag);
    ba.addEventListener('lostpointercapture', endDrag);
  }

  /* =========================================================
     REZERWACJA ONLINE
     ========================================================= */
  const booking = $('#booking');
  if (!booking) return;

  const els = {
    steps:    $('#bkSteps'),
    services: $('#bkServices'),
    addons:   $('#bkAddons'),
    days:     $('#bkDays'),
    slots:    $('#bkSlots'),
    foot:     $('#bkFoot'),
    summary:  $('#bkSummary'),
    error:    $('#bkError'),
    back:     $('#bkBack'),
    next:     $('#bkNext'),
    form:     $('#bkForm'),
    receipt:  $('#bkReceipt'),
  };

  // kroki: 1 usługa → 2 dodatki → 3 termin → 4 dane (5 = potwierdzenie)
  const KROK_DANE = 4;
  const state = {
    step: 1, services: [], addons: [], service: null,
    chosenAddons: [], date: null, time: null, days: [], sending: false,
  };

  /** Cena dodatku bywa inna w zestawie z konkretnym pakietem (np. skóra do Diamentu). */
  const cenaDodatku = (a) => {
    const w = state.service && a.priceInPackage ? a.priceInPackage[state.service.id] : undefined;
    return w !== undefined ? Number(w) : Number(a.price) || 0;
  };
  const wybraneDodatki = () => state.addons.filter(a => state.chosenAddons.includes(a.id));
  const sumaCeny = () => (state.service ? Number(state.service.price) || 0 : 0)
    + wybraneDodatki().reduce((s, a) => s + cenaDodatku(a), 0);
  const sumaCzasu = () => (state.service ? Number(state.service.duration) || 0 : 0)
    + wybraneDodatki().reduce((s, a) => s + (Number(a.duration) || 0), 0);
  const paramDodatkow = () => state.chosenAddons.join(',');

  // cena 0 w ustawieniach = wycena indywidualna
  const fmtPrice = (n) => Number(n) > 0
    ? new Intl.NumberFormat('pl-PL').format(n) + ' zł'
    : 'wycena indywidualna';
  const fmtDuration = (min) => {
    const h = Math.floor(min / 60), m = min % 60;
    return h ? (m ? `${h} h ${m} min` : `${h} h`) : `${m} min`;
  };
  const fmtDateLong = (iso) => {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' });
  };

  async function api(path, options) {
    const res = await fetch(path, { headers: { 'Content-Type': 'application/json' }, ...options });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw Object.assign(new Error(data.error || 'Błąd połączenia.'), { status: res.status });
    return data;
  }

  const showError = (msg) => {
    els.error.textContent = msg || '';
    els.error.classList.toggle('is-visible', !!msg);
  };

  function goOffline() {
    booking.dataset.state = 'offline';
    $$('.bk-panel', booking).forEach(p => { p.hidden = p.dataset.panel !== '0'; });
    els.steps.hidden = true;
    els.foot.hidden = true;
  }

  /* ---------- renderowanie ---------- */

  function renderSteps() {
    $$('li', els.steps).forEach((li, i) => {
      const n = i + 1;
      li.classList.toggle('is-active', n === state.step);
      li.classList.toggle('is-done', n < state.step);
    });
  }

  function renderServices() {
    els.services.innerHTML = '';
    state.services.forEach(svc => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bk-service';
      btn.dataset.id = svc.id;
      btn.setAttribute('aria-pressed', 'false');

      const body = document.createElement('span');
      body.className = 'bk-service-body';
      const name = document.createElement('span');
      name.className = 'bk-service-name';
      name.textContent = svc.name;
      const desc = document.createElement('span');
      desc.className = 'bk-service-desc';
      desc.textContent = svc.desc || '';
      body.append(name, desc);

      const meta = document.createElement('span');
      meta.className = 'bk-service-meta';
      const price = document.createElement('span');
      price.className = 'bk-service-price' + (Number(svc.price) > 0 ? '' : ' is-custom');
      price.textContent = Number(svc.price) > 0 ? fmtPrice(svc.price) : 'wycena indyw.';
      const time = document.createElement('span');
      time.className = 'bk-service-time';
      time.textContent = fmtDuration(svc.duration);
      meta.append(price, time);

      btn.append(body, meta);
      btn.addEventListener('click', () => selectService(svc.id));
      els.services.append(btn);
    });
  }

  function renderDays() {
    els.days.innerHTML = '';
    if (!state.days.length) {
      els.days.innerHTML = '<p class="bk-empty">Brak wolnych terminów w najbliższym czasie — zadzwoń, znajdziemy coś poza grafikiem.</p>';
      return;
    }
    state.days.forEach(day => {
      const [y, m, d] = day.date.split('-').map(Number);
      const dt = new Date(y, m - 1, d);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bk-day';
      btn.dataset.date = day.date;
      btn.disabled = day.free === 0;
      btn.setAttribute('aria-label',
        `${dt.toLocaleDateString('pl-PL', { weekday: 'long', day: 'numeric', month: 'long' })} — ${day.free ? day.free + ' wolnych godzin' : 'brak miejsc'}`);

      const dow = document.createElement('span');
      dow.className = 'bk-day-dow';
      dow.textContent = dt.toLocaleDateString('pl-PL', { weekday: 'short' }).replace('.', '');
      const num = document.createElement('span');
      num.className = 'bk-day-num';
      num.textContent = d;
      const mon = document.createElement('span');
      mon.className = 'bk-day-mon';
      mon.textContent = dt.toLocaleDateString('pl-PL', { month: 'short' }).replace('.', '');
      const dot = document.createElement('span');
      dot.className = 'bk-day-dot';

      btn.append(dow, num, mon, dot);
      btn.addEventListener('click', () => selectDate(day.date, btn));
      els.days.append(btn);
    });
  }

  function renderSlots(slots) {
    els.slots.innerHTML = '';
    if (!slots.length) {
      els.slots.innerHTML = '<p class="bk-empty">W tym dniu nie ma już wolnych godzin. Wybierz inny dzień.</p>';
      return;
    }
    slots.forEach(t => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bk-slot';
      btn.textContent = t;
      btn.setAttribute('aria-pressed', 'false');
      btn.addEventListener('click', () => {
        state.time = t;
        $$('.bk-slot', els.slots).forEach(b => {
          b.classList.toggle('is-selected', b === btn);
          b.setAttribute('aria-pressed', String(b === btn));
        });
        updateFoot();
      });
      els.slots.append(btn);
    });
  }

  function renderAddons() {
    els.addons.innerHTML = '';
    if (!state.addons.length) {
      els.addons.innerHTML = '<p class="bk-empty">Brak dodatków do wyboru — przejdź dalej.</p>';
      return;
    }
    state.addons.forEach(a => {
      const wybrany = state.chosenAddons.includes(a.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'bk-addon' + (wybrany ? ' is-selected' : '');
      btn.dataset.id = a.id;
      btn.setAttribute('aria-pressed', String(wybrany));

      const box = document.createElement('span');
      box.className = 'bk-addon-box';
      box.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9.6 16.2 5.4 12l-1.4 1.4 5.6 5.6L20.4 8.2 19 6.8z"/></svg>';

      const body = document.createElement('span');
      body.className = 'bk-addon-body';
      const name = document.createElement('span');
      name.className = 'bk-addon-name';
      name.textContent = a.name;
      body.append(name);

      const taniej = state.service && a.priceInPackage && a.priceInPackage[state.service.id] !== undefined;
      if (taniej) {
        const info = document.createElement('span');
        info.className = 'bk-addon-note';
        info.textContent = `taniej w pakiecie ${state.service.name.replace('Pakiet ', '')}`;
        body.append(info);
      }

      const meta = document.createElement('span');
      meta.className = 'bk-addon-meta';
      const price = document.createElement('span');
      price.className = 'bk-addon-price';
      price.textContent = '+ ' + fmtPrice(cenaDodatku(a));
      meta.append(price);
      if (a.duration) {
        const t = document.createElement('span');
        t.className = 'bk-addon-time';
        t.textContent = '+' + a.duration + ' min';
        meta.append(t);
      }

      btn.append(box, body, meta);
      btn.addEventListener('click', () => {
        const i = state.chosenAddons.indexOf(a.id);
        if (i === -1) state.chosenAddons.push(a.id); else state.chosenAddons.splice(i, 1);
        state.date = null;
        state.time = null;
        renderAddons();
        updateFoot();
      });
      els.addons.append(btn);
    });
  }

  function renderSummary() {
    els.summary.innerHTML = '';
    const bits = [];
    if (state.service) bits.push(`<b>${state.service.name}</b>`);
    const dod = wybraneDodatki();
    if (dod.length) bits.push(dod.map(a => a.name).join(' + '));
    if (state.service) bits.push(`<b>${fmtPrice(sumaCeny())}</b>`);
    if (sumaCzasu()) bits.push(fmtDuration(sumaCzasu()));
    if (state.date) bits.push(fmtDateLong(state.date));
    if (state.time) bits.push(`<b>${state.time}</b>`);
    els.summary.innerHTML = bits.join('<span class="sep">◆</span>');
  }

  function updateFoot() {
    renderSummary();
    els.back.hidden = state.step === 1;
    let ready = false;
    if (state.step === 1) ready = !!state.service;
    if (state.step === 2) ready = true;                       // dodatki są opcjonalne
    if (state.step === 3) ready = !!(state.date && state.time);
    if (state.step === KROK_DANE) ready = true;
    els.next.disabled = !ready || state.sending;
    els.next.textContent = state.sending
      ? 'Wysyłanie…'
      : (state.step === KROK_DANE ? 'Rezerwuję termin'
        : (state.step === 2 && !state.chosenAddons.length ? 'Pomiń — dalej' : 'Dalej'));
  }

  function showStep(n) {
    state.step = n;
    $$('.bk-panel', booking).forEach(p => { p.hidden = p.dataset.panel !== String(n); });
    renderSteps();
    updateFoot();
    showError('');
  }

  /* ---------- akcje ---------- */

  function selectService(id) {
    state.service = state.services.find(s => s.id === id) || null;
    state.date = null;
    state.time = null;
    $$('.bk-service', els.services).forEach(b => {
      const on = b.dataset.id === id;
      b.classList.toggle('is-selected', on);
      b.setAttribute('aria-pressed', String(on));
    });
    renderAddons();          // ceny dodatków zależą od wybranego pakietu
    updateFoot();
  }

  async function loadDays() {
    els.days.innerHTML = '<p class="bk-loading">Sprawdzam wolne terminy…</p>';
    els.slots.innerHTML = '';
    try {
      const { days } = await api(`/api/days?service=${encodeURIComponent(state.service.id)}&addons=${encodeURIComponent(paramDodatkow())}`);
      state.days = days;
      renderDays();
      const first = days.find(d => d.free > 0);
      if (first) {
        const btn = $(`.bk-day[data-date="${first.date}"]`, els.days);
        selectDate(first.date, btn);
      }
    } catch {
      els.days.innerHTML = '<p class="bk-empty">Nie udało się pobrać terminów. Zadzwoń: 601 666 113.</p>';
    }
  }

  async function selectDate(date, btn) {
    state.date = date;
    state.time = null;
    $$('.bk-day', els.days).forEach(b => b.classList.toggle('is-selected', b === btn));
    btn?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
    els.slots.innerHTML = '<p class="bk-loading">Wczytywanie godzin…</p>';
    updateFoot();
    try {
      const { slots } = await api(`/api/availability?service=${encodeURIComponent(state.service.id)}&addons=${encodeURIComponent(paramDodatkow())}&date=${date}`);
      renderSlots(slots);
    } catch {
      els.slots.innerHTML = '<p class="bk-empty">Nie udało się pobrać godzin. Spróbuj ponownie.</p>';
    }
  }

  function validateForm() {
    let firstBad = null;
    [['bk-name', v => v.trim().length >= 2, 'Podaj imię i nazwisko.'],
     ['bk-phone', v => v.replace(/\D/g, '').length >= 9, 'Podaj poprawny numer telefonu.']]
      .forEach(([id, test, msg]) => {
        const input = $('#' + id);
        const field = input.closest('.field');
        const errEl = $(`[data-error-for="${id}"]`);
        const ok = test(input.value);
        field.classList.toggle('has-error', !ok);
        if (errEl) errEl.textContent = ok ? '' : msg;
        if (!ok && !firstBad) firstBad = input;
      });
    if (firstBad) {
      firstBad.focus();
      firstBad.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
    }
    return !firstBad;
  }

  async function submitBooking() {
    if (!validateForm()) return;
    state.sending = true;
    updateFoot();
    showError('');

    const payload = {
      service: state.service.id,
      addons: state.chosenAddons,
      date: state.date,
      time: state.time,
      name:    $('#bk-name').value,
      phone:   $('#bk-phone').value,
      car:     $('#bk-car').value,
      address: $('#bk-address').value,
      email:   $('#bk-email').value,
      notes:   $('#bk-notes').value,
    };

    try {
      const { booking: result } = await api('/api/bookings', { method: 'POST', body: JSON.stringify(payload) });
      showSuccess(result);
    } catch (err) {
      state.sending = false;
      if (err.status === 409) {
        showError('Ten termin właśnie ktoś zajął. Wybierz proszę inną godzinę.');
        showStep(3);
        loadDays();
        return;
      }
      showError(err.message || 'Nie udało się wysłać rezerwacji. Zadzwoń: 601 666 113.');
      updateFoot();
    }
  }

  function showSuccess(result) {
    const rows = [
      ['Kod', result.code, 'code'],
      ['Usługa', result.serviceName],
    ];
    if (result.addons && result.addons.length) {
      rows.push(['Dodatki', result.addons.map(a => a.name).join(', ')]);
    }
    rows.push(
      ['Termin', `${fmtDateLong(result.date)}, ${result.time}`],
      ['Czas', fmtDuration(result.duration)],
      ['Cena', fmtPrice(result.price)],
    );
    els.receipt.innerHTML = '';
    rows.forEach(([label, value, cls]) => {
      const dt = document.createElement('dt'); dt.textContent = label;
      const dd = document.createElement('dd'); dd.textContent = value;
      if (cls) dd.classList.add(cls);
      els.receipt.append(dt, dd);
    });
    $$('.bk-panel', booking).forEach(p => { p.hidden = p.dataset.panel !== '5'; });
    els.steps.hidden = true;
    els.foot.hidden = true;
    booking.scrollIntoView({ block: 'center', behavior: reduceMotion ? 'auto' : 'smooth' });
  }

  /* ---------- nawigacja krokami ---------- */

  els.next.addEventListener('click', () => {
    if (state.step === 1 && state.service) { showStep(2); renderAddons(); return; }
    if (state.step === 2) { showStep(3); loadDays(); return; }
    if (state.step === 3 && state.date && state.time) { showStep(KROK_DANE); return; }
    if (state.step === KROK_DANE) submitBooking();
  });

  els.back.addEventListener('click', () => {
    if (state.step > 1) showStep(state.step - 1);
    booking.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
  });

  els.form?.addEventListener('submit', (e) => { e.preventDefault(); submitBooking(); });

  // Przyciski „Rezerwuj PAKIET…” wybierają usługę z góry
  $$('[data-service]').forEach(link => {
    link.addEventListener('click', () => {
      const id = link.dataset.service;
      const tryPick = () => {
        if (!state.services.length) return setTimeout(tryPick, 120);
        selectService(id);
        if (state.step !== 1) showStep(1);
      };
      tryPick();
    });
  });

  /* ---------- godziny pracy (zgodne z panelem) ---------- */
  const DAY_ORDER = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  const DAY_PL = { mon: 'Poniedziałek', tue: 'Wtorek', wed: 'Środa', thu: 'Czwartek', fri: 'Piątek', sat: 'Sobota', sun: 'Niedziela' };

  function renderHours(workDays) {
    const list = $('#hoursList');
    if (!list || !workDays) return;

    // scalanie kolejnych dni o tych samych godzinach
    const groups = [];
    DAY_ORDER.forEach(key => {
      const d = workDays[key];
      const label = d?.enabled ? `${d.from} – ${d.to}` : 'nieczynne';
      const last = groups[groups.length - 1];
      if (last && last.label === label) last.days.push(key);
      else groups.push({ label, days: [key] });
    });

    list.innerHTML = '';
    groups.forEach(g => {
      const name = g.days.length === 1
        ? DAY_PL[g.days[0]]
        : `${DAY_PL[g.days[0]]} – ${DAY_PL[g.days[g.days.length - 1]].toLowerCase()}`;
      const li = document.createElement('li');
      const span = document.createElement('span');
      span.textContent = name;
      const strong = document.createElement('strong');
      strong.textContent = g.label;
      li.append(span, strong);
      list.append(li);
    });
  }

  /* ---------- start ---------- */
  (async () => {
    try {
      const { services, addons, workDays } = await api('/api/services');
      if (!services || !services.length) return goOffline();
      state.services = services;
      state.addons = addons || [];
      booking.dataset.state = 'ready';
      renderServices();
      renderAddons();
      renderHours(workDays);
      showStep(1);
    } catch {
      goOffline();
    }
  })();
})();
