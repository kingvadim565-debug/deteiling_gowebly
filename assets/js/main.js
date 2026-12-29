/* =========================================================
   GoWebly Detailing, strona pokazowa: przewijana scena, galeria, rezerwacja
   ========================================================= */
(() => {
  'use strict';

  const $ = (s, w = document) => w.querySelector(s);
  const $$ = (s, w = document) => [...w.querySelectorAll(s)];
  const cicho = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const miedzy = (v, a, b) => Math.min(b, Math.max(a, v));
  const html = document.documentElement;

  /* ---------- scena: klatki 3D przewijane razem ze stroną ---------- */
  const okl = $('#gora'), ekran = $('#ekran'), nav = $('#nav'), plotno = $('#plotno'), napisy = $$('.nap', okl), cien = $('.cien', okl);
  const bezSceny = cicho || typeof Scena === 'undefined';                // brak pliku sceny nie może zepsuć rezerwacji
  // do kiedy okno rośnie i kiedy na ekranie jest który napis: od, do
  const ROSNIE = .075, UJECIA = [[.095, .30], [.34, .465], [.59, .775], [.895, 2]];
  // odcinki przewijania: światło i brud, mycie, dojazd, maska, zachód
  const MY = [.07, .315], DO = [.315, .55], MA = [.55, .80], ZA = [.80, .95];
  const kolko = { stop() {} };
  let cel = 0, p = 0, ruszone = false, ruszylo = 0, swiatloOd = 0, dziala = false, widac = true, kier = 1, otwarte = -1;

  const mysz = matchMedia('(pointer: fine)').matches;
  const postep = () => {
    const r = okl.getBoundingClientRect(), wys = ekran.offsetHeight, n = miedzy(-r.top / Math.max(1, r.height - wys), 0, 1);
    okl.classList.toggle('stoi', mysz && !html.classList.contains('stop') && r.top < -120 && r.bottom > wys + 120);
    if (n !== cel) { kier = n > cel ? 1 : -1; ruszone = true; }
    if (n > .004 && !bezSceny) Scena.reszta();
    cel = n;
    nav.classList.toggle('on', r.bottom < nav.offsetHeight + 2);
  };

  function ktoraKlatka(q, sw) {
    const w = ([a, b]) => miedzy((q - a) / (b - a), 0, 1);
    // położenie między klatkami: resztę dorysowuje karta graficzna
    const kl = (u, t) => { const n = Scena.ILE[u] - 1, x = t * n, r = Math.round(x); if (Math.abs(x - r) < .012) return { u, i: r, mix: 0, kier }; const i = Math.floor(x); return { u, i, j: i + 1, mix: x - i, kier }; };
    if (q <= MY[0]) { const x = sw * (Scena.ILE.s - 1), i = Math.floor(x); return { u: 's', i, j: Math.min(i + 1, Scena.ILE.s - 1), mix: x - i, kier: 1 }; }
    if (q < MY[1]) return { mycie: w(MY) };
    if (q < DO[1]) return kl('d', w(DO));
    if (q < MA[1]) return kl('m', w(MA));
    return kl('z', w(ZA));
  }
  // gdy strona stoi, obraz osiada na najbliższej prawdziwej klatce, więc jest w pełni ostry
  function osiadz(q) {
    for (const [u, [a, b]] of [['d', DO], ['m', MA], ['z', ZA]]) if (q > a && q < b) { const n = Scena.ILE[u] - 1, k = Scena.krok(); return a + Math.min(n, Math.round((q - a) / (b - a) * n / k) * k) / n * (b - a); }
    return q;
  }
  function podpisy(q) {
    // na samej górze okno jest mniejsze i stoi pod hasłem, przewijanie je otwiera
    const x = miedzy(q / ROSNIE, 0, 1), k = Math.round(x * x * (3 - 2 * x) * 1e4) / 1e4;
    if (k !== otwarte) { otwarte = k; ekran.style.setProperty('--k', k); }
    const n = UJECIA.findIndex(([a, b]) => q >= a && q < b);
    napisy.forEach((e, i) => e.classList.toggle('jest', i === n));
    // miękki cień tylko pod napisem
    const pr = n >= 0 && napisy[n].classList.contains('pr');
    cien.classList.toggle('p', pr); cien.classList.toggle('l', n >= 0 && !pr);
  }

  let poprz = 0, wolne = 0, klatki = 0, ostatni = '';
  function petla(t) {
    if (!dziala) return;
    requestAnimationFrame(petla);
    if (!widac || document.hidden) { poprz = 0; return; }
    const dt = poprz ? t - poprz : 16;
    poprz = t;
    if (ruszone) { ruszylo = t; ruszone = false; }
    const stoi = t - ruszylo > 140, dokad = stoi ? osiadz(cel) : cel;
    p += (dokad - p) * (1 - Math.exp(-dt / (stoi ? 130 : 80)));
    if (Math.abs(dokad - p) < .00004) p = dokad;
    if (!swiatloOd && (Scena.swiatloGotowe() || t > 9000)) swiatloOd = t;
    const sw = p > MY[0] ? 1 : swiatloOd ? miedzy((t - swiatloOd - 600) / 2300, 0, 1) : 0;
    podpisy(p);
    const o = ktoraKlatka(p, sw), m = kolko.meta && kolko.meta();
    if (m != null) o.dokad = ktoraKlatka(osiadz(m), 1);                       // kółko wie, gdzie strona stanie: ta klatka szykuje się z góry
    // bez ruchu na ekranie nie ma czego rysować od nowa; struga płynie cały czas
    const klucz = [o.u, o.i, o.mix, o.mycie, plotno.width, plotno.height].join();
    if (o.mycie == null && klucz === ostatni) return;
    ostatni = Scena.rysuj(o, t / 1000) ? klucz : '';
    if (dt < 200 && ++klatki > 40) { wolne = Math.max(0, wolne + (dt > 34 ? 1 : -.5)); if (wolne > 30) { wolne = 0; Scena.wolniej(); } }
  }

  if (bezSceny) html.classList.add('stop');
  else {
    Scena.start(plotno).then(() => {
      dziala = true;
      postep(); p = cel;
      Scena.naKlatke(() => { ostatni = ''; });
      requestAnimationFrame((t) => { petla(t); okl.classList.add('go'); });
    }).catch(() => { html.classList.add('stop'); postep(); });
    new IntersectionObserver(([w]) => { widac = w.isIntersecting; }).observe(okl);
    plotno.addEventListener('webglcontextlost', (e) => { e.preventDefault(); dziala = false; html.classList.add('stop'); });
  }
  addEventListener('scroll', postep, { passive: true });
  addEventListener('resize', () => { if (!bezSceny) Scena.rozmiar(); ostatni = ''; postep(); });
  postep();

  /* ---------- miękkie kółko myszy: strona jedzie równo, zamiast skakać o ząbek ---------- */
  if (!cicho) {
    let meta = 0, a = 0, b = 0, t0 = 0, tau = 80, jedzie = false, mam = 0, zabek = 0;
    kolko.stop = () => { jedzie = false; };
    kolko.meta = () => jedzie ? miedzy((meta - okl.offsetTop) / Math.max(1, okl.offsetHeight - ekran.offsetHeight), 0, 1) : null;
    // dwa wygładzenia jedno za drugim: prędkość narasta i opada łagodnie, bez szarpnięcia na każdym ząbku
    const krok = (t) => {
      if (!jedzie) return;
      const k = 1 - Math.exp(-miedzy(t0 ? t - t0 : 8, 1, 50) / tau);
      t0 = t;
      a += (meta - a) * k; b += (a - b) * k;
      if (Math.abs(meta - b) < .25) { b = meta; jedzie = false; }
      scrollTo({ top: b, behavior: 'instant' });
      mam = scrollY;
      postep();
      if (jedzie) requestAnimationFrame(krok);
    };
    addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.defaultPrevented || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
      if ($('dialog[open]') || html.classList.contains('otw')) return;
      e.preventDefault();
      const d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? innerHeight * .9 : 1);
      if (!jedzie) { meta = a = b = scrollY; t0 = 0; }
      if ((meta - b) * d < 0) meta = b;                                   // zmiana kierunku działa od razu
      meta = miedzy(meta + d, 0, html.scrollHeight - html.clientHeight);
      // gładzik sam daje drobne kroki (próg w pikselach ekranu, bo przy powiększeniu ząbek kółka jest krótszy);
      // przy wolnym kręceniu kółkiem wygładzenie jest dłuższe
      tau = Math.abs(d) * devicePixelRatio < 56 ? 40 : miedzy((e.timeStamp - zabek) * .55, 80, 120);
      zabek = e.timeStamp;
      if (!jedzie) { jedzie = true; requestAnimationFrame(krok); }
    }, { passive: false });
    // suwak, klawiatura, palec i odnośniki mają pierwszeństwo
    addEventListener('scroll', () => { if (jedzie && Math.abs(scrollY - mam) > 2) kolko.stop(); }, { passive: true });
    addEventListener('touchstart', kolko.stop, { passive: true });
    addEventListener('keydown', (e) => { if (/^(Arrow|Page|Home|End|Tab| )/.test(e.key)) kolko.stop(); });
    // daleki odnośnik nie przewija całej sceny na szybko: przeskok pod cel, a potem miękki dojazd
    document.addEventListener('click', (e) => {
      const l = e.target.closest('a[href^="#"]'), c = l && l.hash !== '#rezerwacja' && $(l.hash);
      if (!c) return;
      kolko.stop();
      const d = c.getBoundingClientRect().top;
      if (Math.abs(d) > innerHeight * 2) scrollTo({ top: scrollY + d - Math.sign(d) * innerHeight * .9, behavior: 'instant' });
    });
  }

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

  /* ---------- sekcje ożywają, gdy wjadą na ekran ---------- */
  const zl = (n) => Number(n) > 0 ? `${new Intl.NumberFormat('pl-PL').format(n)}\u00a0zł` : 'wycena';
  // cena dobija od zera do swojej wartości; „wycena” zostaje słowem
  function licz(e) {
    e.dataset.cena ??= e.textContent.replace(/\D/g, '');
    if (cicho || !(e.dataset.cena > 0)) return;
    let t0 = 0;
    e.dataset.liczy = '1';
    const krok = (t) => {
      t0 ||= t;
      const k = Math.min(1, (t - t0) / 1300);
      e.textContent = k < 1 ? zl(Math.max(1, Math.round(e.dataset.cena * (1 - (1 - k) ** 4)))) : zl(e.dataset.cena);
      if (k < 1) requestAnimationFrame(krok); else delete e.dataset.liczy;
    };
    krok(performance.now());
  }
  const wjechal = (e) => { e.classList.add('v'); if (e.closest('.us')) $$('em', e).forEach(licz); };
  const oko = 'IntersectionObserver' in window && new IntersectionObserver((wpisy) => wpisy.forEach(w => {
    if (!w.isIntersecting) return;
    wjechal(w.target);
    oko.unobserve(w.target);
  }), { threshold: .2 });
  const patrz = (e) => { if (oko) oko.observe(e); else wjechal(e); };
  // numer telefonu: każda cyfra wsuwa się osobno, a czytnik ekranu dostaje cały numer
  const tel = $('#tel'), numerTel = tel.textContent.trim();
  tel.setAttribute('aria-label', numerTel);
  tel.innerHTML = [...numerTel].map((c, i) => /\d/.test(c) ? `<span class="cy" style="--i:${i}"><b>${c}</b></span>` : '&nbsp;').join('');
  $$('.r,.o,.myj').forEach(patrz);

  /* ---------- galeria: pasek zdjęć, powiększenie ---------- */
  const lupa = $('#lupa'), lupaImg = $('#lupa-img'), tasma = $('#gal'), tor = $('ul', tasma), wzory = [...tor.children], fotki = wzory.map(li => $('a', li));
  let ktora = 0, ciagnie = false;
  const pokazFotke = (n) => {
    ktora = (n + fotki.length) % fotki.length;
    lupaImg.src = fotki[ktora].href;
    lupaImg.alt = $('img', fotki[ktora]).alt;
  };
  if (!cicho) {
    // pasek sam powoli jedzie, przewijanie strony go popycha, można go też przeciągnąć;
    // kopie zdjęć przed i za prawdziwymi domykają pętlę
    const kopie = () => wzory.map(li => { const n = li.cloneNode(true); n.setAttribute('aria-hidden', 'true'); $('a', n).tabIndex = -1; return n; });
    tor.prepend(...kopie()); tor.append(...kopie(), ...kopie());
    let x = 0, v = 0, dl = 1, stoi = false, widzi = false, t0 = 0, sy = 0, palec = null;
    const lewo = (li) => li.offsetLeft - tor.firstElementChild.offsetLeft;
    const mierz = () => { dl = Math.max(1, lewo(wzory[0])); };
    const ustaw = (wprost) => { if (!wprost) x = ((x % dl) - dl) % dl - dl; tor.style.transform = `translate3d(${x.toFixed(2)}px,0,0)`; };
    mierz(); ustaw();
    const krok = (t) => {
      if (!widzi) return;
      requestAnimationFrame(krok);
      const dt = miedzy(t - t0, 1, 50), s = miedzy((scrollY - sy) / dt, -6, 6);
      t0 = t; sy = scrollY;
      if (palec) return;
      const chce = stoi || $('dialog[open]') ? 0 : -.038 - s * .2;
      v += (chce - v) * (1 - Math.exp(-dt / (Math.abs(v) > .6 ? 420 : 260)));
      if (Math.abs(v) < .0004) return;
      x += v * dt; ustaw();
    };
    new IntersectionObserver(([w]) => {
      if (w.isIntersecting === widzi) return;
      widzi = w.isIntersecting;
      if (widzi) { mierz(); ustaw(); t0 = performance.now(); sy = scrollY; requestAnimationFrame(krok); }
    }, { rootMargin: '120px 0px' }).observe(tasma);
    addEventListener('resize', () => { mierz(); ustaw(); });
    tasma.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') stoi = true; });
    tasma.addEventListener('pointerleave', () => { stoi = false; });
    tasma.addEventListener('dragstart', (e) => e.preventDefault());
    tasma.addEventListener('pointerdown', (e) => {
      ciagnie = false;
      if (!e.button) { mierz(); palec = { id: e.pointerId, od: e.clientX, x, ost: e.clientX, t: e.timeStamp, v: 0 }; }
    });
    addEventListener('pointermove', (e) => {
      if (!palec || e.pointerId !== palec.id) return;
      const d = e.clientX - palec.od;
      if (!ciagnie && Math.abs(d) > 6) { ciagnie = true; tasma.classList.add('ciag'); }
      if (!ciagnie) return;
      palec.v = palec.v * .5 + (e.clientX - palec.ost) / Math.max(1, e.timeStamp - palec.t) * .5;
      palec.ost = e.clientX; palec.t = e.timeStamp;
      x = palec.x + d; ustaw();
    });
    const pusc = (e) => {
      if (!palec || e.pointerId !== palec.id) return;
      if (ciagnie && e.timeStamp - palec.t < 90) v = miedzy(palec.v, -3.5, 3.5);
      palec = null; tasma.classList.remove('ciag');
    };
    addEventListener('pointerup', pusc);
    addEventListener('pointercancel', pusc);
    // z klawiatury: wybrane zdjęcie samo wjeżdża na ekran
    tor.addEventListener('focusin', (e) => {
      if (!e.target.matches(':focus-visible')) return;
      stoi = true; v = 0; tasma.scrollLeft = 0; mierz();
      x = Math.max(20, (innerWidth - e.target.offsetWidth) / 2) - lewo(e.target.closest('li')); ustaw(true);
    });
    tor.addEventListener('focusout', () => { stoi = false; });
  }
  if (lupa.showModal) {
    tor.addEventListener('click', (e) => {
      const a = e.target.closest('a');
      if (!a || e.ctrlKey || e.metaKey || e.shiftKey) return;
      e.preventDefault();
      if (ciagnie) { ciagnie = false; return; }                            // przeciągnięcie paska to nie kliknięcie
      pokazFotke([...tor.children].indexOf(a.closest('li')));
      lupa.showModal();
    });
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
     Panel z prawej: formularz w trzech krokach, potem potwierdzenie.
     ========================================================= */
  const panel = $('#rezerwacja'), tresc = $('#rez-tresc'), kroki = $$('#kroki i');
  const widoki = { termin: $('#w-termin'), gotowe: $('#w-gotowe'), awaria: $('#w-awaria') };
  const el = {
    uslugi: $('#uslugi-lista'), dodatki: $('#dodatki'), dodatkiLista: $('#dodatki-lista'),
    miesiac: $('#miesiac'), wczesniej: $('#wczesniej'), pozniej: $('#pozniej'), dni: $('#dni'),
    godziny: $('#godziny'), wiecej: $('#wiecej'), zleTermin: $('#zle-termin'),
    zleDane: $('#zle-dane'), wyslij: $('#wyslij'), paragon: $('#paragon'),
  };
  const s = { uslugi: [], dodatki: [], usluga: null, auto: null, wybrane: new Set(), dzien: null, godzina: null, wolne: [], wszystkie: false, wysyla: false };
  let numer = 0;                                       // odpowiedź na starsze pytanie jest pomijana

  /* ---------- słowa i liczby ---------- */
  const DNI = { mon: 'pon.', tue: 'wt.', wed: 'śr.', thu: 'czw.', fri: 'pt.', sat: 'sob.', sun: 'niedz.' };
  const nazwa = (u) => u.name.replace(/^Pakiet\s+/i, '');
  const lam = (t) => t.replace(/ ([aiouwz]) /gi, ' $1\u00a0');            // „i” nie zostaje na końcu wiersza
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

  /* ---------- panel z prawej ---------- */
  function otworz() {
    if (panel.open) return;
    menu(false);
    panel.showModal();
    $('#rez-tyt').focus({ preventScroll: true });
    miesiac();
  }
  const zamknij = () => {
    if (!panel.open || panel.classList.contains('koniec')) return;
    const dosc = () => { panel.classList.remove('koniec'); panel.close(); };
    if (cicho) return dosc();
    panel.classList.add('koniec');
    setTimeout(dosc, 260);
  };
  document.addEventListener('click', (e) => {
    if (!e.target.closest('a[href="#rezerwacja"]') || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    otworz();
  });
  $('#rez-x').addEventListener('click', zamknij);
  panel.addEventListener('cancel', (e) => { e.preventDefault(); zamknij(); });
  panel.addEventListener('pointerdown', (e) => { if (e.target === panel && e.clientX < panel.getBoundingClientRect().left) zamknij(); });

  function pokaz(ktory) {
    Object.entries(widoki).forEach(([k, w]) => w.classList.toggle('jest', k === ktory));
    tresc.scrollTop = 0;
    panel.classList.toggle('po', ktory !== 'termin');
    if (ktory !== 'termin' && panel.open) $('h2', widoki[ktory]).focus({ preventScroll: true });
  }

  function wypisz(dl, wiersze) {
    dl.replaceChildren(...wiersze.map(([co, ile]) => {
      const d = document.createElement('div'), t = document.createElement('dt'), w = document.createElement('dd');
      t.textContent = co; w.textContent = ile;
      d.append(t, w);
      return d;
    }));
  }

  // podsumowanie nad przyciskiem i cztery kreski postępu na górze
  function podsumuj() {
    if (!s.usluga) return;
    const dod = dobrane().map(d => d.name.toLowerCase());
    wypisz($('#podsumowanie'), [
      s.auto && ['Auto', s.auto],
      ['Pakiet', nazwa(s.usluga)],
      dod.length && ['Dodatki', dod.join(', ')],
      ['Termin', s.dzien && s.godzina ? `${poPolsku(s.dzien, { weekday: 'short', day: 'numeric', month: 'long' })}, ${godz(s.godzina)}` : 'wybierz godzinę'],
      ['Cena', zl(suma())],
    ].filter(Boolean));
    const dane = POLA.every(([pole, , dobrze]) => dobrze($(pole).value));
    const ile = [s.auto, s.usluga, s.godzina, dane].filter(Boolean).length;
    kroki.forEach((k, i) => k.classList.toggle('ok', i < ile));
  }

  $('#auta').addEventListener('change', (e) => { s.auto = e.target.value; $('#zle-auto').textContent = ''; podsumuj(); });

  // przykład wiadomości, którą dostałby klient
  function sms(r) {
    const d = $('#sms'), a = document.createElement('small'), b = document.createElement('p');
    a.textContent = 'Przykład SMS-a do klienta';
    b.textContent = `GoWebly Detailing: do zobaczenia ${poPolsku(r.date, { weekday: 'long', day: 'numeric', month: 'long' })} o ${godz(r.time)}.`;
    d.replaceChildren(a, b);
    setTimeout(() => d.classList.add('v'), 900);
    setTimeout(() => d.classList.remove('v'), 9000);
  }

  /* ---------- kafelki: zwykłe pola wyboru, więc działają też z klawiatury ---------- */
  function kafel({ typ = 'radio', grupa, wartosc, glowny, podpis, maly, malyPierwszy, opis, zaznaczony, nr }) {
    const l = document.createElement('label');
    l.className = 'k';
    const i = document.createElement('input');
    i.type = typ; i.name = grupa; i.value = wartosc; i.checked = !!zaznaczony;
    if (opis) i.setAttribute('aria-label', opis);
    const o = document.createElement('span');
    if (podpis) {
      const g = document.createElement('b'), d = document.createElement('i');
      g.append(lam(glowny)); d.append(lam(podpis)); g.append(d); o.append(g);
    } else o.append(lam(glowny));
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
      grupa: 'usluga', wartosc: u.id, glowny: nazwa(u), podpis: u.desc, maly: zl(u.price), zaznaczony: u === s.usluga,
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
    if (widoki.gotowe.classList.contains('jest')) pokaz('termin');
    podsumuj();
  }

  el.uslugi.addEventListener('change', (e) => wybierzUsluge(e.target.value));
  el.dodatkiLista.addEventListener('change', (e) => {
    if (e.target.checked) s.wybrane.add(e.target.value); else s.wybrane.delete(e.target.value);
    podsumuj();
    wczytajDni();                                      // dodatek wydłuża wizytę, więc wolne godziny mogą się zmienić
  });
  // wiersz cennika wybiera usługę, a odnośnik sam otwiera panel
  $('#cennik').addEventListener('click', (e) => {
    const a = e.target.closest('[data-usluga]');
    if (a) gotowe.then(() => wybierzUsluge(a.dataset.usluga));
  });

  /* ---------- dni ---------- */
  async function wczytajDni() {
    const nr = ++numer;
    const pierwszyRaz = !el.dni.querySelector('.k');
    if (pierwszyRaz) { el.dni.replaceChildren(...puste(5)); el.godziny.replaceChildren(...puste(8)); }
    el.dni.classList.add('czeka'); el.godziny.classList.add('czeka');
    let dni;
    try { ({ days: dni } = await api(`/api/days?${zapytanie()}`)); } catch { if (nr === numer) pokaz('awaria'); return; }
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
    const szer = (k.length > 1 && k[1].offsetLeft - k[0].offsetLeft) || 1;     // 0, gdy panel jest zamknięty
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
    podsumuj();
    wczytajGodziny(++numer);
  });

  /* ---------- godziny ---------- */
  async function wczytajGodziny(nr) {
    el.godziny.classList.add('czeka');
    let slots;
    try { ({ slots } = await api(`/api/availability?${zapytanie()}&date=${s.dzien}`)); } catch { if (nr === numer) pokaz('awaria'); return; }
    if (nr !== numer) return;
    s.wolne = slots;
    if (!slots.includes(s.godzina)) s.godzina = null;
    rysujGodziny();
    podsumuj();
  }

  function rysujGodziny() {
    // przy dłuższej liście najpierw same pełne godziny, reszta po kliknięciu
    const pelne = s.wolne.filter(t => t.endsWith(':00'));
    const krotko = !s.wszystkie && s.wolne.length > 8 && pelne.length && (!s.godzina || pelne.includes(s.godzina));
    const lista = krotko ? pelne : s.wolne;
    el.wiecej.hidden = !krotko;
    el.godziny.classList.remove('czeka');
    const rzedy = Math.ceil(lista.length / 4), dotad = Number(el.godziny.style.getPropertyValue('--rz')) || 0;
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
  el.godziny.addEventListener('change', (e) => { s.godzina = e.target.value; el.zleTermin.textContent = ''; podsumuj(); });

  $('#nowa').addEventListener('click', () => {
    s.godzina = null;
    s.wybrane.clear();
    $$('.pola input').forEach(p => { p.value = ''; p.removeAttribute('aria-invalid'); });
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
    $(p[0]).addEventListener('input', (e) => { if (e.target.getAttribute('aria-invalid') === 'true') sprawdz(p); podsumuj(); });
  });

  const wysylanie = (tak) => {
    s.wysyla = tak;
    el.wyslij.setAttribute('aria-disabled', String(tak));
    $('span', el.wyslij).textContent = tak ? 'Zapisuję…' : 'Zarezerwuj';
  };

  widoki.termin.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (s.wysyla || !s.usluga) return;
    if (!s.auto) {
      $('#zle-auto').textContent = 'Wybierz rodzaj auta.';
      $('#auta input').focus({ preventScroll: true });
      $('#auta').scrollIntoView({ block: 'center', behavior: cicho ? 'auto' : 'smooth' });
      return;
    }
    if (!s.dzien || !s.godzina) {
      if (s.dzien) el.zleTermin.textContent = 'Wybierz godzinę.';
      $('input', el.godziny)?.focus({ preventScroll: true });
      el.godziny.scrollIntoView({ block: 'center', behavior: cicho ? 'auto' : 'smooth' });
      return;
    }
    const zle = POLA.filter(p => !sprawdz(p));
    if (zle.length) { $(zle[0][0]).focus(); return; }
    wysylanie(true);
    el.zleDane.textContent = '';
    const pola = Object.fromEntries(['name', 'phone', 'address'].map(n => [n, widoki.termin.elements[n].value]));
    pola.car = s.auto;
    try {
      const { booking } = await api('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({ service: s.usluga.id, addons: [...s.wybrane], date: s.dzien, time: s.godzina, ...pola }),
      });
      paragon(booking);
      $('#gotowe-tyt').textContent = `Zarezerwowane, ${pola.name.trim().split(/\s+/)[0]}`;
      pokaz('gotowe');
      sms(booking);
    } catch (b) {
      if (b.status === 409) {
        s.godzina = null;
        wczytajDni();
        el.zleTermin.textContent = 'Ten termin ktoś właśnie zajął. Wybierz inny.';
      } else {
        el.zleDane.textContent = `${b.message} Spróbuj jeszcze raz albo zadzwoń: 000\u00a0000\u00a0000.`;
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
    wypisz(el.paragon, wiersze);
  }

  /* ---------- ceny i godziny pracy prosto z panelu ---------- */
  function cennik(uslugi) {
    const lista = $('#cennik'), wzor = lista.firstElementChild;
    const wiersze = uslugi.map(u => {
      const jest = $(`[data-usluga="${CSS.escape(u.id)}"]`, lista)?.closest('li'), li = jest || wzor.cloneNode(true), a = $('a', li);
      if (!jest) { li.classList.remove('v'); patrz(li); }                    // nowa usługa z panelu też wjeżdża sama
      a.dataset.usluga = u.id;
      $('strong', a).textContent = nazwa(u);
      $('span', a).textContent = [lam(u.desc || ''), Number(u.price) > 0 && okolo(u.duration)].filter(Boolean).join(' ');
      const c = $('em', a);
      c.dataset.cena = Number(u.price) || 0;
      if (!c.dataset.liczy) c.textContent = zl(u.price);
      return li;
    });
    if (wiersze.length !== lista.children.length || wiersze.some((w, i) => w !== lista.children[i])) lista.replaceChildren(...wiersze);
    const ceny = uslugi.map(u => Number(u.price)).filter(c => c > 0);
    if (ceny.length) $('#od-ceny').textContent = `Mogilno i\u00a0okolice, od\u00a0${zl(Math.min(...ceny))}.`;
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
  el.godziny.replaceChildren(...puste(8));
  const gotowe = api('/api/services').then(({ services, addons, workDays }) => {
    if (!services?.length) throw new Error('brak usług');
    s.uslugi = services;
    s.dodatki = addons || [];
    cennik(services);
    godzinyPracy(workDays);
    rysujUslugi();
    if (!s.usluga) wybierzUsluge(services[0].id);
  }).catch(() => pokaz('awaria'));
  if (location.hash === '#rezerwacja') otworz();
})();
