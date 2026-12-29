/* =========================================================
   Scena na górze strony: gotowe klatki 3D przewijane razem ze stroną.
   Klatki leżą w assets/scena/k (poziome) i assets/scena/t (pionowe, telefon).
   Obraz między dwiema klatkami dorysowuje karta graficzna: mapa ruchu (ruch.webp)
   mówi, dokąd przesuwa się każdy kawałek obrazu, więc przewijanie jest płynne.
   Klatki są zapisane jak krótkie filmy (*.bin, H.264, po cztery w pliku). Rozpakowuje je sprzętowo karta graficzna,
   jedna trwa 1-2 ms, więc scena jest płynna także na słabszym telefonie. Przeglądarka, która tego nie umie,
   bierze te same klatki jako zwykłe obrazy (*.avif).
   Wszystkie są też w małym rozmiarze na trzech arkuszach (male-*.avif). Pokazują się tylko wtedy, gdy ktoś
   przewija, zanim pobiorą się duże.
   Struga wody i jej bryzgi rysuje karta graficzna na żywo.
   ========================================================= */
const Scena = (() => {
  'use strict';
  // ile klatek ma które ujęcie: światło, brud, czyste, dojazd, maska, zachód
  const ILE = { s: 16, b: 1, c: 1, d: 72, m: 72, z: 48 };
  const VS = 'attribute vec2 a;varying vec2 v;void main(){v=a*.5+.5;v.y=1.-v.y;gl_Position=vec4(a,0.,1.);}';
  const FS = `precision highp float;
varying vec2 v;
uniform sampler2D uA,uB,uR,uL,uS;
uniform vec4 uOA,uOB;          // gdzie w teksturze leży klatka: duża zajmuje całą, mała jeden kafelek arkusza
uniform vec2 uPol;             // margines kafelka małej klatki, żeby nie zaglądać do sąsiedniej (przy dużych 0)
vec3 cA(vec2 p){return texture2D(uA,uOA.xy+clamp(p,uPol,1.-uPol)*uOA.zw).rgb;}
vec3 cB(vec2 p){return texture2D(uB,uOB.xy+clamp(p,uPol,1.-uPol)*uOB.zw).rgb;}
uniform vec4 uKadr;            // wycinek obrazu: początek i rozmiar
uniform float uMix,uX,uJest,uT,uAsp,uDno;
uniform vec4 uKafel;           // kafelek mapy ruchu: początek i rozmiar
uniform vec4 uRuch;            // największy ruch w poziomie i pionie, pół oczka kafelka
uniform vec2 uMam;             // które z dwóch klatek są już wczytane
uniform vec4 uK[4];            // kula w A i B, jej odbicie w A i B: środek i promienie
uniform vec4 uTa;              // tarcza polerki: ile szerokości ekranu ma metr (stała i na wiersz), gdzie jest, jasność łuków (ujemna: nie ten moment)
uniform vec4 uTx;              // obraz łuków: od i do ilu metrów, od którego wiersza; siła rysek
uniform vec4 uTp;              // przód tarczy: za nim lakier jest już gładki
float h1(float n){return fract(sin(n*127.1)*43758.5453);}
float h2(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}
// oś strugi: lekkie S, które powoli się kołysze
float os(float y){return uX+(.0085*sin(y*4.3+uT*.9)+.0032*sin(y*11.-uT*1.7))/uAsp*1.6;}
// koraliki piany spadające w dół; w = szerokość kolumny, g = gęstość
float koral(vec2 p,float kol,float rz,float v0,float z){
  vec2 q=vec2(p.x*kol,p.y*rz-uT*v0);q.x+=.35*sin(q.y*.7+z);
  vec2 c=floor(q),f=fract(q)-.5;float r=h2(c+z);
  vec2 o=(vec2(h2(c+z+3.1),h2(c+z+7.7))-.5)*.55;float d=length((f-o)*vec2(1.,.82));
  float s=.13+.30*r;return smoothstep(s,s*.30,d)*(.30+.95*pow(h2(c+z+floor(uT*9.+r*7.)),2.2));}
// ile wart jest punkt pobrany przy samym brzegu klatki (za brzegiem nie ma obrazu)
float wart(vec2 p){vec2 q=min(p,1.-p);return clamp((min(q.x,q.y)+.004)/.012,0.,1.);}
float kolo(vec4 k,vec2 p){return length((p-k.xy)/k.zw);}
vec3 zKlatek(vec2 pa,vec2 pb,float wa,float wb){
  float m=wb/(wa+wb);return mix(cA(pa),cB(pb),m);}
// kula (albo jej odbicie) w drodze z miejsca A do miejsca B
vec3 kula(vec3 tlo,vec4 a,vec4 b,vec2 uv){
  vec4 k=mix(a,b,uMix);vec2 q=(uv-k.xy)/k.zw;float d=length(q);
  if(d>1.035)return tlo;
  return mix(tlo,zKlatek(a.xy+q*a.zw,b.xy+q*b.zw,(1.-uMix+1e-4)*uMam.x,(uMix+1e-4)*uMam.y),smoothstep(1.035,.995,d));}
// obraz w chwili uMix między klatką A i B
vec3 pomiedzy(vec2 uv){
  vec2 r=(texture2D(uR,uKafel.xy+clamp(uv,uRuch.zw,1.-uRuch.zw)*uKafel.zw).rg*255.-128.)/127.*uRuch.xy;
  vec2 pa=uv-uMix*r,pb=uv+(1.-uMix)*r;
  float wa=wart(pa)*(1.-uMix),wb=wart(pb)*uMix;
  if(uK[0].z>0.){                    // tło spod kuli bierzemy z tej klatki, w której nic go nie zasłania
    wa*=smoothstep(1.00,1.05,min(kolo(uK[0],pa),kolo(uK[2],pa)));
    wb*=smoothstep(1.00,1.05,min(kolo(uK[1],pb),kolo(uK[3],pb)));}
  vec3 o=zKlatek(pa,pb,(wa+1e-4)*uMam.x,(wb+1e-4)*uMam.y);
  if(uK[0].z>0.){o=kula(o,uK[2],uK[3],uv);o=kula(o,uK[0],uK[1],uv);}
  return o;}
void main(){
  vec2 uv=uKadr.xy+v*uKadr.zw;
  vec3 a=cA(uv);
  vec3 kol=a;
  if(uMix>0.&&uJest<.5)kol=uRuch.x>0.?pomiedzy(uv):mix(a,cB(uv),uMix);
  if(uTa.w>=0.){
    float X=(uv.x-.5)/(uTa.x+uTa.y*uv.y)-uTa.z;
    float ry=texture2D(uS,uv).r*uTx.w*smoothstep(0.,.008,X-sqrt(max(0.,uTp.x+uv.y*(uTp.y+uv.y*(uTp.z+uv.y*uTp.w)))));
    kol+=ry*(1.-kol);
    float lu=texture2D(uL,vec2((X-uTx.x)/(uTx.y-uTx.x),(uv.y-uTx.z)/(1.-uTx.z))).r*uTa.w*step(uTx.z,uv.y);
    kol*=1.-pow(min(lu/.8,1.),2.6);
    kol+=lu*vec3(1.,.99,.975)*(1.-kol);
  }
  if(uJest>.5){
    float y=v.y,x0=os(min(y,uDno));
    float dx=(v.x-x0)*uAsp;                       // odległość od strugi w wysokościach ekranu
    float brzeg=.004+.010*n1(y*26.+uT*2.);
    vec3 br=texture2D(uB,uv).rgb;                 // A: czyste, B: brudne
    float lewo=smoothstep(brzeg,-brzeg,dx+.003);
    kol=mix(br,a,lewo);
    float wNad=smoothstep(uDno+.012,uDno-.004,y);
    // świeżo zmyte: krótki mokry połysk ze strużkami
    float za=exp(dx/.055)*step(dx,0.);
    float struz=n1(v.x*uAsp*150.)*n1(v.x*uAsp*61.+4.)*(.55+.45*n1(y*9.-uT*3.4+v.x*70.));
    kol+=kol*za*struz*.8*wNad+vec3(.80,.86,.90)*za*struz*.014*wNad;
    // miękka poświata, biała jak woda w świetle lamp
    float wask=clamp(.55+.375*uAsp,.72,1.);            // na telefonie struga jest cieńsza
    float w=.0112*wask;float mg=exp(-dx*dx/(.0009*wask*wask)),mg2=exp(-abs(dx)/(.075*wask));
    kol+=(vec3(.90,.95,1.)*mg*.13+vec3(.80,.90,1.)*mg2*.022)*wNad;
    // drobiazgi liczone tylko przy samej strudze, dalej i tak ich nie widać
    if(abs(dx)<.12){
      // rdzeń strugi: biała piana, w niej błyszczące koraliki
      float sz=w*(.60+.46*n1(y*19.-uT*4.2)+.30*n1(y*53.-uT*9.5));
      float t=dx/sz,ob=clamp(1.-t*t,0.,1.);
      float rdz=smoothstep(1.12,.55,abs(t));
      float p1=koral(vec2(t*.5+.5,y),3.2,88.,27.,1.),p2=koral(vec2(t*.5+.5,y),5.,150.,41.,5.),p3=koral(vec2(t*.5+.5,y),2.3,58.,21.,9.);
      float pian=.64+.30*sqrt(ob)+.22*n1(y*72.-uT*14.+t*2.)-.20*n1(y*31.-uT*6.+5.);
      vec3 pi=vec3(.90,.94,.96)*pian+vec3(1.)*(p1*.55+p2*.42+p3*.45);
      kol=mix(kol,min(pi,vec3(1.25)),rdz*wNad*(.72+.28*ob));
      // piana na brzegach: drobne oczka, coraz rzadsze
      float br2=exp(-pow(abs(dx)/(w*1.75),2.))*wNad;
      float o1=koral(vec2(dx*95.,y),1.6,120.,33.,17.),o2=koral(vec2(dx*62.,y),1.5,78.,25.,23.);
      kol+=vec3(.94,.97,1.)*(o1*.55+o2*.55)*br2*(1.-rdz*.7);
      // pojedyncze krople odrywające się od strugi
      float ro=exp(-abs(dx)/.024)*wNad;
      float k1=koral(vec2(dx*30.,y),1.5,46.,19.,13.),k2=koral(vec2(dx*46.,y),1.2,30.,15.,21.);
      kol+=vec3(.95,.98,1.)*(k1*.42+k2*.36)*ro*step(.60,h2(floor(vec2(dx*45.,y*46.-uT*19.))));
      // drobny rozprysk na podłodze i długie, miękkie odbicie aż do dołu ekranu
      vec2 q=vec2(dx,(y-uDno)*2.6);float r=length(q);
      float bry=exp(-r*r/(.017*.017));
      kol+=vec3(.92,.96,.98)*bry*(.26+.50*koral(vec2(dx*34.,y*1.3),1.6,60.,-7.,31.));
      float sk=koral(vec2(dx*26.,y*1.0),1.3,34.,9.,41.)*exp(-pow(dx/.055,2.))*exp(-pow((y-uDno+.018)/.030,2.));
      kol+=vec3(.95,.98,1.)*sk*.42;
      float od=smoothstep(uDno-.006,uDno+.016,y)*exp(-(y-uDno)/.17);
      kol+=vec3(.92,.95,.97)*od*exp(-dx*dx/(.0105*.0105))*(.30+.10*n1(y*70.-uT*6.));
    }
  }
  gl_FragColor=vec4(kol+(h2(gl_FragCoord.xy*.73)-.5)*.0085,1.);      // drobne ziarno: ciemne przejścia bez pasków
}`;

  let gl, prog, U = {}, plotno, wer = '', pion = false, szer = 0, skala = 1;
  let gniazda = [], ruch = null, gotowe = false;                                          // tekstury na karcie, mapa ruchu
  // arkusze małych klatek: ile kolumn i wierszy ma który, i rozmiar jednej klatki
  const ARK = { k: { d: [9, 8], m: [9, 8], z: [8, 6], w: 384, h: 216 }, t: { d: [12, 6], m: [12, 6], z: [8, 6], w: 216, h: 384 } };
  let male = {}, tM = {}, tryb = '';
  const plik = new Map(), mapa = new Map(), robi = new Set(), idzie = new Set();     // pobrane pliki, rozpakowane obrazy, w trakcie
  let kolejka = [], pobiera = 0, chce = [], licz = 0, poKlatce = () => {}, naBrak = () => {};
  const nazwa = (u, i) => u + String(i).padStart(2, '0');
  const WERSJA = 5;                                                         // po podmianie klatek zwiększ numer, pamięć trzyma je rok
  // Klatki z filmu leżą po cztery w pliku: pierwsza jest samodzielna, trzy następne zapisane jako różnice.
  // film: true, gdy przeglądarka je pokazuje, false, gdy scena bierze zwykłe obrazy, null, dopóki nie wiadomo
  const GR = 4;
  let film = null;
  const paczka = (u, g) => u + '-' + String(g).padStart(2, '0');
  const plikKlatki = (n) => film ? paczka(n[0], Math.floor(+n.slice(1) / GR)) : n;      // w którym pliku jest klatka n
  const adres = (n) => `assets/scena/${wer}/${n}.${n[1] === '-' ? 'bin' : 'avif'}?v=${WERSJA}`;

  function dalej() {
    while (pobiera < 8 && kolejka.length) {
      const n = kolejka.shift(), w = wer;
      if (plik.has(n) || idzie.has(n) || (n[4] === '-' && male[n[5]])) continue;
      pobiera++; idzie.add(n);
      fetch(adres(n)).then(r => { if (!r.ok) throw r; return n[1] === '-' ? r.arrayBuffer() : r.blob(); })
        .then(b => { if (w !== wer) return; if (n[4] === '-') return arkusz(n[5], b); plik.set(n, b); poKlatce(); }).catch(() => { if (w === wer) nieudane(n, w); }).finally(() => { pobiera--; idzie.delete(n); dalej(); });
    }
  }
  // plik, którego nie udało się pobrać, wraca do kolejki po 2, 6, 18 i 54 sekundach
  const blad = new Map();
  function nieudane(n, w) {
    const ile = (blad.get(n) || { ile: 0 }).ile + 1;
    blad.set(n, { ile, od: performance.now() });
    if (n === nazwa('s', 0)) naBrak();
    if (ile < 5) setTimeout(() => { if (w === wer && !plik.has(n) && !kolejka.includes(n)) { kolejka.push(n); dalej(); } }, 2000 * 3 ** (ile - 1));
  }
  // pliki potrzebne teraz wyprzedzają resztę kolejki
  function pilnie(L) {
    const t = performance.now(), swiezy = (n) => blad.has(n) && t - blad.get(n).od < 2000;
    L = [...new Set(L)].filter(n => !plik.has(n) && !idzie.has(n) && !swiezy(n));
    if (film === null || !L.length || L.every((n, i) => kolejka[i] === n)) return;
    kolejka = [...L, ...kolejka.filter(n => !L.includes(n))]; dalej();
  }
  // Najpierw światło, mycie i małe klatki, z którymi da się od razu przewinąć całość.
  // Potem duże: na komputerze od razu, na telefonie po chwili albo pierwszym przewinięciu.
  // Przy oszczędzaniu danych pobiera się tylko to, co właśnie jest potrzebne.
  let calosc = false;
  const oszczednie = () => { const c = navigator.connection; return !!c && (c.saveData || /2g|3g/.test(c.effectiveType || '')); };
  function plan() {
    const L = [nazwa('s', 0)], MALE = ['male-d', 'male-m', 'male-z'];
    if (film) {
      for (let g = 0; g * GR < ILE.s; g++) L.push(paczka('s', g));
      L.push(paczka('c', 0), paczka('b', 0), ...MALE, paczka('d', 0));
      if (calosc && !oszczednie()) for (const u of ['d', 'm', 'z']) for (let g = 0; g * GR < ILE[u]; g++) L.push(paczka(u, g));
    } else if (film === false) {
      for (const k of [4, 2, 1]) for (let i = 0; i < ILE.s; i += k) L.push(nazwa('s', i));
      L.splice(5, 0, nazwa('s', ILE.s - 1), nazwa('b', 0), nazwa('c', 0));
      L.push(...MALE);
      const co = (u, k) => { for (let i = 0; i < ILE[u]; i += k) L.push(nazwa(u, i)); L.push(nazwa(u, ILE[u] - 1)); };
      for (const k of [8, 4]) for (const u of ['d', 'm', 'z']) co(u, k);
      if (calosc) for (const u of ['d', 'm', 'z']) for (const k of oszczednie() ? [2] : [2, 1]) co(u, k);
    }
    kolejka = [...new Set(L)].filter(n => !plik.has(n));
  }
  function reszta() { if (!calosc) { calosc = true; if (wer && film !== null) { plan(); dalej(); } } }
  // bez przeliczania kolorów wgrywanie na kartę jest dwa razy szybsze; starsza przeglądarka bierze klatkę zwyczajnie
  const wprost = (b) => createImageBitmap(b, { colorSpaceConversion: 'none' }).catch(() => createImageBitmap(b));
  // Duży arkusz małych klatek wgrywa się dziesięć razy szybciej, gdy przeglądarka odda go w lżejszym zapisie (YUV).
  const lekko = async (b) => {
    const d = new ImageDecoder({ data: await b.arrayBuffer(), type: 'image/avif', colorSpaceConversion: 'none' });
    try { return (await d.decode()).image; } finally { d.close(); }
  };
  // Zwykłe obrazy rozpakowują osobne wątki, więc główny jest wolny i przewijanie nie szarpie.
  // Gdy przeglądarka na to nie pozwala, wszystko dzieje się na głównym.
  const watki = [], czeka = new Map();
  const NARAZ = (navigator.hardwareConcurrency || 4) > 6 ? 3 : 2;            // tyle obrazów rozpakowuje się naraz; więcej tylko by sobie przeszkadzało
  let zlecenie = 0, trwa = .02;                                              // trwa: ile sekund mija od zlecenia do gotowej klatki
  function zwolnij() {
    watki.splice(0).forEach(w => w.terminate());
    czeka.forEach(x => x.ok(wprost(x.b))); czeka.clear();
  }
  function zatrudnij() {
    try {
      const kod = `const wprost=${wprost},lekko=${lekko};onmessage=async({data:{id,b,l}})=>{try{const m=await(l?lekko(b).catch(()=>wprost(b)):wprost(b));postMessage({id,m},[m])}catch{postMessage({id})}}`;
      const plikWatku = URL.createObjectURL(new Blob([kod], { type: 'text/javascript' }));
      for (let i = Math.min(3, Math.max(1, (navigator.hardwareConcurrency || 4) - 1)); i > 0; i--) {
        const w = new Worker(plikWatku);
        w.onmessage = ({ data: { id, m } }) => {
          const x = czeka.get(id);
          czeka.delete(id);
          if (!x) { if (m) m.close(); }
          else if (m) x.ok(m);
          else { x.ok(wprost(x.b)); zwolnij(); }
        };
        w.onerror = w.onmessageerror = zwolnij;
        watki.push(w);
      }
    } catch { zwolnij(); }
  }
  const otworz = (b, l) => !watki.length ? wprost(b) : new Promise((ok) => {
    const id = ++zlecenie;
    czeka.set(id, { ok, b });
    watki[id % watki.length].postMessage({ id, b, l });
  });

  // Film: klatki idą do dekodera po kolei, a gotowe od razu na kartę
  const USTAW = { codec: 'avc1.640028', optimizeForLatency: true, colorSpace: { matrix: 'bt709', primaries: 'bt709', transfer: 'iec61966-2-1', fullRange: false } };
  const wDrodze = new Map();                                                 // klatki zlecone dekoderowi
  let dek = null, stoiNa = null, bledy = 0, ponaglenie = 0, roznica = -1;                    // stoiNa: ostatnio zlecona klatka, od niej można iść dalej
  function zepsuty() {
    try { dek.close(); } catch { /* już zamknięty */ }
    dek = stoiNa = null; wDrodze.clear();
    if (++bledy > 3 && film) { film = false; plan(); dalej(); }                // nie da się: od teraz zwykłe obrazy
    poKlatce();
  }
  // niektóre dekodery oddają klatkę dopiero po następnej; gdy nic nie przychodzi, trzeba poprosić
  function ponaglij() {
    clearTimeout(ponaglenie);
    if (wDrodze.size) ponaglenie = setTimeout(() => {
      const d = dek, ost = zlecenie; stoiNa = null;
      if (d) d.flush().then(() => { wDrodze.forEach((x, id) => { if (id <= ost) wDrodze.delete(id); }); poKlatce(); }).catch(() => {});
    }, 90);
  }
  function odbierz(k) {
    const id = Math.round(k.timestamp / 33333), x = wDrodze.get(id);
    wDrodze.delete(id); bledy = 0; ponaglij();
    if (x) {
      trwa += (Math.min(.4, (performance.now() - x.od) / 1000) - trwa) * .15;
      if (x.w === wer && !gniazda.some(g => g.n === x.n)) wgraj(x.n, k);
    }
    k.close();
    if (x) poKlatce();
  }
  function zFilmu(n) {
    const u = n[0], i = +n.slice(1), g = Math.floor(i / GR), P = plik.get(paczka(u, g));
    if (!P || wDrodze.size > 7) return;
    for (const x of wDrodze.values()) if (x.n === n && x.w === wer) return;
    try {
      if (!dek || dek.state === 'closed') { dek = new VideoDecoder({ output: odbierz, error: zepsuty }); dek.configure(USTAW); stoiNa = null; }
      const L = new Uint32Array(P, 0, 1 + new Uint32Array(P, 0, 1)[0]);
      let k = g * GR;
      if (stoiNa && stoiNa.u === u && stoiNa.w === wer && stoiNa.i >= k && stoiNa.i < i) k = stoiNa.i + 1;   // dekoder jest już w tej paczce
      for (; k <= i; k++) {
        const q = k % GR, id = ++zlecenie, od = L.byteLength + L.subarray(1, 1 + q).reduce((a, b) => a + b, 0);
        wDrodze.set(id, { n: nazwa(u, k), w: wer, od: performance.now() });
        dek.decode(new EncodedVideoChunk({ type: q ? 'delta' : 'key', timestamp: id * 33333, duration: 33333, data: new Uint8Array(P, od, L[1 + q]) }));
      }
      stoiNa = { u, i, w: wer }; ponaglij();
    } catch { zepsuty(); }
  }
  // Czy ta przeglądarka i karta pokazują klatkę z filmu w dobrych kolorach: porównuje reflektory i podłogę z tą samą klatką otwartą zwyczajnie.
  async function umieFilm() {
    if (!window.VideoDecoder || !(await VideoDecoder.isConfigSupported(USTAW)).supported) return false;
    const w = wer, n = paczka('s', 0), P = await (await fetch(adres(n))).arrayBuffer();
    if (w !== wer) return umieFilm();
    plik.set(n, P);
    const wzor = await wprost(plik.get(nazwa('s', 0)) || await (await fetch(adres(nazwa('s', 0)))).blob());
    const L = new Uint32Array(P, 0, 2), W = wzor.width, Y = [pion ? .557 : .504, .8].map(y => Math.round(wzor.height * y) - 4);
    const k = await new Promise((ok, zle) => {
      const d = new VideoDecoder({ output: ok, error: zle });
      d.configure(USTAW); d.decode(new EncodedVideoChunk({ type: 'key', timestamp: 0, data: new Uint8Array(P, 4 + 4 * new Uint32Array(P, 0, 1)[0], L[1]) }));
      d.flush().then(() => { d.close(); zle(); }, zle); setTimeout(zle, 4000);
    });
    const fb = gl.createFramebuffer(), t = teks();
    const pas = (obraz) => {
      const q = new Uint8Array(W * 8 * 4 * 2);
      gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, obraz);
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
      Y.forEach((y, i) => gl.readPixels(0, y, W, 8, gl.RGBA, gl.UNSIGNED_BYTE, q.subarray(i * W * 32)));
      return q;
    };
    try {
      const p = pas(wzor), q = pas(k);
      let jasno = 0; roznica = 0;
      for (let i = 0; i < p.length; i++) if (i % 4 < 3) { roznica += Math.abs(p[i] - q[i]); jasno = Math.max(jasno, p[i]); }
      roznica /= p.length * .75;
      return gl.getError() === gl.NO_ERROR && jasno > 120 && roznica < 3;
    } finally { k.close(); wzor.close(); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteTexture(t); }
  }

  const pobrana = (n) => plik.has(plikKlatki(n));
  async function rozpakuj(n) {
    if (jestem(n)) return;
    if (!pobrana(n)) return;
    if (film) { zFilmu(n); return; }
    if (robi.has(n) || robi.size >= NARAZ) return;
    robi.add(n);
    const w = wer, od = performance.now();
    try {
      const m = await otworz(plik.get(n));
      if (w !== wer) { m.close(); return; }
      trwa += (Math.min(.4, (performance.now() - od) / 1000) - trwa) * .15;
      mapa.set(n, { m, t: ++licz });
      if (mapa.size > 16) [...mapa].filter(([k]) => !chce.includes(k)).sort((a, b) => a[1].t - b[1].t).slice(0, mapa.size - 16).forEach(([k, x]) => { x.m.close(); mapa.delete(k); });
      poKlatce();
    } catch { plik.delete(n); } finally { robi.delete(n); }
  }
  // najbliższa klatka tego ujęcia, która jest pod ręką
  function blisko(u, i, jaka) {
    for (let d = 0; d < ILE[u]; d++) for (const j of d ? [i - d, i + d] : [i]) if (j >= 0 && j < ILE[u] && jaka(nazwa(u, j))) return nazwa(u, j);
    return null;
  }

  // arkusz małych klatek jednego ujęcia idzie na kartę w całości
  async function arkusz(u, b) {
    const w = wer, a = ARK[w], [kol, rz] = a[u];
    if (gl.getParameter(gl.MAX_TEXTURE_SIZE) < Math.max(kol * a.w, rz * a.h)) return;
    const m = await otworz(b, film);
    if (w !== wer) { m.close(); return; }
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, tM[u] = tM[u] || teks());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, m); m.close();
    male[u] = { t: tM[u], kaf: (i) => [i % kol / kol, Math.floor(i / kol) / rz, 1 / kol, 1 / rz], pol: [1.5 / a.w, 1.5 / a.h] };
    poKlatce();
  }

  let tR, tL, tS, warstwy = false;
  // nowa tekstura powstaje na miejscu roboczym (3), żeby nie odpiąć mapy ruchu ani warstw
  const teks = () => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, w] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR]]) gl.texParameteri(gl.TEXTURE_2D, k, w); return t; };
  // Klatka idzie na kartę na miejsce najdawniej używanej. Nigdy na miejsce klatek `zostaw`,
  // a tych, które zaraz się przydadzą, tylko wtedy, gdy innych już nie ma.
  let wgrane = 0, naEkranie = [];
  function wgraj(n, m, ...zostaw) {
    const W = m.displayWidth || m.width, H = m.displayHeight || m.height;
    const g = gniazda.filter(x => !zostaw.includes(x.n) && !naEkranie.includes(x.n)).reduce((a, b) => (chce.includes(a.n) - chce.includes(b.n) || a.kiedy - b.kiedy) > 0 ? b : a);
    if (m.displayWidth && g.n && chce.includes(g.n) && !chce.includes(n)) return null;
    gl.activeTexture(gl.TEXTURE3); gl.bindTexture(gl.TEXTURE_2D, g.t);
    if (!m.displayWidth && g.w === W && g.h === H) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, m);
    else { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, m); g.w = W; g.h = H; }
    g.n = n; g.kiedy = ++licz; wgrane++;
    return g;
  }
  // tekstura z klatką n
  function wloz(n, ...zostaw) {
    const g = gniazda.find(x => x.n === n) || wgraj(n, mapa.get(n).m, ...zostaw);
    g.kiedy = ++licz;
    if (mapa.has(n)) mapa.get(n).t = licz;
    return g.t;
  }
  const jestem = (n) => mapa.has(n) || gniazda.some(x => x.n === n);
  // dodatki do klatek: mapa ruchu (kafelek na każdą parę sąsiednich klatek), a potem ryski i łuki polerki
  async function wezRuch(proba = 0) {
    const w = wer, wez = (n) => fetch(`assets/scena/${w}/${n}?v=${WERSJA}`).then(x => { if (!x.ok) throw x; return x; });
    const obraz = async (n) => { const b = await (await wez(n)).blob(); return createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }).catch(() => createImageBitmap(b)); };
    const naKarte = (nr, t, m, rodzaj) => {
      gl.activeTexture(gl.TEXTURE0 + nr); gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texImage2D(gl.TEXTURE_2D, 0, rodzaj, rodzaj, gl.UNSIGNED_BYTE, m); m.close();
    };
    try {
      const [opis, m] = await Promise.all([wez('ruch.json').then(x => x.json()), obraz('ruch.webp')]);
      if (w !== wer) return;
      const W = m.width, H = m.height;
      naKarte(5, tR, m, gl.RGB); ruch = { ...opis, W, H }; poKlatce();
      const [l, y] = await Promise.all([obraz('luki.webp'), obraz('rysy.webp')]);
      if (w !== wer) return;
      naKarte(6, tL, l, gl.LUMINANCE); naKarte(7, tS, y, gl.LUMINANCE); warstwy = true; poKlatce();
    } catch {                                                                // bez mapy zostaje najbliższa klatka, bez warstw sam gładki lakier
      if (proba < 4) setTimeout(() => { if (w === wer) wezRuch(proba + 1); }, 2000 * 3 ** proba);
    }
  }

  // co ma być na ekranie: { u, i, j, mix, mycie }; zwraca true, gdy pokazano dokładnie to
  const CALA = [0, 0, 1, 1];
  // klatka j ujęcia u; za końcem ujęcia zaczyna się następne, przed początkiem jest koniec poprzedniego
  const OBOK = { d: [null, 'm'], m: ['d', 'z'], z: ['m', null] };
  function dalsza(u, j) {
    if (j >= 0 && j < ILE[u]) return nazwa(u, j);
    if (u === 'd' && j < 0) return nazwa(j < -1 ? 'b' : 'c', 0);
    const s = OBOK[u] && OBOK[u][j < 0 ? 0 : 1];
    return s && nazwa(s, j < 0 ? ILE[s] + j : j - ILE[u]);
  }
  let tempo = 0, ost = null;                                                 // ile klatek na sekundę mija przy tym przewijaniu
  function rysuj(o, czas) {
    if (!gl) return true;
    wgrane = 0;
    let a, b, mix = o.mix || 0, dokladnie, para = 0, mam = [1, 1], minie = 0, zdazy;
    if (o.mycie != null) { a = nazwa('c', 0); b = nazwa('b', 0); chce = [a, b, nazwa('s', ILE.s - 1), nazwa('d', 0), nazwa('d', 1)]; pilnie(chce.map(plikKlatki)); }
    else {
      a = nazwa(o.u, o.i); b = mix > 0 ? nazwa(o.u, o.j) : a;
      const x = o.i + mix, k0 = o.kier || 1, j0 = k0 > 0 ? o.i : o.j ?? o.i;
      if (ost && ost.u === o.u && czas > ost.czas && czas - ost.czas < .2) tempo += (Math.abs(x - ost.x) / (czas - ost.czas) - tempo) * .3; else tempo = 0;
      ost = { u: o.u, x, czas };
      // co przyda się za chwilę: więcej w stronę ruchu; gdy klatki przychodzą za wolno, co druga
      const sk = !film && tempo > .8 * NARAZ / trwa ? 2 : 1, od = sk > 1 ? (k0 > 0 ? Math.ceil(j0 / sk) : Math.floor(j0 / sk)) * sk : j0, d = o.dokad;
      minie = tempo * trwa;                                                  // tyle klatek minie, zanim zamówiona będzie gotowa
      const ile = Math.min(film ? 7 : 9, 4 + Math.ceil(minie / sk));
      chce = [a, b];
      for (let k = 1; k <= ile; k++) chce.push(dalsza(o.u, od + k * k0 * sk));
      chce = [...new Set([...chce, dalsza(o.u, od - k0 * sk)])].filter(Boolean);
      if (d && d.mycie == null && !film) chce.push(nazwa(d.u, d.i));           // tu strona stanie
      pilnie([...chce, ...d && d.mycie == null ? [nazwa(d.u, d.i)] : []].map(plikKlatki));
      zdazy = (n) => n[0] !== o.u || (+n.slice(1) - x) * k0 >= minie * .9;
    }
    // najpierw klatki, które zdążą na swoją chwilę, potem reszta
    if (minie > .7) { chce.filter(zdazy).forEach(rozpakuj); chce.forEach(rozpakuj); } else chce.forEach(rozpakuj);
    dokladnie = jestem(a) && jestem(b);
    const ark = o.mycie == null && !jestem(a) && !jestem(b) && male[o.u];
    let tA, tB, oA = CALA, oB = CALA;
    if (ark) {                                                               // dużych jeszcze nie ma: małe z arkusza
      tryb = 'male'; dokladnie = false; tA = tB = ark.t; oA = ark.kaf(o.i); oB = ark.kaf(o.j ?? o.i); para = ruch && mix > 0 ? 1 : 0;
    } else {
      tryb = 'duze';
      if (o.mycie != null) { if (!dokladnie) { if (!jestem(b)) return false; a = b; } }
      else if (o.u !== 's' && mix > 0) {
        if (ruch && (jestem(a) || jestem(b))) { para = 1; mam = [jestem(a) ? 1 : 0, jestem(b) ? 1 : 0]; if (!mam[0]) a = b; if (!mam[1]) b = a; }   // z jednej klatki też da się przesunąć obraz
        else { a = b = mix < .5 ? a : b; mix = 0; if (ruch) dokladnie = false; }
      }
      if (o.mycie == null && !jestem(a)) { tryb = 'blisko'; const z = blisko(o.u, o.i, pobrana); if (z && z !== a) rozpakuj(z); a = blisko(o.u, o.i, jestem); if (!a) return false; b = a; mix = para = 0; dokladnie = false; }
      if (!jestem(b)) { b = a; mix = para = 0; }
      naEkranie = [a, b];
      tA = wloz(a, b); tB = b === a ? tA : wloz(b, a);
    }
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tA);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, tB);
    const W = plotno.width, H = plotno.height, asp = W / H, ia = pion ? .5625 : 16 / 9;
    // wypełnienie ekranu z autem w kadrze
    const sx = Math.min(1, asp / ia), sy = Math.min(1, ia / asp), fx = pion ? .51 : .50, fy = pion ? .53 : .56;
    const x0 = Math.min(1 - sx, Math.max(0, fx - sx / 2)), y0 = Math.min(1 - sy, Math.max(0, fy - sy / 2));
    const jest = o.mycie != null && a !== b;
    gl.viewport(0, 0, W, H);
    gl.uniform4f(U.uOA, ...oA); gl.uniform4f(U.uOB, ...oB);
    gl.uniform2f(U.uPol, ...(ark ? ark.pol : [0, 0]));
    if (para) {
      const { w, h, kol, s, od, kula } = ruch, nr = o.i < od[o.u][1] ? -1 : od[o.u][0] + o.i - od[o.u][1], sk = nr < 0 ? 1e-6 : s[nr], kl = o.u === 'm' && kula[o.i] && kula[o.j];
      gl.uniform4f(U.uKafel, Math.max(0, nr) % kol * w / ruch.W, Math.floor(Math.max(0, nr) / kol) * h / ruch.H, w / ruch.W, h / ruch.H);
      gl.uniform4f(U.uRuch, sk, sk * ia, .5 / w, .5 / h);
      gl.uniform2f(U.uMam, mam[0], mam[1]);
      gl.uniform4fv(U.uK, kl ? [0, 1].flatMap(k => [...kula[o.i].slice(k * 4, k * 4 + 4), ...kula[o.j].slice(k * 4, k * 4 + 4)]) : new Array(16).fill(0));
    } else gl.uniform4f(U.uRuch, 0, 0, 0, 0);
    const T = o.u === 'm' && warstwy && ruch && ruch.tarcza, x = o.i + (o.mix || 0);
    if (T && x > T.od - 1 && x < T.do + 1) {                                     // te same liczby co w scenie 3D
      const t = (x / (ILE.m - 1) - .20) / .28;
      gl.uniform4f(U.uTa, T.k[0], T.k[1], -3.05 + 4.35 * t - T.x, Math.max(0, Math.min(1, 12 * t, 12 * (1 - t))));
      gl.uniform4f(U.uTx, T.X[0], T.X[1], T.v, Math.min(1, x - T.od + 1));
      gl.uniform4f(U.uTp, ...T.f);
    } else gl.uniform4f(U.uTa, 1, 0, 0, -1);
    gl.uniform4f(U.uKadr, x0, y0, sx, sy);
    gl.uniform1f(U.uMix, jest ? 0 : mix);
    gl.uniform1f(U.uJest, jest ? 1 : 0);
    gl.uniform1f(U.uX, jest ? -.05 + 1.10 * o.mycie : 0);
    gl.uniform1f(U.uT, czas % 600);
    gl.uniform1f(U.uAsp, asp);
    gl.uniform1f(U.uDno, ((pion ? .718 : .845) - y0) / sy);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    // spokojna chwila: następne klatki idą na kartę z góry, więc żaden ekran nie wgrywa kilku naraz
    if (!wgrane) { const L = chce.slice(0, 4), n = L.find(n => mapa.has(n) && !gniazda.some(g => g.n === n)); if (n) wloz(n, a, b, ...L); }
    return dokladnie;
  }

  function rozmiar() {
    if (!plotno) return;
    const p = innerWidth / innerHeight < .85;
    // klawiatura telefonu zmienia samą wysokość: to nie powód, żeby pobierać drugi komplet klatek
    if (!wer || (p !== pion && (innerWidth !== szer || !matchMedia('(pointer:coarse)').matches))) {
      pion = p; szer = innerWidth; wer = p ? 't' : 'k';
      mapa.forEach(x => x.m.close()); mapa.clear(); plik.clear(); idzie.clear(); ruch = null; warstwy = false; male = {}; naEkranie = []; blad.clear(); gniazda.forEach(g => { g.n = ''; g.kiedy = 0; }); plan(); dalej(); if (gotowe) wezRuch();
    }
    // rozmiar z układu strony, bo na górze okno jest chwilowo pomniejszone
    plotno.style.setProperty('--px', `${1 / (devicePixelRatio || 1)}px`);
    const w = plotno.offsetWidth, h = plotno.offsetHeight, d = Math.min(devicePixelRatio || 1, pion ? 2.5 : 2) * skala, k = Math.min(1, (pion ? 1600 : 1200) / (h * d));
    const W = Math.max(1, Math.round(w * d * k)), H = Math.max(1, Math.round(h * d * k));
    if (plotno.width !== W || plotno.height !== H) { plotno.width = W; plotno.height = H; }
  }

  async function start(c) {
    plotno = c;
    gl = c.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: false });
    if (!gl || !window.createImageBitmap) { gl = null; throw new Error('brak WebGL'); }
    // karta przygotowuje program w tle, a strona w tym czasie pobiera klatki i na nic nie czeka
    prog = gl.createProgram();
    const wTle = gl.getExtension('KHR_parallel_shader_compile'), cz = [[gl.VERTEX_SHADER, VS], [gl.FRAGMENT_SHADER, FS]].map(([t, s]) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(prog, x); return x; });
    gl.linkProgram(prog);
    calosc = !oszczednie() && innerWidth / innerHeight >= .85;
    zatrudnij();
    rozmiar();
    while (wTle && !gl.isContextLost() && !gl.getProgramParameter(prog, wTle.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 8));
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { const e = new Error(cz.map(x => gl.getShaderInfoLog(x)).join() || 'link'); gl = null; throw e; }
    gl.useProgram(prog);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl.NONE);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const a = gl.getAttribLocation(prog, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    for (const n of ['uA', 'uB', 'uOA', 'uOB', 'uPol', 'uKadr', 'uMix', 'uX', 'uJest', 'uT', 'uAsp', 'uDno', 'uR', 'uKafel', 'uRuch', 'uMam', 'uK', 'uL', 'uS', 'uTa', 'uTx', 'uTp']) U[n] = gl.getUniformLocation(prog, n);
    gniazda = Array.from({ length: 5 }, () => ({ t: teks(), n: '', kiedy: 0 }));
    tR = teks(); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, tR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, 1, 1, 0, gl.RGB, gl.UNSIGNED_BYTE, new Uint8Array([128, 128, 0]));
    tL = teks(); tS = teks();
    gl.uniform1i(U.uA, 0); gl.uniform1i(U.uB, 1); gl.uniform1i(U.uR, 5); gl.uniform1i(U.uL, 6); gl.uniform1i(U.uS, 7);
    // start, gdy jest pierwsza klatka i przeglądarka umie ją otworzyć; inaczej zostaje nieruchome zdjęcie
    await new Promise((ok, zle) => {
      naBrak = () => zle(new Error('brak klatek'));
      const kon = setTimeout(naBrak, 10000);
      const spr = () => { if (plik.has(nazwa('s', 0))) { clearTimeout(kon); poKlatce = naBrak = () => {}; ok(); } };
      poKlatce = spr; spr();
    });
    gotowe = true; wezRuch();
    umieFilm().catch(() => false).then(umie => {
      film = umie; if (film) while (gniazda.length < 12) gniazda.push({ t: teks(), n: '', kiedy: 0 });
      plan(); dalej(); poKlatce();
    });
    if (!calosc) setTimeout(() => { if (!oszczednie()) reszta(); }, 2200);
  }
  return {
    ILE, start, rysuj, rozmiar, reszta,
    naKlatke: (f) => { poKlatce = f; },
    swiatloGotowe: () => film !== null && Array.from({ length: ILE.s }, (_, i) => nazwa('s', i)).filter(pobrana).length >= (film ? ILE.s : 8),
    wolniej: () => { if (skala > .8) { skala -= .1; rozmiar(); } },
    stan: () => ({ film, roznica: +roznica.toFixed(2), komplet: calosc && film !== null && !kolejka.length && !pobiera, plikow: plik.size, naKarcie: gniazda.filter(g => g.n).length, wDrodze: wDrodze.size, obrazow: mapa.size, wer, skala, ruch: !!ruch, warstwy, watki: watki.length, trwa: Math.round(trwa * 1000), male: Object.keys(male).join(''), tryb, tempo: Math.round(tempo) }),
    krok: () => film === false && calosc && oszczednie() ? 2 : 1,                              // co która klatka jest pobierana
  };
})();
