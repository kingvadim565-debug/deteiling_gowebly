/* =========================================================
   DIAMENT, strona pokazowa: okładka, suwak przed i po, rezerwacja
   ========================================================= */
(() => {
  'use strict';

  const $ = (s, w = document) => w.querySelector(s);
  const $$ = (s, w = document) => [...w.querySelectorAll(s)];
  const cicho = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const miedzy = (v, a, b) => Math.min(b, Math.max(a, v));
  const html = document.documentElement;

  /* ---------- okładka: najpierw oba zdjęcia, potem mycie ---------- */
  const okl = $('#gora');
  const zdjecia = Promise.all($$('.z img', okl).map(i => i.decode().catch(() => {})));
  Promise.race([zdjecia, new Promise(r => setTimeout(r, 5000))])
    .then(() => requestAnimationFrame(() => okl.classList.add('go')));

  /* ---------- pasek na górze i lekki ruch zdjęcia ---------- */
  const nav = $('#nav'), foto = $('#foto');
  const przewijanie = () => {
    const y = scrollY;
    nav.classList.toggle('on', y > 24);
    if (!cicho && y < innerHeight * 1.2) foto.style.transform = `translate(-50%, ${(y * .16).toFixed(1)}px)`;
  };
  addEventListener('scroll', przewijanie, { passive: true });
  przewijanie();

  /* ---------- menu na telefonie ---------- */
  const ham = $('#ham');
  const menu = (otworz) => {
    html.classList.toggle('otw', otworz);
    ham.setAttribute('aria-expanded', String(otworz));
    ham.setAttribute('aria-label', otworz ? 'Zamknij menu' : 'Otwórz menu');
  };
  ham.addEventListener('click', () => menu(!html.classList.contains('otw')));
  $$('#menu a').forEach(a => a.addEventListener('click', () => menu(false)));
  addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && html.classList.contains('otw')) { menu(false); ham.focus(); }
  });
  matchMedia('(min-width: 761px)').addEventListener('change', (e) => { if (e.matches) menu(false); });

  /* ---------- suwak przed i po ---------- */
  const pp = $('#pp'), zakres = $('input', pp);
  let ruszony = false;
  const ustaw = (v) => {
    v = miedzy(v, 0, 100);
    pp.style.setProperty('--x', v.toFixed(2) + '%');
    pp.style.setProperty('--a', miedzy((v - 12) / 8, 0, 1).toFixed(2));     // napis znika, gdy linia na niego najeżdża
    pp.style.setProperty('--b', miedzy((90 - v) / 8, 0, 1).toFixed(2));
    zakres.value = v;
  };
  zakres.addEventListener('input', () => { ruszony = true; ustaw(Number(zakres.value)); });

  // Myszką od razu, palcem dopiero po ruchu w bok, żeby nie przeszkadzać w przewijaniu strony.
  let start = null, ciagnie = false;
  const pod = (e) => { const r = pp.getBoundingClientRect(); ruszony = true; ustaw((e.clientX - r.left) / r.width * 100); };
  const zlap = (e) => { ciagnie = true; pp.setPointerCapture(e.pointerId); pp.classList.add('ciagnie'); };
  const pusc = () => { start = null; ciagnie = false; pp.classList.remove('ciagnie'); };
  pp.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    start = e.clientX;
    if (e.pointerType === 'mouse') { zlap(e); pod(e); }
  });
  pp.addEventListener('pointermove', (e) => {
    if (start === null) return;
    if (!ciagnie) { if (Math.abs(e.clientX - start) < 8) return; zlap(e); }
    pod(e);
  });
  pp.addEventListener('pointerup', (e) => { if (start !== null && !ciagnie) pod(e); pusc(); });     // samo stuknięcie też przesuwa
  pp.addEventListener('pointercancel', pusc);
  pp.addEventListener('lostpointercapture', (e) => { if (e.target === pp) pusc(); });

  const cel = innerWidth <= 760 ? 50 : 36;
  ustaw(cicho ? cel : 88);
  const pokazSuwak = () => {
    if (cicho) return;
    const t0 = performance.now();
    const krok = (n) => {
      if (ruszony) return;
      const t = miedzy((n - t0 - 350) / 1900, 0, 1);
      ustaw(88 + (cel - 88) * (1 - Math.pow(1 - t, 3.2)));
      if (t < 1) requestAnimationFrame(krok);
    };
    requestAnimationFrame(krok);
  };

  /* ---------- sekcje pojawiają się przy przewijaniu ---------- */
  if ('IntersectionObserver' in window) {
    const oko = new IntersectionObserver((wpisy) => wpisy.forEach(w => {
      if (!w.isIntersecting) return;
      w.target.classList.add('v');
      oko.unobserve(w.target);
      if (w.target === pp) pokazSuwak();
    }), { threshold: .12 });
    $$('.r').forEach(e => oko.observe(e));
  } else {
    $$('.r').forEach(e => e.classList.add('v'));
    ustaw(cel);
  }

  /* ---------- galeria: zdjęcie na cały ekran ---------- */
  const lupa = $('#lupa'), lupaImg = $('#lupa-img'), fotki = $$('#gal a');
  let ktora = 0;
  const pokazFotke = (n) => {
    ktora = (n + fotki.length) % fotki.length;
    lupaImg.src = fotki[ktora].href;
    lupaImg.alt = $('img', fotki[ktora]).alt;
  };
  if (lupa.showModal) {
    fotki.forEach((a, i) => a.addEventListener('click', (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      pokazFotke(i);
      lupa.showModal();
    }));
    $('.l-x', lupa).addEventListener('click', () => lupa.close());
    $('.l-w', lupa).addEventListener('click', () => pokazFotke(ktora - 1));
    $('.l-n', lupa).addEventListener('click', () => pokazFotke(ktora + 1));
    lupa.addEventListener('click', (e) => { if (e.target === lupa) lupa.close(); });
    lupa.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') pokazFotke(ktora - 1);
      if (e.key === 'ArrowRight') pokazFotke(ktora + 1);
    });
    let palec = null;
    lupa.addEventListener('touchstart', (e) => { palec = e.touches.length === 1 ? e.touches[0].clientX : null; }, { passive: true });
    lupa.addEventListener('touchend', (e) => {
      if (palec === null) return;
      const d = e.changedTouches[0].clientX - palec;
      if (Math.abs(d) > 50) pokazFotke(ktora + (d < 0 ? 1 : -1));
    });
  }

  /* =========================================================
     REZERWACJA
     Trzy widoki w jednej karcie: termin, dane, gotowe.
     ========================================================= */
  const karta = $('#karta');
  const widoki = { termin: $('#w-termin'), dane: $('#w-dane'), gotowe: $('#w-gotowe'), awaria: $('#w-awaria') };
  const el = {
    uslugi: $('#uslugi-lista'), dodatki: $('#dodatki'), dodatkiLista: $('#dodatki-lista'),
    miesiac: $('#miesiac'), wczesniej: $('#wczesniej'), pozniej: $('#pozniej'), dni: $('#dni'),
    godziny: $('#godziny'), wiecej: $('#wiecej'), zleTermin: $('#zle-termin'),
    zleDane: $('#zle-dane'), wyslij: $('#wyslij'), paragon: $('#paragon'),
  };
  const s = { uslugi: [], dodatki: [], usluga: null, wybrane: new Set(), dzien: null, godzina: null, wolne: [], wszystkie: false, wysyla: false };
  let numer = 0;                                       // odpowiedź na starsze pytanie jest pomijana

  /* ---------- słowa i liczby ---------- */
  const DNI = { mon: 'pon.', tue: 'wt.', wed: 'śr.', thu: 'czw.', fri: 'pt.', sat: 'sob.', sun: 'niedz.' };
  const nazwa = (u) => u.name.replace(/^Pakiet\s+/i, '');
  const lam = (t) => t.replace(/ ([aiouwz]) /gi, ' $1\u00a0');            // „i” nie zostaje na końcu wiersza
  const zl = (n) => Number(n) > 0 ? `${new Intl.NumberFormat('pl-PL').format(n)}\u00a0zł` : 'wycena';
  const data = (iso) => { const [r, m, d] = iso.split('-').map(Number); return new Date(r, m - 1, d); };
  const godz = (t) => t.replace(/^0/, '');
  const poPolsku = (iso, jak) => data(iso).toLocaleDateString('pl-PL', jak);
  const dlugo = (iso) => poPolsku(iso, { weekday: 'long', day: 'numeric', month: 'long' });
  const czas = (min) => { const h = Math.floor(min / 60), m = min % 60; return [h && `${h}\u00a0h`, m && `${m}\u00a0min`].filter(Boolean).join(' '); };
  const okolo = (min) => {
    if (min === 60) return 'Około\u00a0godziny.';
    const h = min / 60;
    return Number.isInteger(h) ? `Około\u00a0${h}\u00a0godzin.` : `Około\u00a0${String(Math.round(h * 10) / 10).replace('.', ',')}\u00a0godziny.`;
  };
  const cenaDodatku = (d) => Number(d.priceInPackage?.[s.usluga?.id] ?? d.price) || 0;
  const dobrane = () => s.dodatki.filter(d => s.wybrane.has(d.id));
  // „wycena” zostaje wyceną, nawet gdy dodatki mają swoją cenę
  const suma = () => Number(s.usluga.price) > 0 ? dobrane().reduce((a, d) => a + cenaDodatku(d), Number(s.usluga.price)) : 0;
  const zapytanie = () => `service=${encodeURIComponent(s.usluga.id)}&addons=${encodeURIComponent([...s.wybrane].join(','))}`;

  async function api(adres, opcje) {
    let o;
    try { o = await fetch(adres, { headers: { 'Content-Type': 'application/json' }, ...opcje }); } catch { throw new Error('Brak połączenia z internetem.'); }
    const w = await o.json().catch(() => ({}));
    if (!o.ok) throw Object.assign(new Error(w.error || 'Nie udało się zapisać terminu.'), { status: o.status });
    return w;
  }

  /* ---------- widoki ---------- */
  function pokaz(ktory, { przewin = true } = {}) {
    const kolejnosc = Object.keys(widoki), nr = kolejnosc.indexOf(ktory), bylo = karta.offsetHeight;
    kolejnosc.forEach((k, i) => {
      widoki[k].classList.toggle('jest', k === ktory);
      widoki[k].classList.toggle('byl', i < nr);
    });
    const jest = karta.offsetHeight;
    if (!cicho && bylo !== jest) karta.animate([{ height: `${bylo}px` }, { height: `${jest}px` }], { duration: 450, easing: 'cubic-bezier(.2,.7,.2,1)' });
    if (!przewin) return;
    $('h2', widoki[ktory]).focus({ preventScroll: true });
    const r = karta.getBoundingClientRect(), gora = nav.offsetHeight + 16;
    if (r.top < gora || r.top > innerHeight * .5) scrollTo({ top: scrollY + r.top - gora, behavior: cicho ? 'auto' : 'smooth' });
  }

  /* ---------- kafelki: zwykłe pola wyboru, więc działają też z klawiatury ---------- */
  function kafel({ typ = 'radio', grupa, wartosc, glowny, maly, malyPierwszy, opis, zaznaczony, nr }) {
    const l = document.createElement('label');
    l.className = 'k';
    const i = document.createElement('input');
    i.type = typ; i.name = grupa; i.value = wartosc; i.checked = !!zaznaczony;
    if (opis) i.setAttribute('aria-label', opis);
    const o = document.createElement('span');
    o.append(lam(glowny));
    if (maly) {
      const m = document.createElement('small');
      m.textContent = maly;
      if (malyPierwszy) o.prepend(m); else o.append(m);
    }
    if (nr !== undefined && !cicho) { l.classList.add('wej'); l.style.setProperty('--i', nr); }
    l.append(i, o);
    return l;
  }
  const puste = (ile) => Array.from({ length: ile }, () => { const p = document.createElement('div'); p.className = 'pusty'; return p; });
  const brak = (tekst) => { const p = document.createElement('p'); p.className = 'brak'; p.textContent = tekst; return p; };

  /* ---------- usługa i dodatki ---------- */
  function rysujUslugi() {
    el.uslugi.replaceChildren(...s.uslugi.map(u => kafel({
      grupa: 'usluga', wartosc: u.id, glowny: nazwa(u), maly: zl(u.price), zaznaczony: u === s.usluga,
    })));
  }

  function rysujDodatki() {
    // to, co pakiet już zawiera, nie jest dodatkiem
    const lista = s.dodatki.filter(d => !d.includedIn?.includes(s.usluga.id));
    s.wybrane.forEach(id => { if (!lista.some(d => d.id === id)) s.wybrane.delete(id); });
    el.dodatki.hidden = !lista.length;
    el.dodatkiLista.replaceChildren(...lista.map(d => kafel({
      typ: 'checkbox', grupa: 'dodatek', wartosc: d.id, glowny: d.name, maly: '+ ' + zl(cenaDodatku(d)), zaznaczony: s.wybrane.has(d.id),
    })));
  }

  function wybierzUsluge(id) {
    const u = s.uslugi.find(x => x.id === id);
    if (!u) return;
    if (u !== s.usluga) {
      s.usluga = u;
      s.godzina = null;
      s.wszystkie = false;
      el.godziny.style.removeProperty('--rz');
      rysujDodatki();
      wczytajDni();
    }
    const pole = $(`input[value="${CSS.escape(id)}"]`, el.uslugi);
    if (pole) pole.checked = true;
    if (widoki.dane.classList.contains('jest') || widoki.gotowe.classList.contains('jest')) pokaz('termin', { przewin: false });
  }

  el.uslugi.addEventListener('change', (e) => wybierzUsluge(e.target.value));
  el.dodatkiLista.addEventListener('change', (e) => {
    if (e.target.checked) s.wybrane.add(e.target.value); else s.wybrane.delete(e.target.value);
    wczytajDni();                                      // dodatek wydłuża wizytę, więc wolne godziny mogą się zmienić
  });
  // wiersz cennika wybiera usługę, a odnośnik sam przewija do karty
  $('#cennik').addEventListener('click', (e) => {
    const a = e.target.closest('[data-usluga]');
    if (a) gotowe.then(() => wybierzUsluge(a.dataset.usluga));
  });

  /* ---------- dni ---------- */
  async function wczytajDni() {
    const nr = ++numer;
    const pierwszyRaz = !el.dni.querySelector('.k');
    if (pierwszyRaz) { el.dni.replaceChildren(...puste(5)); el.godziny.replaceChildren(...puste(9)); }
    el.dni.classList.add('czeka'); el.godziny.classList.add('czeka');
    let dni;
    try { ({ days: dni } = await api(`/api/days?${zapytanie()}`)); } catch { if (nr === numer) pokaz('awaria', { przewin: false }); return; }
    if (nr !== numer) return;

    const wolne = dni.filter(d => d.free > 0).map(d => d.date);
    el.dni.classList.remove('czeka');
    if (!wolne.length) {
      s.dzien = s.godzina = null;
      el.dni.replaceChildren(brak('Brak wolnych terminów. Zadzwoń, coś znajdziemy.'));
      el.godziny.replaceChildren();
      el.godziny.classList.remove('czeka');
      el.wiecej.hidden = true;
      return miesiac();
    }
    if (!wolne.includes(s.dzien)) s.dzien = wolne[0];
    el.dni.replaceChildren(...wolne.map((d, i) => {
      const k = kafel({
        grupa: 'dzien', wartosc: d, glowny: String(data(d).getDate()), maly: poPolsku(d, { weekday: 'short' }).replace('.', ''),
        malyPierwszy: true, opis: dlugo(d), zaznaczony: d === s.dzien, nr: pierwszyRaz && i < 5 ? i : undefined,
      });
      k.dataset.d = d;
      return k;
    }));
    const wybrany = $(`[data-d="${s.dzien}"]`, el.dni);
    el.dni.scrollLeft = wybrany.offsetLeft - el.dni.offsetLeft - 5;
    miesiac();
    wczytajGodziny(nr);
  }

  function miesiac() {
    const k = $$('.k', el.dni);
    if (!k.length) { el.miesiac.textContent = ''; el.wczesniej.disabled = el.pozniej.disabled = true; return; }
    const szer = k.length > 1 ? k[1].offsetLeft - k[0].offsetLeft : 1;
    const a = miedzy(Math.round(el.dni.scrollLeft / szer), 0, k.length - 1), b = Math.min(a + 4, k.length - 1);
    const od = poPolsku(k[a].dataset.d, { month: 'long' }), doo = poPolsku(k[b].dataset.d, { month: 'long' });
    const tekst = od === doo ? od : `${od} – ${doo}`;
    el.miesiac.textContent = tekst[0].toUpperCase() + tekst.slice(1);
    el.wczesniej.disabled = a === 0;
    el.pozniej.disabled = b === k.length - 1;
  }

  let klatka = 0;
  el.dni.addEventListener('scroll', () => { klatka ||= requestAnimationFrame(() => { klatka = 0; miesiac(); }); }, { passive: true });
  const strona = (w) => el.dni.scrollBy({ left: w * (el.dni.clientWidth - 10), behavior: cicho ? 'auto' : 'smooth' });
  el.wczesniej.addEventListener('click', () => strona(-1));
  el.pozniej.addEventListener('click', () => strona(1));
  el.dni.addEventListener('change', (e) => {
    s.dzien = e.target.value;
    el.zleTermin.textContent = '';
    wczytajGodziny(++numer);
  });

  /* ---------- godziny ---------- */
  async function wczytajGodziny(nr) {
    el.godziny.classList.add('czeka');
    let slots;
    try { ({ slots } = await api(`/api/availability?${zapytanie()}&date=${s.dzien}`)); } catch { if (nr === numer) pokaz('awaria', { przewin: false }); return; }
    if (nr !== numer) return;
    s.wolne = slots;
    if (!slots.includes(s.godzina)) s.godzina = null;
    rysujGodziny();
  }

  function rysujGodziny() {
    // przy dłuższej liście najpierw same pełne godziny, reszta po kliknięciu
    const pelne = s.wolne.filter(t => t.endsWith(':00'));
    const krotko = !s.wszystkie && s.wolne.length > 9 && pelne.length && (!s.godzina || pelne.includes(s.godzina));
    const lista = krotko ? pelne : s.wolne;
    el.wiecej.hidden = !krotko;
    el.godziny.classList.remove('czeka');
    const rzedy = Math.ceil(lista.length / 3), dotad = Number(el.godziny.style.getPropertyValue('--rz')) || 0;
    if (rzedy > dotad) el.godziny.style.setProperty('--rz', rzedy);      // karta nie skacze przy zmianie dnia
    el.godziny.replaceChildren(...(lista.length
      ? lista.map((t, i) => kafel({ grupa: 'godzina', wartosc: t, glowny: godz(t), zaznaczony: t === s.godzina, nr: i }))
      : [brak('Ten dzień jest już zajęty. Wybierz inny.')]));
  }

  el.wiecej.addEventListener('click', () => {
    s.wszystkie = true;
    rysujGodziny();
    $('input', el.godziny)?.focus({ preventScroll: true });
  });
  el.godziny.addEventListener('change', (e) => { s.godzina = e.target.value; el.zleTermin.textContent = ''; });

  /* ---------- przejścia między widokami ---------- */
  widoki.termin.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!s.dzien) return;
    if (!s.godzina) {
      el.zleTermin.textContent = 'Wybierz godzinę.';
      $('input', el.godziny)?.focus({ preventScroll: true });
      return;
    }
    $('#wybor-usluga').textContent = `${nazwa(s.usluga)}, ${zl(suma())}`;
    const dod = dobrane().map(d => d.name.toLowerCase());
    $('#wybor-termin').textContent = `${dlugo(s.dzien)}, ${godz(s.godzina)}` + (dod.length ? `\nDodatki: ${dod.join(', ')}` : '');
    el.zleDane.textContent = '';
    pokaz('dane');
  });
  $('#zmien').addEventListener('click', () => pokaz('termin'));
  $('#nowa').addEventListener('click', () => {
    s.godzina = null;
    s.wybrane.clear();
    widoki.dane.reset();
    rysujDodatki();
    el.dodatki.open = false;
    wczytajDni();
    pokaz('termin');
  });

  /* ---------- dane i wysłanie ---------- */
  const POLA = [
    ['#f-imie', '#z-imie', (v) => v.trim().length >= 2, 'Wpisz imię.'],
    ['#f-tel', '#z-tel', (v) => v.replace(/\D/g, '').length >= 9, 'Wpisz numer telefonu, 9 cyfr.'],
  ];
  const sprawdz = ([pole, blad, dobrze, tekst]) => {
    const p = $(pole), ok = dobrze(p.value);
    p.setAttribute('aria-invalid', String(!ok));
    $(blad).textContent = ok ? '' : tekst;
    return ok;
  };
  POLA.forEach(p => {
    $(p[0]).addEventListener('blur', (e) => { if (e.target.value) sprawdz(p); });
    $(p[0]).addEventListener('input', (e) => { if (e.target.getAttribute('aria-invalid') === 'true') sprawdz(p); });
  });

  const wysylanie = (tak) => {
    s.wysyla = tak;
    el.wyslij.setAttribute('aria-disabled', String(tak));
    el.wyslij.textContent = tak ? 'Zapisuję…' : 'Zarezerwuj';
  };

  widoki.dane.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (s.wysyla) return;
    const zle = POLA.filter(p => !sprawdz(p));
    if (zle.length) { $(zle[0][0]).focus(); return; }
    wysylanie(true);
    el.zleDane.textContent = '';
    const pola = new FormData(widoki.dane);
    try {
      const { booking } = await api('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({ service: s.usluga.id, addons: [...s.wybrane], date: s.dzien, time: s.godzina, ...Object.fromEntries(pola) }),
      });
      paragon(booking);
      pokaz('gotowe');
    } catch (b) {
      if (b.status === 409) {
        s.godzina = null;
        wczytajDni();
        pokaz('termin');
        el.zleTermin.textContent = 'Ten termin ktoś właśnie zajął. Wybierz inny.';
      } else {
        el.zleDane.textContent = `${b.message} Spróbuj jeszcze raz albo zadzwoń: 601\u00a0666\u00a0113.`;
      }
    } finally {
      wysylanie(false);
    }
  });

  function paragon(r) {
    const wiersze = [
      ['Usługa', nazwa({ name: r.serviceName })],
      r.addons?.length && ['Dodatki', r.addons.map(d => d.name).join(', ')],
      ['Termin', `${dlugo(r.date)}, ${godz(r.time)}`],
      ['Czas', czas(r.duration)],
      ['Cena', Number(s.usluga.price) > 0 ? zl(r.price) : 'wycena'],
      ['Numer', r.code],
    ].filter(Boolean);
    el.paragon.replaceChildren(...wiersze.map(([co, ile]) => {
      const d = document.createElement('div'), t = document.createElement('dt'), w = document.createElement('dd');
      t.textContent = co; w.textContent = ile;
      d.append(t, w);
      return d;
    }));
  }

  /* ---------- ceny i godziny pracy prosto z panelu ---------- */
  function cennik(uslugi) {
    const lista = $('#cennik'), wzor = lista.firstElementChild;
    const wiersze = uslugi.map(u => {
      const li = $(`[data-usluga="${CSS.escape(u.id)}"]`, lista)?.closest('li') || wzor.cloneNode(true), a = $('a', li);
      a.dataset.usluga = u.id;
      $('strong', a).textContent = nazwa(u);
      $('span', a).textContent = [lam(u.desc || ''), Number(u.price) > 0 && okolo(u.duration)].filter(Boolean).join(' ');
      $('em', a).textContent = zl(u.price);
      return li;
    });
    if (wiersze.length !== lista.children.length || wiersze.some((w, i) => w !== lista.children[i])) lista.replaceChildren(...wiersze);
    const ceny = uslugi.map(u => Number(u.price)).filter(c => c > 0);
    if (ceny.length) $('#gora p span').textContent = `Mogilno i\u00a0okolice, od\u00a0${zl(Math.min(...ceny))}.`;
  }

  function godzinyPracy(dni) {
    const grupy = [];
    Object.keys(DNI).forEach(d => {
      const w = dni?.[d];
      if (!w?.enabled) return grupy.push(null);
      const g = `${godz(w.from)}–${godz(w.to)}`, o = grupy[grupy.length - 1];
      if (o && o.g === g) o.doo = d; else grupy.push({ od: d, doo: d, g });
    });
    const tekst = grupy.filter(Boolean).map(x => `${DNI[x.od]}${x.od === x.doo ? '' : '–' + DNI[x.doo]} ${x.g}`).join(', ');
    if (tekst) $('#godziny-pracy').textContent = tekst;
  }

  /* ---------- start ---------- */
  el.uslugi.replaceChildren(...puste(4));
  el.dni.replaceChildren(...puste(5));
  el.godziny.replaceChildren(...puste(9));
  const gotowe = api('/api/services').then(({ services, addons, workDays }) => {
    if (!services?.length) throw new Error('brak usług');
    s.uslugi = services;
    s.dodatki = addons || [];
    cennik(services);
    godzinyPracy(workDays);
    rysujUslugi();
    if (!s.usluga) wybierzUsluge(services[0].id);
  }).catch(() => pokaz('awaria', { przewin: false }));
})();
