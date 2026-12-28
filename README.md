# DIAMENT | Mobile Detailing — strona + rezerwacje + panel

Kompletny mini-serwis dla firmy: strona wizytówkowa, rezerwacja terminów online
i panel administracyjny do zarządzania wizytami. Wszystko po polsku, projektowane
**mobile first** (telefon to główny ekran, desktop to dodatek).

Zero zewnętrznych bibliotek i frameworków — działa na czystym Node.js.

---

## 1. Uruchomienie

Wymagany Node.js 18 lub nowszy (masz 22 — jest OK).

```bash
npm run dev
```

Tryb pracy: serwer sam restartuje się po zapisaniu zmian w `server.js`.
Na produkcji uruchamiaj bez podglądu zmian:

```bash
npm start
```

Potem w przeglądarce:

| Co | Adres |
|---|---|
| Strona | http://localhost:3000/ |
| Panel administracyjny | http://localhost:3000/admin/ |

Zatrzymanie serwera: `Ctrl + C` w oknie terminala.

### „Port 3000 jest już zajęty"

Znaczy tyle, że serwer **już gdzieś działa** — najczęściej w innym, zapomnianym
oknie terminala. Zwykle wystarczy po prostu otworzyć http://localhost:3000/.

Jeśli chcesz zatrzymać poprzedni serwer, wklej w PowerShell:

```bash
Get-NetTCPConnection -LocalPort 3000 -State Listen | Select-Object -ExpandProperty OwningProcess | ForEach-Object { Stop-Process -Id $_ -Force }
```

Albo uruchom nowy na innym porcie:

```bash
$env:PORT=3001; npm run dev
```

### Pierwsze logowanie do panelu

Przy pierwszym starcie tworzy się konto administratora:

* **hasło domyślne: `diament2026`**

Po zalogowaniu panel wyświetli żółty pasek z przypomnieniem — wejdź w
**Ustawienia → Bezpieczeństwo** i ustaw własne hasło (min. 8 znaków).

Możesz też ustawić hasło z góry, przed pierwszym uruchomieniem:

```bash
$env:ADMIN_PASSWORD="twoje-haslo"; npm start
```

---

## 2. Co trzeba podmienić na swoje

### Ceny

Na stronie jest **prawdziwy cennik firmy**:

| Pakiet | Cena | Czas | Zakres |
|---|---|---|---|
| Odświeżenie | 200 zł | ok. 2 h | odkurzanie wnętrza, plastiki, deska rozdzielcza, ekrany, mycie szyb |
| Blask | 300 zł | ok. 3 h | Odświeżenie + niewidzialna wycieraczka + mycie zewnętrzne rinseless |
| Diament | 450 zł | ok. 5 h | Blask + woskowanie, pranie tapicerki, boczki, podsufitka, felgi i czernidło |
| Szybka sprzedaż | wycena indywidualna | ok. 6 h | Diament + sesja zdjęciowa, zdjęcia mailem w 24 h |

Dodatki: niewidzialna wycieraczka 50 zł, mycie felg 40 zł, mycie rinseless
+ woskowanie 80 zł, pranie tapicerki skórzanej 150 zł (lub 50 zł dokupione
do pakietu Diament). Dojazd: Mogilno i do 10 km w cenie, powyżej 1,50 zł/km.
Cennik dotyczy samochodów osobowych.

**Gdzie to zmieniać, gdy cennik się zmieni:** tylko w **Panel → Usługi**. Nazwy,
krótkie opisy, ceny i czas w cenniku na stronie oraz w rezerwacji podmieniają się
same. W [index.html](index.html) wpisane są te same ceny na start (zanim odpowie
serwer), więc przy dużej zmianie cennika popraw je też tam, razem ze zdaniem
o dojeździe pod listą.

Przy pakiecie nie pokazują się dodatki, które już zawiera (pole `includedIn`
w `server.js`).

W cenniku online **cena 0 znaczy „wycena indywidualna"** — tak jest ustawiony
pakiet Szybka sprzedaż. Po ustaleniu kwoty z klientem wpisz ją w panelu
w szczegółach rezerwacji (pole „Cena"), żeby poprawnie liczył się przychód.

### Zdjęcia

Na stronie jest **jedno zdjęcie przykładowe** z serwisu [Unsplash](https://unsplash.com/photos/NeH9w4CdmnA)
(licencja Unsplash: darmowa, również komercyjnie, bez obowiązku podawania autora).
To obce auto. Docelowo zastąp je własnymi realizacjami, bo to one sprzedają usługę
najlepiej.

| Pliki | Gdzie się pokazują | Rozmiar |
|---|---|---|
| `auto-1200`, `auto-1920`, `auto-2880` | czyste auto na pierwszym ekranie | 1200 / 1920 / 2880 px szerokości |
| `brud-800`, `brud-1260`, `brud-1890` | brudna warstwa, którą zmywa linia na starcie | wycinek z przezroczystością, leży dokładnie na aucie |
| `bok-przed-1200`, `bok-przed-2100`, `bok-przed-tel-1076` | suwak, lewa strona | 16:10, na telefon 0,82:1 |
| `bok-po-1200`, `bok-po-2100`, `bok-po-tel-1076` | suwak, prawa strona | jak wyżej, **ten sam kadr!** |
| `og-cover.jpg` | miniaturka przy udostępnianiu linku na FB / WhatsApp | 1200 × 630 |

Każde zdjęcie jest w dwóch formatach: `.avif` (lżejszy) i `.webp` (zapas dla starszych
przeglądarek).

**Uwaga do „przed i po":** brud na zdjęciu jest prawdziwy, a czysta wersja to retusz
tego samego zdjęcia, zrobiony na potrzeby pokazu. Prawdziwa firma musi tu dać własne
zdjęcia: oba ujęcia **z tego samego miejsca i pod tym samym kątem**, przed pracą
i po niej.

### Teksty i dane kontaktowe

Telefon, e-mail, Instagram i Facebook są wpisane w [index.html](index.html).
Jeśli coś się zmieni, wyszukaj w pliku `601 666 113` i podmień wszystkie miejsca
(telefon występuje też jako `tel:+48601666113`), a potem to samo w [main.js](assets/js/main.js).

---

## 3. Jak działa rezerwacja

Wszystko dzieje się na jednej karcie: klient wybiera **usługę, dzień i godzinę**,
podaje **imię i telefon** i dostaje potwierdzenie z numerem. Adres i auto są
opcjonalne. Rezerwacja trafia od razu do panelu ze statusem „Nowa". Kliknięcie
usługi w cenniku od razu ją wybiera i przewija do karty.

Dodatki są schowane pod przyciskiem „Dodatki". Doliczają się do ceny **i do czasu
wizyty**, więc system od razu blokuje w grafiku odpowiednio więcej miejsca. Dodatek
może mieć inną cenę w zestawie z konkretnym pakietem (np. pranie skóry kosztuje
150 zł osobno, ale 50 zł dokupione do Diamentu): ustawia się to w **Panel → Usługi
→ Dodatki**, w polach „Taniej w pakiecie".

Na pasku widać tylko dni, w których są wolne miejsca. Gdy godzin jest dużo, najpierw
pokazują się pełne, a reszta po kliknięciu „Więcej godzin".

Wolne godziny system liczy sam, na podstawie ustawień z panelu:

| Ustawienie | Co robi | Domyślnie |
|---|---|---|
| Godziny pracy | dni robocze i widełki godzin | pn–pt 8–18, sb 9–15, nd wolne |
| Co ile minut start | siatka możliwych godzin rozpoczęcia | 30 min |
| Bufor między wizytami | czas na dojazd i spakowanie sprzętu | 30 min |
| Min. wyprzedzenie | ile godzin przed wizytą można jeszcze rezerwować | 12 h |
| Maks. wizyt dziennie | zabezpieczenie przed przeładowaniem dnia | 2 |
| Rezerwacja na ile dni w przód | jak długi kalendarz widzi klient | 45 dni |
| Dni zablokowane | urlop, wolne, serwis sprzętu | — |
| Święta | ustawowo wolne w Polsce, liczone same (`jestSwieto` w `server.js`) | zawsze wolne |

System **nie pozwoli** zarezerwować terminu, który koliduje z inną wizytą
(razem z buforem) — a jeśli dwie osoby klikną ten sam termin w tej samej chwili,
druga dostanie komunikat z prośbą o wybór innej godziny.

Godziny pracy pokazane na stronie w sekcji „Kontakt" pobierają się z panelu —
zmieniasz je w jednym miejscu.

### Galeria i opinie

**Galeria** (sekcja `#galeria` w `index.html`) pokazuje prawdziwe zdjęcia DIAMENTU.
Pliki leżą w `assets/img/` jako `bmw-*`, każde w dwóch szerokościach, `.avif` i `.webp`.
Kolejne zdjęcie dodajesz, kopiując cały element `<li>` i zmieniając nazwy plików oraz opis `alt`.
Układ (`g1` do `g5`) ustawia `assets/css/style.css`.

**Opinie** (sekcja `#opinie` w `index.html`) są przykładowe i tak podpisane.
Przed oddaniem strony klientowi wstaw prawdziwe opinie i usuń podpis pod listą.

---

## 4. Panel administracyjny

Pięć zakładek, obsługa kciukiem na telefonie:

* **Dziś** — statystyki, plan dnia, nowe zgłoszenia, przypomnienia na jutro.
* **Lista** — wszystkie rezerwacje, wyszukiwarka (imię, telefon, auto, kod), filtry statusów, ręczne dodanie wizyty umówionej przez telefon.
* **Kalendarz** — miesiąc z kolorowymi kropkami, podgląd dnia, blokowanie dni wolnych.
* **Usługi** — pakiety i dodatki: nazwy, opisy, ceny, czasy, widoczność.
* **Ustawienia** — godziny pracy, zasady rezerwacji, przypomnienia SMS, dane firmy, zmiana hasła, eksport CSV.

Po kliknięciu rezerwacji otwiera się szuflada ze szczegółami: jednym tapnięciem
zadzwonisz, napiszesz na WhatsApp lub wyślesz SMS-a. Możesz zmienić termin i cenę,
dopisać notatkę wewnętrzną i ustawić status: **Nowa → Potwierdzona → Zakończona**
(albo Anulowana).

Przychód miesięczny liczy się z rezerwacji oznaczonych jako **Zakończone** —
warto je odklikiwać po każdej wizycie.

---

## 5. Przypomnienia SMS

System sam pilnuje, komu trzeba przypomnieć o wizycie. W zakładce **Dziś**,
pod nowymi zgłoszeniami, pojawia się lista jutrzejszych wizyt z **gotową treścią
wiadomości** — imię, usługa, data i godzina wstawiają się automatycznie.

Są dwa tryby (Panel → Ustawienia → Przypomnienia SMS):

**Ręczny (domyślny, za darmo).** Klikasz „Wyślij SMS" — na telefonie otwiera się
aplikacja wiadomości z już wpisaną treścią i numerem, zostaje tylko nacisnąć
„wyślij". Jest też przycisk WhatsApp. Po wysłaniu klikasz „Oznacz jako wysłane",
żeby wiedzieć, kto już dostał przypomnienie.

**Automatyczny (przez bramkę SMSAPI.pl, płatny).** Wybierasz w ustawieniach
„Automatycznie", wklejasz token API ze swojego konta w SMSAPI i serwer sam
wysyła wiadomości — codziennie po ustawionej godzinie, do wszystkich wizyt
zaplanowanych na następny dzień. Wymaga stale działającego serwera (opcja A
z punktu 7) oraz doładowanego konta w bramce; SMS-y są płatne po stronie SMSAPI.

### Treść wiadomości

Edytujesz ją w ustawieniach. Pod polem widać **podgląd na przykładowej
rezerwacji** oraz licznik znaków i liczbę SMS-ów (uwaga: polskie znaki skracają
pojedynczy SMS ze 160 do 70 znaków — wiadomość bez ogonków jest tańsza).

Dostępne znaczniki, które podmieniają się na dane klienta:

| Znacznik | Wstawia |
|---|---|
| `{imie}` | imię klienta |
| `{usluga}` | nazwa pakietu |
| `{dodatki}` | wybrane dodatki |
| `{data}` | np. „8 sierpnia" |
| `{dzien}` | np. „sobota" |
| `{godzina}` | godzina wizyty |
| `{cena}` | cena razem z dodatkami |
| `{czas}` | przewidywany czas |
| `{adres}` | adres wizyty |
| `{kod}` | kod rezerwacji |
| `{firma}`, `{telefon}` | dane firmy z ustawień |

---

## 6. Dane i kopia zapasowa

Wszystko siedzi w folderze `data/` (tworzy się sam przy pierwszym starcie):

```
data/
  bookings.json   ← rezerwacje
  settings.json   ← pakiety, dodatki, godziny pracy, przypomnienia
  admin.json      ← hash hasła + klucz sesji (nie udostępniaj!)
```

**Kopia zapasowa = skopiowanie folderu `data/`.** Warto robić to raz na jakiś czas.
Można też pobrać rezerwacje jako CSV: Panel → Ustawienia → *Pobierz rezerwacje (CSV)*
(otwiera się w Excelu).

Folder `data/` jest niedostępny z przeglądarki i pominięty w `.gitignore`.

---

## 7. Publikacja: Vercel + darmowa baza

Projekt działa w dwóch trybach, przełączanych automatycznie:

| Gdzie | Dane | Przypomnienia |
|---|---|---|
| Lokalnie (`npm run dev`) | pliki w `data/` | pętla co 15 minut |
| Vercel (`DATABASE_URL` ustawiony) | PostgreSQL | Vercel Cron, raz dziennie |

Nie musisz nic przełączać ręcznie — decyduje obecność zmiennej `DATABASE_URL`.

### Krok 1 — darmowa baza

Załóż darmowy projekt na [neon.tech](https://neon.tech) (albo [supabase.com](https://supabase.com))
i skopiuj **connection string** — długi adres zaczynający się od `postgres://` lub
`postgresql://`. W Neonie wybierz wariant **pooled** (z `-pooler` w adresie),
bo Vercel otwiera dużo krótkich połączeń.

Tabel nie musisz zakładać — utworzą się same przy pierwszym uruchomieniu.

### Krok 2 — projekt na Vercelu

Importujesz repozytorium z GitHuba i ustawiasz:

* **Framework Preset:** `Other`
* **Root Directory:** `./`
* **Build Command:** puste (nie ma żadnego budowania)

### Krok 3 — zmienne środowiskowe

W zakładce *Environment Variables* dodaj:

| Nazwa | Wartość | Po co |
|---|---|---|
| `DATABASE_URL` | connection string z Neona | tu trafiają rezerwacje |
| `ADMIN_PASSWORD` | Twoje hasło do panelu | ustawia je przy pierwszym starcie |
| `CRON_SECRET` | dowolny długi losowy ciąg | żeby nikt z zewnątrz nie odpalił wysyłki SMS |

`ADMIN_PASSWORD` działa **tylko przy pierwszym uruchomieniu**, dopóki konto nie
istnieje w bazie. Później hasło zmienia się wyłącznie przez panel.

### Krok 4 — deploy i sprawdzenie

Po wdrożeniu wejdź na `/api/services` — jeśli zobaczysz listę pakietów w JSON-ie,
baza działa. Potem zarezerwuj testowy termin i sprawdź, czy widać go w panelu.
Jeśli po odświeżeniu rezerwacja nadal tam jest, znaczy że dane naprawdę siedzą
w bazie, a nie w pamięci.

Strona działa jako **pokaz** (`POKAZ = true` w `server.js`): rezerwacje są próbne,
nie zapisują danych osób, a Google jej nie pokazuje. Dla prawdziwej firmy ustaw
`false`, a w `index.html` usuń `noindex` i informacje o pokazie oraz podmień adres
(`canonical`, `og:url`, `og:image`).

### Przypomnienia na Vercelu

Harmonogram jest w `vercel.json` — codziennie o 17:00 UTC (19:00 czasu polskiego
latem) Vercel wywołuje `/api/cron/reminders`. Godzinę zmienisz w polu `schedule`.

> **Uwaga:** darmowy plan Vercela pozwala na **jedno uruchomienie crona dziennie**
> i odpala je z pewnym opóźnieniem. Do przypomnień „dzień przed" to wystarcza.
> Sama wysyłka SMS-ów i tak wymaga płatnej bramki (patrz punkt 5) — bez tokenu
> cron kończy się komunikatem, że działa tryb ręczny, i nic nie wysyła.

### Uruchomienie na własnym serwerze (alternatywa)

Jeśli wolisz VPS zamiast Vercela: wgrywasz pliki, `npm install`, `npm start`
(najlepiej pod `pm2`, żeby wstawał po restarcie). Bez `DATABASE_URL` dane
zapisują się do plików w `data/` i wszystko działa jak lokalnie — łącznie
z pętlą przypomnień, bez potrzeby crona.

> **Ważne:** panel loguje przez ciasteczko sesyjne — udostępnij stronę **po HTTPS**.
> Vercel daje certyfikat automatycznie; na VPS użyj Let's Encrypt.

---

## 8. Struktura plików

```
index.html              strona główna
server.js               API rezerwacji, przypomnienia, serwer lokalny
lib/store.js            warstwa danych: pliki JSON albo PostgreSQL
api/index.js            wejście dla Vercela (funkcja bezstanowa)
vercel.json             routing, cron, nagłówki
package.json            skróty: npm run dev / npm start
robots.txt              zasady dla wyszukiwarek
assets/
  css/style.css         style strony
  js/main.js            menu, animacje, suwak przed i po, rezerwacja
  img/                  zdjęcia (do podmiany na własne)
  fonts/                Geist (licencja OFL), ładowany z tej strony, nie z Google
admin/
  index.html            panel administracyjny
  admin.css             style panelu
  admin.js              logika panelu
data/                   dane w trybie lokalnym (nie commitować)
```

---

## 9. Uwagi projektowe

* Jedno zdanie, jeden przycisk i jedno zdjęcie na pierwszym ekranie. Kolory: biel i czerń.
* Sprawdzone od 320 do 2560 px szerokości, bez przewijania na boki.
* Przyciski i pola mają co najmniej 44 px wysokości, a pola formularza czcionkę co najmniej 16 px,
  dzięki czemu iPhone nie przybliża ekranu przy wpisywaniu.
* Suwak działa myszką, palcem i strzałkami na klawiaturze. Ruch palcem w górę i w dół przewija stronę.
* Dni, godziny i usługi to zwykłe pola wyboru, więc całą rezerwację da się zrobić klawiaturą.
* Animacje wyłączają się same, gdy w systemie włączona jest opcja „ogranicz ruch".
* Gdy skrypt albo serwer nie odpowiada, zamiast rezerwacji widać numer telefonu.
