# Ordle

Et dansk Wordle som ren statisk webapp — ingen backend, ingen build, ingen afhængigheder.
Bygget til touch på iPhone og iPad, og kan lægges på hjemmeskærmen og spilles offline.

Spil det på **<https://larsarnth.github.io/ordle/>**

## Spilleregler

Gæt det skjulte danske ord på **fem bogstaver**. Du har **seks forsøg**.
Hvert gæt skal være et rigtigt ord. Efter hvert gæt farves felterne:

* **grøn** — bogstavet er rigtigt og står på rette plads
* **gul** — bogstavet er i ordet, men på en anden plads
* **grå** — bogstavet er slet ikke i ordet

**Æ, Ø og Å** er helt almindelige bogstaver her og kan sagtens indgå.

### Dubletter

Går et bogstav igen, farves det kun så mange gange, som det faktisk findes i facit.
Farvelægningen kører i to gennemløb: først markeres alle grønne, og de bogstaver de
bruger trækkes fra beholdningen; derefter uddeles gult, så længe der er forekomster
tilbage. Uden det første gennemløb ville `SEELE` mod facit `SELEN` give tre gule E'er
i stedet for ét.

| gæt | facit | resultat | |
|---|---|---|---|
| `SEELE` | `SELEN` | 🟩🟩🟨🟨⬜ | facit har to E; ét bliver grønt, ét gult, det sidste gråt |
| `TÆTTE` | `TÅGET` | 🟩⬜🟨⬜🟨 | tre T i gættet, to i facit |
| `PAPPA` | `PAPIR` | 🟩🟩🟩⬜⬜ | begge P i facit er brugt grønt, det fjerde bliver gråt |
| `SASSE` | `KASSE` | ⬜🟩🟩🟩🟩 | første S gråt, for begge S i facit er allerede grønne |
| `BANER` | `BANAN` | 🟩🟩🟩⬜⬜ | ét N i gættet mod to i facit |

Tabellen står som køretest i `test/test-game.js`.

### To tilstande

* **Dagens ord** — alle får samme ord samme dag. Ordet udledes af datoen, så det
  virker helt uden server. Kun dagens ord tæller med i statistikken.
* **Fri leg** — et nyt tilfældigt ord, så tit du vil.

## Filer

```
index.html              markup + metatags til iOS
styles.css              tema, layout, animationer
js/game.js              spil-logik uden DOM (kan testes for sig)
js/ui.js                tegning, input, animationer
js/storage.js           samtykke + lagring
js/audio.js             lydeffekter genereret med WebAudio
js/words-solutions.js   facitliste (1080 ord)
js/words-allowed.js     tilladte gæt (9820 ordformer)
sw.js                   service worker (offline)
manifest.webmanifest    PWA-manifest
icons/                  app-ikoner
test/test-game.js       testtabel for logikken (node, ikke en del af spillet)
```

Klassiske `<script>`-tags, ingen moduler og ingen `fetch`, så `index.html` kan åbnes
direkte fra filsystemet. Alle stier er relative, så det virker også i en undermappe.

## Ordlisten

**Kilde:** [Stavekontrolden](http://www.stavekontrolden.dk) — hunspell-ordbogen `da_DK`,
© 2020 Foreningen for frit tilgængelige sprogværktøjer, bygget på data fra
[Det Danske Sprog- og Litteraturselskab](https://dsl.dk).
Hentet fra [LibreOffice/dictionaries](https://github.com/LibreOffice/dictionaries/tree/master/da_DK).

**Licens:** trelicenseret under [GNU GPL 2.0](https://www.gnu.org/licenses/gpl-2.0.html),
[GNU LGPL 2.1](https://www.gnu.org/licenses/lgpl-2.1.html) og
[Mozilla MPL 1.1](https://www.mozilla.org/en-US/MPL/1.1/).

Til at rangere ordene efter hvor almindelige de er, er brugt
[hermitdave/FrequencyWords](https://github.com/hermitdave/FrequencyWords) (`da_50k`,
MIT-licens, bygget på OpenSubtitles).

### Sådan er listerne lavet

Hunspell gemmer kun grundformer plus affiksregler, og reglerne er *kædede* — den
tilføjede endelse bærer selv nye flag. Ordformerne er derfor foldet ud rekursivt.
Uregelmæssige former (`havde`, `sagde`, `kunne`) ligger slet ikke i affiksreglerne,
men i morfologifeltet `al:`, og er høstet derfra. Uden begge dele mangler nogle af
de allermest almindelige danske ord.

Derefter: filtreret til præcis fem bogstaver i `a-zæøå`, dubletter fjernet, og ord
der *kun* optræder med stort begyndelsesbogstav kasseret som egennavne — mens ord som
også findes som almindeligt opslag (`bjørn`, `bager`, `bonde`) er beholdt.

* **Tilladte gæt** — 9820 ordformer. Bevidst rundhåndet, så rimelige gæt ikke afvises.
* **Facit** — 1080 ord. Krydset med frekvenslisten og derefter luget i hånden:
  bandeord, egennavne, forkortelser, uindarbejdede engelske låneord og kluntede
  bøjninger er pillet ud. Kvalitet er prioriteret over antal.

Begge lister ligger som almindelige `.js`-filer, der sætter en global variabel, så alt
kan køre fra `file://` uden `fetch`.

Teksten er forskudt 13 pladser i det danske alfabet, så dagens ord ikke står i klartekst
i devtools. Det er **ikke** sikkerhed — i en statisk app kan ordet altid findes af den
der gider. Det er kun en spærre mod et tilfældigt kig.

Facitlisten er blandet én gang for alle med fast seed, så rækkefølgen ikke følger
alfabetet. Rækkefølgen må aldrig ændres, for så skifter alle tidligere dages ord.

## Dagens ord

Dagsnummeret er antal døgn siden **26. juli 2026** (= Ordle nr. 1) og slår op i
facitlisten. Datoen læses af enhedens egen kalender, så ordet skifter ved lokal
midnat i stedet for på et UTC-tidspunkt midt om aftenen. Der er 1080 ord, så listen
rækker knap tre år, hvorefter den går forfra.

## Kør lokalt

```bash
python3 -m http.server 4174
```

Åbn så <http://localhost:4174>. (`index.html` virker også direkte fra filsystemet,
men service worker og offline-tilstand kræver http.)

Test af logikken:

```bash
node test/test-game.js
```

## Udgivelse

> **Husk at tælle `CACHE` op i `sw.js` ved hver udgivelse.**
> Service workeren er cache-first, så uden et nyt cache-navn bliver folk siddende
> med den gamle version — også selvom filerne på serveren er skiftet ud.

Alt er statiske filer, så mappen kan lægges direkte på en gratis host:

* **GitHub Pages** — Pages er slået til for `main` / rod i dette repo.
* **Netlify / Cloudflare Pages** — træk mappen ind, ingen build-kommando, publish-mappen er roden.

Ordle ligger bevidst i sit eget repo, adskilt fra [Taltræf](https://larsarnth.github.io/taltraef/),
så den allerede delte Taltræf-URL ikke går i stykker. `storage.js`, `audio.js`, `sw.js` og
skallen i `styles.css` er holdt så tæt på Taltræfs som muligt, så de to spil senere kan
samles i ét repo med en fælles `kit/`-mappe. Lagringsnøglerne er præfikset `or_` (Taltræf
bruger `nm_`), så de to spil ikke træder hinanden over tæerne, hvis de en dag deler domæne.

## Lagring og privatliv

Spillet spørger første gang, om det må gemme noget. Siger du ja, gemmes igangværende
spil, statistik og indstillinger i `localStorage` (med cookies som fallback hvis
`localStorage` ikke er tilgængeligt). Selve ja/nej-svaret ligger altid i en cookie, så
et «nej tak» kan huskes uden at gemme mere.

Der er ingen server, ingen sporing og ingen tredjeparter — intet forlader enheden.
Delteksten er et emoji-gitter uden bogstaver, så den røber ikke ordet.
«Slet gemte data» i menuen fjerner det hele igen.

## Tilgængelighed

Skærmtastaturets taster er mindst 44 px høje. Farveblind-tilstand bytter grøn og gul
ud med orange og blå. Felterne har `aria-label` med bogstav og status, så en
skærmlæser kan følge med. På en Mac kan spillet klares med det fysiske tastatur.
`prefers-reduced-motion` slår animationerne fra.

## Føj til hjemmeskærmen (iOS)

Safari → Del → *Føj til hjemmeskærm*. Så kører spillet i fuld skærm uden browserlinje
og virker uden netforbindelse.
