// Meet per les en per tabblad of het op één scherm past.
//
//   node scripts/meet-les-tabs.mjs [site-id] [--json] [--les=<stuk van het pad>] [--tegelijk=4] [--deel=1/1] [--klik] [--open] [--verborgen-balken] [--lijst-dicht] [--vaste-wacht] [--met-python] [--profiel] [--bronnen=changed.json] [--streng]
//
// De les-tabbladen (packages/shared/plugins/les-tabs.js) halen de lange
// pagina weg, maar een tabblad met een oefenveld of veel theorie kan nog
// steeds langer zijn dan het scherm. Of het past, hangt aan de layout en is
// alleen in een browser te meten. Dit script serveert de gebouwde site onder
// zijn eigen pad, opent in Chromium elke les met tabbladen, klikt elk
// tabblad aan (en in een tabblad met stappen elke stap) en meet op 1280×720
// en 1366×768:
//
//   over    hoeveel pixels de onderkant van het paneel onder de rand van het
//           scherm valt (0 of minder: het paneel past);
//   pagina  hoeveel pixels de hele pagina hoger is dan het scherm, met de
//           knoppen naar de vorige en volgende les en de footer erbij.
//
// Twee dingen meet het erbij, omdat ze er bij een review doorheen glipten:
//
//   tabrij     op hoeveel regels de rij tabbladen staat. Een tweede regel
//              kost elk paneel veertig pixels; in acht lessen stond hij er.
//   stapregels op hoeveel regels de rij stappen van het tabblad staat.
//   volgendeLes  of de link naar de volgende les in beeld staat terwijl het
//              scherm zelf een knop Volgende heeft: die slaat de rest van de
//              les over.
//   zijwaarts  hoeveel pixels de pagina breder is dan het scherm, ook op een
//              telefoon (390×800). Daar hoeft een scherm niet te passen,
//              maar zijwaarts schuiven hoort nergens: een verborgen kop
//              maakte 18 schermen tot 236 pixels te breed.
//
// Met `--les=klassen/15f` meet het alleen de lessen met dat stuk in hun pad
// (de vlag mag vaker): na een wijziging in één les hoeft niet de hele cursus
// opnieuw. Het opent vier lessen tegelijk (`--tegelijk=1` voor één): de 150
// pagina's van de python-cursus kostten na elkaar zestien minuten.
//
// Met `--klik` doet het in elk scherm met een Python-veld ook wat een leerling
// doet: het klikt op Uitvoeren en daarna op Stap voor stap, en meet na elke
// klik opnieuw (`naUitvoeren`, `naStappen`), en op Tip en Oplossing boven het
// uitvoervak, met de oplossing uitgevoerd (`naHulp`). In een scherm met een
// voorspelvraag kiest het een antwoord na het andere tot het goede, en meet
// het na elk antwoord (`naAntwoord`), en een puzzel lost het op
// (`naPuzzel`). Een scherm dat past tot je iets aanklikt, past niet: Stap voor stap stond eerst onder het veld en maakte
// het scherm tot 1634 pixels te lang. Een veld met `input()` slaat het over
// (dat wacht op een antwoord), en een veld dat na een kwartminuut nog draait
// meldt het op stderr. Dit kost per les het laden van Python erbij.
//
// Met `--open` klapt het in elk scherm elk uitklapblok open dat er te zien
// is (een tip, een antwoord, de voorkennis), eerst elk los en daarna alle
// tegelijk, en meet het na elk blok opnieuw (`naOpen` met de summary van het
// ergste blok in `naOpenBlok`, en `naAllesOpen`). Het klikt op de summary,
// zoals een leerling: het <details> van Docusaurus klapt met een animatie
// open, en een blok dat alleen het attribuut `open` krijgt, blijft leeg.
// In Linux was met het antwoord open 9 van de 10 opdrachten te lang.
//
// Schuifbalken. Playwright start Chromium headless met `--hide-scrollbars`:
// dan heeft geen enkel vak een schuifbalk. Een schoolcomputer met Windows
// heeft klassieke schuifbalken die ruimte innemen: een rij stappen die
// zijwaarts schuift (een telefoon, de smalle kolom naast de oefenterminal
// van Linux) is daar vijftien pixels hoger, en een codevak dat schuift ook.
// Dit script laat die vlag daarom weg (`ignoreDefaultArgs`). Chromium op
// Linux tekent dan zijn klassieke schuifbalk van 15 pixels: even dik als die
// van Chrome en Edge op Windows 11 (de Fluent-schuifbalk, 15 pixels), en
// twee pixels dunner dan de oude van Windows 10 (17). Een CSS-regel als
// `::-webkit-scrollbar { height: 15px }` was geen goede vervanging: die
// verandert ook de dunne schuifbalken die Infima zelf opmaakt
// (`.thin-scrollbar`, de lessenlijst), en een vak met `scrollbar-width`
// negeert hem. Op een telefoon (390×800) liggen de schuifbalken over de
// inhoud heen; daar emuleert het script een telefoon (`isMobile`, `hasTouch`),
// en dan tekent Chromium ze ook zo. Omdat de schuifbalk van de pagina nu
// ruimte inneemt, telt het script met de maat van het venster zonder
// schuifbalken (`documentElement.clientWidth` en `clientHeight`), niet met
// `innerWidth`. Met `--verborgen-balken` meet het zoals vroeger, zonder
// schuifbalken: om een meting van voor deze keuze na te spelen.
//
// Eerst bouwen: `pnpm --filter ./sites/informatica/web build`.
//
// In CI (job `schermen`) is het een controle: met `--bronnen=changed.json`
// meet het alleen de lessen die de wijziging raakt (packages/shared/
// meet-selectie.js), en met `--streng` stopt het met afsluitcode 1 als een
// scherm op 1280×720 of 1366×768 niet past, een pagina zijwaarts schuift,
// de rij tabbladen op twee regels staat, code zijwaarts is afgesneden, een
// Python-editor minder dan vijf regels laat zien (een veld dat past maar niet
// te gebruiken is) of een id dubbel is; op een pagina zonder tabbladen ook
// als een regel code (geen
// foutmelding of uitvoer) afbreekt. En als een gewijzigde les in een
// docs-map geen les in de build heeft, zonder `les_tabs: false`: die zou CI
// anders stil niet meten. Een les die bewust niet past, staat met een reden in
// scripts/meet-les-tabs-uitzonderingen.json. Een open uitklapblok en een
// klik (`--open`, `--klik`) tellen daar niet: een open antwoord schuift in
// zijn eigen vak als het scherm anders te lang wordt (openBlokInVak).

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { extname, join, relative, resolve } from 'node:path';
import { chromium } from 'playwright';

const require = createRequire(import.meta.url);
const { SITES_BY_ID, siteDir } = require('../packages/shared/sites.js');
const {
  EDITOR_VAN_VELD,
  VOLLE_SCHERMEN,
  deelVan,
  isHydratieFout,
  lesVan: lesVanInBuild,
  pastNiet,
  versplinterd,
} = require('../packages/shared/meet-selectie.js');

const argumenten = process.argv.slice(2);
const SITE = argumenten.find((a) => !a.startsWith('--')) ?? 'web';
const ALS_JSON = argumenten.includes('--json');
// De vaste wachttijd per scherm van vóór `wachtOpRust`: om een meting van
// toen na te spelen, of de twee naast elkaar te leggen.
const VASTE_WACHT = argumenten.includes('--vaste-wacht');
// Waar de tijd blijft (`--profiel`): laden, klikken, wachten en meten, opgeteld
// over alle lessen. De som is meer dan de looptijd: er lopen lessen tegelijk.
const PROFIEL = argumenten.includes('--profiel');
const tijd = {};
async function klok(wat, werk) {
  if (!PROFIEL) return werk();
  const begin = performance.now();
  try {
    return await werk();
  } finally {
    tijd[wat] = (tijd[wat] ?? 0) + performance.now() - begin;
  }
}
const waarden = (vlag) =>
  argumenten.filter((a) => a.startsWith(`--${vlag}=`)).map((a) => a.slice(vlag.length + 3));
const ALLEEN = waarden('les');
const TEGELIJK = Math.max(1, Number(waarden('tegelijk')[0] ?? 4));
// Met `--deel=2/4` het tweede van vier delen: elke vierde les, vanaf de
// tweede. De job `schermen` meet een hele cursus zo op meer runners naast
// elkaar (schermenMatrix in packages/shared/wijzigingen.js).
const [DEEL, DELEN] = (waarden('deel')[0] ?? '1/1').split('/').map(Number);
try {
  deelVan([], DEEL, DELEN);
} catch {
  console.error(`--deel=${waarden('deel')[0]}: schrijf --deel=<deel>/<delen>, zoals --deel=2/4`);
  process.exit(2);
}
const KLIK = argumenten.includes('--klik');
/**
 * Zonder `--klik` draait er geen Python, en dan laadt het script de runtime
 * ook niet: elke aanvraag onder `pyodide/` blijft onbeantwoord, behalve
 * `pyodide.js` zelf (een script dat nooit binnenkomt, houdt de `load` van de
 * pagina tegen). Een veld staat er dan zoals in de eerste seconden van een
 * les. Elke les opent in een verse context, drie keer (twee schermen en een
 * telefoon), en haalde en compileerde de runtime elke keer opnieuw: een
 * derde van algoritmes mat daardoor in 399 seconden in plaats van 143, met
 * dezelfde uitkomst op elk van de 1191 schermen. Het veld van de
 * python-cursus was tijdens het laden lager dan erna, en dan hing de meting
 * af van hoe ver het laden was; het is nu in beide toestanden even hoog, en
 * de rooktest van de speeltuin meet dat in Chromium. De service worker die
 * de runtime bewaart, blijft daarbij uit: zijn aanvragen ziet `route` niet.
 * Met `--met-python` laadt de runtime wel, zoals met `--klik`.
 */
const ZONDER_PYTHON = !KLIK && !VASTE_WACHT && !argumenten.includes('--met-python');
const PYTHON_RUNTIME = /\/pyodide\/(?!pyodide\.js(\?|$))[^/]+$/;
/** Zoveel regels laat een editor in een tabblad zien (MIN_REGELS in PyRunner/opmaak.ts). */
const MIN_EDITOR = 6;
/**
 * Minder regels is met --streng een fout: zo laag gaat geen veld (de
 * CodeExercise van python-runner houdt er vijf over).
 */
const KLEINSTE_EDITOR = 5;
const OPEN = argumenten.includes('--open');
const VERBORGEN_BALKEN = argumenten.includes('--verborgen-balken');
const LIJST_DICHT = argumenten.includes('--lijst-dicht');
const STRENG = argumenten.includes('--streng');
const BRONNEN = waarden('bronnen')[0];
const BUILD = resolve(join(siteDir(SITE), 'build'));
const BASIS = `/${SITES_BY_ID[SITE].path}/`;
const SCHERMEN = [
  { width: 1280, height: 720 },
  { width: 1366, height: 768 },
  // Op een telefoon scrolt de leerling; hier telt alleen zijwaarts.
  { width: 390, height: 800, telefoon: true },
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  // Voor --klik: Pyodide compileert zijn wasm alleen als stroom met dit type.
  '.wasm': 'application/wasm',
  '.mjs': 'text/javascript',
};

function serveer() {
  const server = createServer((req, res) => {
    const pad = decodeURIComponent(new URL(req.url, 'http://x').pathname);
    if (!pad.startsWith(BASIS)) {
      res.writeHead(404).end();
      return;
    }
    const rel = pad.slice(BASIS.length);
    const kandidaten = [rel, `${rel}.html`, join(rel, 'index.html')].map((p) => join(BUILD, p));
    const bestand = kandidaten.find((p) => existsSync(p) && statSync(p).isFile());
    if (!bestand) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'content-type': MIME[extname(bestand)] ?? 'application/octet-stream' });
    res.end(readFileSync(bestand));
  });
  return new Promise((klaar) => server.listen(0, '127.0.0.1', () => klaar(server)));
}

/** De les van een gebouwd html-bestand, als pad onder de site (meet-selectie.js). */
const lesVan = (map, naam) => lesVanInBuild(relative(BUILD, map), naam);

/** De gebouwde pagina's met tabbladen, als pad onder de site. */
/** Mappen in de build waar geen lessen staan, en die groot zijn. */
const GEEN_LESSEN = ['assets', 'img', 'pyodide', 'oud'];

function lessen(merk = 'data-les-tabs') {
  const uit = [];
  const loop = (map) => {
    for (const naam of readdirSync(map).sort()) {
      const pad = join(map, naam);
      if (statSync(pad).isDirectory()) {
        if (!GEEN_LESSEN.includes(relative(BUILD, pad))) loop(pad);
      } else if (lesVan(map, naam) !== null) {
        const html = readFileSync(pad, 'utf8');
        if (html.includes(merk)) uit.push(lesVan(map, naam));
      }
    }
  };
  // De hele build, niet alleen docs/: robotica heeft de Lego-auto en de
  // Golfbot in eigen docs-plugins, onder lego_auto/ en golfbot/.
  loop(BUILD);
  const gekozen = KEUZE ? uit.filter((les) => KEUZE.has(les)) : uit;
  const gefilterd = ALLEEN.length
    ? gekozen.filter((les) => ALLEEN.some((stuk) => les.includes(stuk)))
    : gekozen;
  return deelVan(gefilterd, DEEL, DELEN);
}

/** Alle lessen in de build die gemeten worden: met tabbladen, of als één scherm. */
function alleLessen() {
  const uit = [];
  const loop = (map) => {
    for (const naam of readdirSync(map).sort()) {
      const pad = join(map, naam);
      if (statSync(pad).isDirectory()) {
        if (!GEEN_LESSEN.includes(relative(BUILD, pad))) loop(pad);
      } else if (lesVan(map, naam) !== null) {
        const html = readFileSync(pad, 'utf8');
        if (html.includes('data-les-tabs') || html.includes('data-les-zonder-tabs'))
          uit.push(lesVan(map, naam));
      }
    }
  };
  loop(BUILD);
  return uit;
}

if (!existsSync(BUILD)) {
  console.error(`Geen build in ${BUILD}. Bouw de site eerst.`);
  process.exit(2);
}

// Met --bronnen: alleen de lessen die de wijziging raakt.
let KEUZE = null;
if (BRONNEN) {
  const {
    docsMappen,
    houdtNummers,
    lessenVoorMeting,
  } = require('../packages/shared/meet-selectie.js');
  const config = join(siteDir(SITE), 'docusaurus.config.ts');
  const configBron = existsSync(config) ? readFileSync(config, 'utf8') : '';
  const keuze = lessenVoorMeting({
    plan: JSON.parse(readFileSync(BRONNEN, 'utf8')),
    site: SITE,
    siteMap: siteDir(SITE),
    lessen: alleLessen(),
    leesBron: (pad) => (existsSync(pad) ? readFileSync(pad, 'utf8') : null),
    mappen: configBron ? docsMappen(configBron) : ['docs'],
    nummers: houdtNummers(configBron),
  });
  console.error(
    keuze.alles
      ? `Alle ${keuze.lessen.length} lessen: ${keuze.reden}.`
      : `${keuze.lessen.length} lessen: ${keuze.reden}.`,
  );
  if (DELEN > 1) console.error(`Hiervan deel ${DEEL} van ${DELEN}: elke ${DELEN}e les.`);
  for (const pad of keuze.nietGevonden.filter((p) => !keuze.ontbreekt.includes(p)))
    console.error(`- ${pad}: een pagina zonder tabbladen, niets te meten`);
  // Een les in een docs-map die de build niet heeft: dan meet CI hem stil
  // niet. Een fout in meet-selectie.js (het adres klopt niet met dat van
  // Docusaurus) of een les die de build kwijtraakte.
  for (const pad of keuze.ontbreekt)
    console.error(
      `${STRENG ? '::error::' : '- '}${pad}: geen les met tabbladen of één scherm in de build gevonden; zonder tabbladen hoort er les_tabs: false in de front matter`,
    );
  if (STRENG && keuze.ontbreekt.length) process.exit(1);
  if (keuze.lessen.length === 0) process.exit(0);
  KEUZE = new Set(keuze.lessen);
}

const server = await serveer();
const adres = `http://127.0.0.1:${server.address().port}${BASIS}`;
// Met CHROMIUM=<pad> een Chromium die al op de computer staat, voor als de
// browser van deze Playwright-versie niet is geïnstalleerd.
// Zonder `--hide-scrollbars`: klassieke schuifbalken, zoals op een
// schoolcomputer met Windows (zie boven).
// Zonder CHROMIUM de volledige Chromium (`channel: 'chromium'`, de nieuwe
// headless), niet de headless shell die Playwright anders start: die tekent
// tekst en schuifbalken net anders. In CI viel daarmee in web script-tag 27
// px code af die in Chromium zelf paste.
const browser = await chromium.launch({
  ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : { channel: 'chromium' }),
  ...(VERBORGEN_BALKEN ? {} : { ignoreDefaultArgs: ['--hide-scrollbars'] }),
});
/** Een context op de maat van een scherm. Een telefoon heeft schuifbalken
 *  die over de inhoud liggen en geen muis. */
async function nieuweContext(scherm) {
  const context = await browser.newContext({
    viewport: { width: scherm.width, height: scherm.height },
    ...(ZONDER_PYTHON ? { serviceWorkers: 'block' } : {}),
    ...(scherm.telefoon ? { isMobile: true, hasTouch: true } : {}),
  });
  // Alleen de eigen server: een aanvraag naar buiten (de statistieken, een
  // lettertype) bleef op de runner van CI hangen, en dan haalde een pagina
  // zijn `load` niet binnen dertig seconden. Lokaal weigerde de proxy hem
  // meteen. Wat de les zelf nodig heeft, staat in de build.
  await context.route(
    (url) => url.hostname !== '127.0.0.1',
    (route) => route.abort(),
  );
  if (ZONDER_PYTHON) await context.route(PYTHON_RUNTIME, () => {});
  return context;
}
const rijen = [];
const tabrijen = [];
const dubbeleIds = [];
// De lessen die React na het laden opnieuw opbouwt (isHydratieFout).
const opnieuwOpgebouwd = new Map();
let kolomBreedte = null;

// De onderkant van een scherm: die van het paneel, of die van het oefenveld
// dat naast de les staat (<LesNaast>, de oefenterminal van Linux) als dat
// lager komt. Als tekst, omdat de functie in de pagina draait.
const ONDERKANT = `(paneel) => {
  const r = paneel.getBoundingClientRect();
  const naast = [...paneel.parentElement.children].find((k) => k.hasAttribute('data-les-naast'));
  const n = naast?.getBoundingClientRect();
  return n && n.height > 0 && n.left >= r.right - 1 ? Math.max(r.bottom, n.bottom) : r.bottom;
}`;

// Wat "past" niet ziet: een scherm past ook als de code zijwaarts is
// afgesneden, als een programma in een vak van twaalf regels schuift, of als
// een schema op een tiende van zijn grootte staat. Voor een paneel, en voor
// de tekst van een pagina zonder tabbladen (`.theme-doc-markdown`). Draait
// in de pagina (als tekst, met `toString`), dus zonder iets van buiten.
function binnenHetScherm(wortel) {
  const teZien = (el) =>
    el.getClientRects().length > 0 && !el.closest('[hidden], details:not([open])');
  const vakken = [...wortel.querySelectorAll('pre')].filter(teZien);
  const afgesneden = Math.max(0, ...vakken.map((v) => v.scrollWidth - v.clientWidth));
  // Een regel die naar een volgende regel afbreekt: hij is hoger dan één
  // regel van het blok. En hoe klein de letters zijn geworden om de langste
  // regel te laten passen (pasCode.ts).
  const breekt = vakken.filter((v) => {
    const stijl = getComputedStyle(v);
    const regel = Number.parseFloat(stijl.lineHeight) || Number.parseFloat(stijl.fontSize) * 1.45;
    return [...v.querySelectorAll('.token-line')].some(
      (r) => r.getBoundingClientRect().height > regel * 1.5,
    );
  });
  // Alleen een blok zonder taal (een foutmelding, uitvoer van de terminal)
  // mag afbreken, zoals in een terminal (pasCode.ts); code niet.
  const afgebrokenCode = breekt.filter((v) => !v.classList.contains('language-text')).length;
  const letters = Math.min(
    16,
    ...vakken.map((v) => Number.parseFloat(getComputedStyle(v).fontSize)),
  );
  const schuift = vakken
    .filter((v) => v.scrollHeight - v.clientHeight > 6)
    .map((v) => {
      const regels = v.querySelectorAll('.token-line').length;
      return { regels, zichtbaar: Math.round((regels * v.clientHeight) / v.scrollHeight) };
    });
  // De schaal waarop een plaatje staat; naast zijn tekst staat het passend
  // in een vak (object-fit: contain).
  const plaatjes = [...wortel.querySelectorAll('img')]
    .filter((img) => teZien(img) && img.naturalWidth > 0 && !img.closest('button, a'))
    .map((img) => ({
      schaal: Math.min(img.clientWidth / img.naturalWidth, img.clientHeight / img.naturalHeight),
      groter: img.hasAttribute('data-vergroot'),
    }))
    .filter((p) => p.schaal < 1 / 3);
  // Hoeveel regels een Python-editor laat zien (HighlightedEditor van
  // python-runner, ook de PyRunner van algoritmes): een veld dat past maar
  // twee regels toont, is niet te gebruiken. In algoritmes waren dat er 18.
  const editors = [...wortel.querySelectorAll('textarea[placeholder^="Schrijf hier je Python"]')]
    .filter((t) => teZien(t) && !t.readOnly)
    .map((t) => {
      const regel = Number.parseFloat(getComputedStyle(t).lineHeight) || 21.6;
      const regels = t.value.split('\n').length;
      return { regels, zichtbaar: Math.min(regels, Math.floor((t.clientHeight - 28) / regel)) };
    });
  // De speeltuin van play: de code staat in een CodeMirror naast het spel, en
  // schuift in haar kolom. De hoogte van die kolom volgt het spel; een spel
  // op zijn kleinst mag de code niet tot een paar regels terugbrengen.
  for (const vak of wortel.querySelectorAll('[data-play-veld] [class*="codeSection"]')) {
    const eerste = vak.querySelector('.cm-line');
    if (!teZien(vak) || !eerste) continue;
    const regel = Number.parseFloat(getComputedStyle(eerste).lineHeight) || 21;
    const regels = Math.round(vak.scrollHeight / regel);
    editors.push({ regels, zichtbaar: Math.min(regels, Math.floor(vak.clientHeight / regel)) });
  }
  return {
    editors,
    afgesneden: afgesneden > 6 ? afgesneden : 0,
    afgebroken: breekt.length,
    afgebrokenCode,
    letters: Math.round(letters * 10) / 10,
    schuift,
    klein: plaatjes.length,
    kleinZonderVergroting: plaatjes.filter((p) => !p.groter).length,
  };
}

// Een kop is ook een adres: twee keer hetzelfde id geeft twee schermen
// waarvan een link er maar één opent. Draait in de pagina.
function dubbeleIdsOpPagina() {
  const aantal = new Map();
  for (const el of document.querySelectorAll('.theme-doc-markdown [id]'))
    aantal.set(el.id, (aantal.get(el.id) ?? 0) + 1);
  return [...aantal].filter(([, n]) => n > 1).map(([id]) => id);
}

const over = (pagina, id) =>
  pagina.evaluate(
    ([id, onderkant]) => {
      const paneel = document.querySelector(`[data-les-tab="${CSS.escape(id)}"]`);
      return Math.round(
        new Function(`return ${onderkant}`)()(paneel) - document.documentElement.clientHeight,
      );
    },
    [id, ONDERKANT],
  );

// Een knop van het veld, niet de knop van een stap: pixel-art stap 5 heeft
// een stap die zelf "Stap voor stap" heet.
const KNOP = 'button:visible:not([role=tab])';

const binnen = (belofte, ms) =>
  Promise.race([
    belofte,
    new Promise((_, nee) => setTimeout(() => nee(new Error('duurt te lang')), ms)),
  ]);

/**
 * Klikt in het scherm dat open staat op Uitvoeren en op Stap voor stap, en
 * meet na elke klik. Leeg als er geen Python-veld staat of het veld op een
 * antwoord zou wachten.
 */
/**
 * De knop Stop van de speeltuin van play, als hij er is. Na een run die op
 * een fatale fout eindigt, is hij weg: een klik wachtte dan dertig seconden
 * en brak de meting van de les af, in plaats van het scherm te meten.
 */
async function stopSpel(paneel) {
  const stop = paneel.locator(KNOP, { hasText: 'Stop' }).first();
  if ((await stop.count()) > 0) await stop.click({ timeout: 2000 }).catch(() => {});
}

async function meetNaKlik(pagina, paneel, id) {
  // De speeltuin van play: het spel komt naast de code. Het start in een
  // iframe en meldt niet dat het klaar is; het veld hoort zijn maat meteen
  // te hebben, en te houden als de console zijn eerste regel krijgt.
  const speel = paneel.locator(KNOP, { hasText: 'Speel in browser' }).first();
  if ((await speel.count()) > 0) {
    await speel.click();
    await pagina.waitForTimeout(1500);
    const naUitvoeren = await binnen(over(pagina, id), 15_000);
    await stopSpel(paneel);
    return { naUitvoeren };
  }
  // "Uitvoeren" bij de CodeExercise, "Voer uit" bij de PyRunner van algoritmes.
  const uitvoeren = paneel.locator(KNOP, { hasText: /Uitvoeren|Voer uit|Laden/ }).first();
  if ((await uitvoeren.count()) === 0) return {};
  const code = await paneel.locator('textarea:visible').first().inputValue();
  if (/\binput\s*\(/.test(code)) return {};
  const klaar = () =>
    pagina.waitForFunction(
      (id) => {
        const paneel = document.querySelector(`[data-les-tab="${CSS.escape(id)}"]`);
        const knop = [...paneel.querySelectorAll('button')].find(
          (k) => k.offsetParent && /Uitvoeren|Voer uit/.test(k.textContent),
        );
        return knop && !knop.disabled;
      },
      id,
      { timeout: 60_000 },
    );
  await klaar();
  await uitvoeren.click();
  await binnen(klaar(), 15_000);
  await pagina.waitForTimeout(400);
  const naUitvoeren = await binnen(over(pagina, id), 15_000);
  await paneel.locator(KNOP, { hasText: 'Stap voor stap' }).first().click();
  const sluiten = paneel.locator(KNOP, { hasText: 'Sluiten' }).first();
  await sluiten.waitFor({ timeout: 15_000 });
  await pagina.waitForTimeout(300);
  const naStappen = await binnen(over(pagina, id), 15_000);
  await sluiten.click();
  return { naUitvoeren, naStappen };
}

/**
 * Klikt in het veld dat open staat op Tip en op Oplossing (de knoppen boven
 * het uitvoervak), voert de oplossing uit, en meet na elke klik: de hulp
 * staat in het veld, en dat mag er niet hoger van worden. Daarna terug naar
 * de uitvoer. Leeg als het veld geen hulp heeft.
 */
async function meetNaHulp(pagina, paneel, id) {
  const keuze = paneel.locator('[data-les-hulp-keuze]:visible').first();
  if ((await keuze.count()) === 0) return {};
  let naHulp = Number.NEGATIVE_INFINITY;
  const meet = async () => {
    await pagina.waitForTimeout(250);
    naHulp = Math.max(naHulp, await binnen(over(pagina, id), 15_000));
  };
  const knoppen = keuze.locator('button');
  for (let i = 1; i < (await knoppen.count()); i++) {
    await knoppen.nth(i).click();
    await meet();
    // De speeltuin van play speelt de oplossing af in zijn eigen vak.
    const speelAf = paneel.locator(KNOP, { hasText: /^▶ Speel (de oplossing|het antwoord)$/ });
    if ((await speelAf.count()) > 0) {
      await speelAf.first().click();
      await pagina.waitForTimeout(1500);
      await meet();
      await stopSpel(paneel);
      continue;
    }
    const voerUit = paneel.locator(KNOP, { hasText: /^▶ Voer (de oplossing|het antwoord) uit$/ });
    if ((await voerUit.count()) === 0) continue;
    // Een oplossing met input() wacht op een antwoord.
    const code = await paneel.locator('[data-les-hulp]:visible').first().innerText();
    if (/\binput\s*\(/.test(code)) continue;
    await voerUit.first().click();
    await pagina.waitForFunction(
      (id) => {
        const paneel = document.querySelector(`[data-les-tab="${CSS.escape(id)}"]`);
        const knop = [...paneel.querySelectorAll('button')].find(
          (k) => k.offsetParent && /^▶ Voer (de oplossing|het antwoord) uit$/.test(k.textContent),
        );
        return knop && !knop.disabled;
      },
      id,
      { timeout: 30_000 },
    );
    await meet();
  }
  await knoppen.first().click();
  return { naHulp };
}

/**
 * Beantwoordt de vraag in het scherm dat open staat zoals een leerling: een
 * antwoord na het andere tot het goede, en meet na elk antwoord. Een scherm
 * met een vraag past tot je antwoordt: dan komen de terugkoppeling en de
 * uitleg erbij. In fullstack viel bij twintig van de dertig vragen de uitleg
 * of de knop Volgende daarna onder de rand.
 */
async function meetNaAntwoord(pagina, paneel, id) {
  const vraag = paneel.locator('[data-voorspel]:visible').first();
  if ((await vraag.count()) === 0) return {};
  let naAntwoord = null;
  // Telkens het eerste antwoord dat nog niet is geprobeerd. Zijn alle foute
  // geweest, dan vallen de eerdere weg en staat het goede er nog: tellen op
  // plek gaat dan mis.
  const open = vraag.locator('fieldset button:not(:has-text("Niet goed"))');
  const keuzes = await vraag.locator('fieldset button').count();
  for (let i = 0; i < keuzes && (await open.count()) > 0; i++) {
    await open.first().click();
    await pagina.waitForTimeout(250);
    await pagina.evaluate(() => window.scrollTo(0, 0));
    naAntwoord = Math.max(naAntwoord ?? Number.NEGATIVE_INFINITY, await over(pagina, id));
    if ((await vraag.getAttribute('data-voorspel')) === 'goed') break;
  }
  return naAntwoord === null ? {} : { naAntwoord };
}

/**
 * Lost de puzzel in het scherm dat open staat op zoals een leerling (een
 * Parsons-puzzel, `<Puzzel>`): eerst Controleer met de regels door elkaar,
 * dan elke regel met de knop omhoog naar zijn plek, en weer Controleer. Meet
 * na elke controle: dan komen de tekens per regel, de melding en als alles
 * klopt de uitleg erbij.
 */
async function meetNaPuzzel(pagina, paneel, id) {
  const puzzel = paneel.locator('[data-puzzel]:visible').first();
  if ((await puzzel.count()) === 0) return {};
  const controleer = puzzel.getByRole('button', { name: 'Controleer' });
  const meet = async () => {
    await pagina.waitForTimeout(250);
    await pagina.evaluate(() => window.scrollTo(0, 0));
    return over(pagina, id);
  };
  await controleer.click();
  let naPuzzel = await meet();
  // Het id van een regel is zijn plek in de oplossing.
  const ids = () =>
    puzzel.locator('[data-regel]').evaluateAll((r) => r.map((x) => Number(x.dataset.regel)));
  for (let plek = 0; plek < (await ids()).length; plek++) {
    for (let i = (await ids()).indexOf(plek); i > plek; i--) {
      await puzzel.locator('[data-regel]').nth(i).getByRole('button').first().click();
    }
  }
  await controleer.click();
  naPuzzel = Math.max(naPuzzel, await meet());
  if ((await puzzel.getAttribute('data-klaar')) === null)
    throw new Error(`${id}: de puzzel is na het ordenen niet opgelost`);
  return { naPuzzel };
}

/** Wacht tot een uitklapblok (een ElementHandle) helemaal open of dicht is. Het <details> van
 *  Docusaurus klapt met een animatie: open is het pas als de hoogte van de
 *  inhoud weer `auto` is, dicht pas als het attribuut `open` weg is. */
const klaarGeklapt = (blok, open) =>
  blok
    .evaluate(
      (d, open) =>
        new Promise((klaar) => {
          const eind = Date.now() + 3000;
          const kijk = () => {
            const inhoud = [...d.children].find((k) => k.tagName !== 'SUMMARY');
            const hoogte = inhoud?.style.height ?? '';
            const docusaurus = d.hasAttribute('data-collapsed');
            const af = open
              ? d.open &&
                (!docusaurus ||
                  (d.dataset.collapsed === 'false' && (hoogte === '' || hoogte === 'auto')))
              : !d.open;
            if (af || Date.now() > eind) klaar(af);
            else setTimeout(kijk, 50);
          };
          kijk();
        }),
      open,
    )
    .catch(() => false);

/** Klikt op de summary van een uitklapblok en wacht tot het open of dicht is. */
async function klap(blok, open) {
  if ((await blok.evaluate((d) => d.open)) === open) return;
  const summary = await blok.$(':scope > summary');
  if (!summary) return;
  await summary.click();
  await klaarGeklapt(blok, open);
}

/**
 * Klapt in het scherm dat open staat elk uitklapblok open dat er te zien is,
 * eerst elk los en daarna alle tegelijk (ook de blokken die pas in een open
 * blok te zien zijn), en meet na elk blok. Een scherm met een tip of een
 * antwoord past tot je het openklapt; speling.ts maakt daar bewust geen
 * ruimte meer (de editor kromp anders onder het typen).
 */
async function meetNaOpen(pagina, paneel, id) {
  // Vaste verwijzingen, geen locator met een nummer: een blok dat opengaat,
  // maakt de blokken erin zichtbaar, en dan schuift de telling.
  const zichtbaar = async () => {
    const uit = [];
    for (const blok of await paneel.locator('details').elementHandles())
      if (await blok.isVisible()) uit.push(blok);
    return uit;
  };
  const blokken = [];
  for (const blok of await zichtbaar())
    if (!(await blok.evaluate((d) => d.open))) blokken.push(blok);
  if (blokken.length === 0) return {};
  const meet = async () => {
    // Na het klappen: pasCode en speling meten opnieuw in een animatieframe.
    await pagina.waitForTimeout(250);
    await pagina.evaluate(() => window.scrollTo(0, 0));
    return over(pagina, id);
  };
  const samenvatting = (blok) =>
    blok.evaluate((d) => (d.querySelector(':scope > summary')?.textContent ?? '').trim());
  let naOpen = Number.NEGATIVE_INFINITY;
  let naOpenBlok = '';
  const open = [];
  for (const blok of blokken) {
    await klap(blok, true);
    const px = await meet();
    const tekst = await samenvatting(blok);
    open.push({ blok: tekst, over: px });
    if (px > naOpen) {
      naOpen = px;
      naOpenBlok = tekst;
    }
    await klap(blok, false);
  }
  // Alle tegelijk, en wat in een open blok weer een blok is ook: tot er
  // niets meer dicht is (hooguit drie lagen diep).
  const geopend = [];
  for (let laag = 0; laag < 3; laag++) {
    const dicht = [];
    for (const blok of await zichtbaar())
      if (!(await blok.evaluate((d) => d.open))) dicht.push(blok);
    if (dicht.length === 0) break;
    for (const blok of dicht) {
      await klap(blok, true);
      geopend.push(blok);
    }
  }
  const naAllesOpen = await meet();
  // Weer dicht, binnenste eerst: het volgende scherm begint zoals de leerling het ziet.
  for (const blok of geopend.reverse()) await klap(blok, false);
  return { naOpen, naOpenBlok, naAllesOpen, open };
}

/**
 * Een les openen in een verse context. Laadt hij niet binnen de tijd, dan
 * nog één keer: in CI gaf een les van web op één runner geen `load` binnen
 * dertig seconden, terwijl dezelfde build een run eerder gewoon laadde, en
 * dan viel de meting van de hele cursus om. Een les die twee keer niet laadt,
 * is een fout.
 */
/**
 * De lijst met lessen links inklappen (`--lijst-dicht`). De les is dan 255
 * pixels breder: tekst breekt minder af, maar een plaatje of een veld dat met
 * de breedte meegroeit, kan hoger worden. Op een telefoon is er geen knop.
 */
async function klapLijstIn(pagina) {
  const knop = pagina.locator('button[class*="collapseSidebarButton"]').first();
  if ((await knop.count()) === 0 || !(await knop.isVisible())) return;
  await knop.evaluate((el) => el.click());
  await pagina
    .locator('[class*="expandButton"]')
    .first()
    .waitFor({ state: 'visible', timeout: 5000 });
}

async function laad(scherm, les) {
  for (let poging = 1; ; poging++) {
    const context = await nieuweContext(scherm);
    const pagina = await context.newPage();
    volgAanvragen(pagina);
    pagina.on('console', (regel) => {
      if (regel.type() === 'error' && isHydratieFout(regel.text()))
        opnieuwOpgebouwd.set(les, regel.text().split('\n')[0].slice(0, 160));
    });
    try {
      await pagina.goto(`${adres}${les}`);
      if (LIJST_DICHT) await klapLijstIn(pagina);
      return { context, pagina };
    } catch (/** @type {any} */ fout) {
      await context.close();
      if (poging >= 2 || fout?.name !== 'TimeoutError') throw fout;
      console.error(
        `${STRENG ? '::warning::' : ''}${les} (${scherm.width}x${scherm.height}) laadde niet binnen de tijd; nog een keer`,
      );
    }
  }
}

/**
 * Een tabblad of stap aanklikken, in de pagina zelf. Een klik van Playwright
 * schuift het element eerst in beeld en wacht tot het stilstaat en niets
 * ervoor staat: een kwart seconde per klik, en in een brede run een derde van
 * de meettijd. Voor de meting doet alleen ertoe dat het scherm opengaat; of
 * een leerling de knop kan raken, kijken de rooktests na. Met `--vaste-wacht`
 * klikt het script zoals eerst.
 */
async function klikIn(knop) {
  if (!VASTE_WACHT) return knop.evaluate((el) => el.click());
  await knop.scrollIntoViewIfNeeded();
  await knop.click();
}

/**
 * Wacht tot het scherm stilstaat. De les rekent na een wissel van tabblad of
 * stap zelf nog: kleinere letters (pasCode), de vrije ruimte (speling), een
 * lettertype of een plaatje dat binnenkomt, een oefenveld dat zijn maat
 * neemt. Eerst wachtte het script daar een vaste 550 ms op, bij elk scherm;
 * in een brede run was dat meer dan de helft van de meettijd, en CI wachtte
 * er acht minuten op. Op de meeste schermen verandert er na het eerste beeld
 * niets meer.
 *
 * Stil is: `stil` ms lang dezelfde maten (de pagina, het paneel, en in het
 * paneel elk codeblok, plaatje en oefenveld, met de lettergrootte van de
 * code), zonder een beeld dat op zich liet wachten, elk lettertype geladen,
 * elk plaatje in beeld binnen, geen aanvraag meer onderweg en geen onderdeel
 * dat nog laadt. Na `max` ms meet het script hoe dan ook (een onderdeel dat
 * laadt, krijgt LADEN_MAX); een scherm dat dan niet past, krijgt verderop
 * nog een tweede meting.
 */
const RUST = { stil: 150, max: 1500 };
const RUST_TELEFOON = { stil: 50, max: 500 };
/** Een beeld dat zo lang op zich liet wachten: de pagina was bezig, niet stil. */
const LANG_BEELD = 100;
/**
 * Zo lang wacht het script op een onderdeel dat zelf zegt dat het nog laadt
 * (`data-status="laden"`, het blokprogramma van robotica: Blockly tekent de
 * blokken pas als het vlak te zien is). Op een drukke runner stond het er na
 * anderhalve seconde niet altijd, en dan mat het script een leeg vlak: met
 * de vaste wachttijd in twee van de 1197 metingen van robotica, 53 en 343
 * pixels te kort.
 */
const LADEN_MAX = 8000;

/**
 * De aanvragen van een pagina die nog lopen. Een onderdeel dat zijn code pas
 * ophaalt als zijn stap opengaat (het blokprogramma van robotica laadt
 * Blockly dan), staat er nog niet als de rest van het scherm al stilstaat:
 * zonder hierop te wachten mat het script vijf schermen van robotica voordat
 * het blokprogramma er stond. De runtime van Python telt niet mee: die laadt
 * een oefenveld bij het openen van de les, los van het scherm dat open staat,
 * en daar wachtte het script ook eerst niet op.
 */
const lopend = new WeakMap();
function volgAanvragen(pagina) {
  const bezig = new Set();
  lopend.set(pagina, bezig);
  pagina.on('request', (aanvraag) => {
    if (!/\/pyodide\//.test(aanvraag.url())) bezig.add(aanvraag);
  });
  pagina.on('requestfinished', (aanvraag) => bezig.delete(aanvraag));
  pagina.on('requestfailed', (aanvraag) => bezig.delete(aanvraag));
}

async function wachtOpRust(pagina, id, telefoon) {
  const { stil, max } = telefoon ? RUST_TELEFOON : RUST;
  const bezig = lopend.get(pagina);
  const begin = Date.now();
  for (;;) {
    await stilInPagina(pagina, id, stil, Math.max(stil, max - (Date.now() - begin)));
    if (!bezig?.size || Date.now() - begin >= max) return;
    // Er loopt nog een aanvraag: wachten tot hij binnen is, en dan opnieuw
    // tot het scherm stilstaat.
    while (bezig.size && Date.now() - begin < max) await pagina.waitForTimeout(20);
  }
}

function stilInPagina(pagina, id, stil, max) {
  return pagina.evaluate(
    ([id, stil, max, langBeeld, ladenMax]) =>
      new Promise((klaar) => {
        const paneel = document.querySelector(`[data-les-tab="${CSS.escape(id)}"]`);
        const DELEN =
          'pre, img, svg, iframe, canvas, video, textarea, table, details, [data-zaad], [data-play-veld], [data-les-veld], .cm-editor';
        const stand = () => {
          const d = document.documentElement;
          const r = paneel.getBoundingClientRect();
          const delen = [];
          for (const el of paneel.querySelectorAll(DELEN)) {
            const maat = el.getBoundingClientRect();
            if (maat.width === 0 && maat.height === 0) continue;
            delen.push(Math.round(maat.width), Math.round(maat.height), el.scrollWidth);
            if (el.tagName === 'PRE') delen.push(getComputedStyle(el).fontSize);
          }
          return [
            d.scrollHeight,
            d.scrollWidth,
            Math.round(r.bottom),
            Math.round(r.width),
            ...delen,
          ].join('|');
        };
        const geladen = () =>
          document.fonts.status === 'loaded' &&
          [...paneel.querySelectorAll('img')].every(
            (img) => img.complete || img.getClientRects().length === 0,
          );
        const laadt = () =>
          [...paneel.querySelectorAll('[data-status="laden"]')].some(
            (el) => el.getClientRects().length > 0,
          );
        const begin = performance.now();
        let vorige = stand();
        let sinds = begin;
        let laatste = begin;
        const kijk = () => {
          const nu = performance.now();
          const s = stand();
          // Iets veranderd, of de pagina was zo druk dat dit beeld op zich
          // liet wachten: dan is het niet stil geweest.
          if (s !== vorige || nu - laatste > langBeeld) {
            vorige = s;
            sinds = nu;
          }
          laatste = nu;
          const bezig = laadt();
          if (bezig) sinds = nu;
          if ((nu - sinds >= stil && geladen()) || nu - begin >= (bezig ? ladenMax : max)) klaar();
          else requestAnimationFrame(kijk);
        };
        requestAnimationFrame(kijk);
      }),
    [id, stil, max, LANG_BEELD, LADEN_MAX],
  );
}

/** Schermen die bij de eerste meting niet pasten en een halve seconde later wel. */
const teVroeg = [];

async function meetLes(les) {
  for (const scherm of SCHERMEN) {
    // Een verse context per les: bewaard werk in een oefenveld verandert de
    // hoogte van het veld.
    const { context, pagina } = await klok('laden', () => laad(scherm, les));
    await pagina.waitForSelector('[role=tab]');
    // Met het lettertype van de site zijn de tabbladen breder dan met het
    // reservelettertype. Zonder hierop te wachten telde het script één regel
    // waar de leerling er twee zag (de arm van de Golfbot).
    await pagina.evaluate(() => document.fonts.ready);
    kolomBreedte ??= await pagina.evaluate(() => {
      const kolom = document.querySelector('[class*="docItemCol"]');
      return kolom ? Math.round((100 * kolom.clientWidth) / kolom.parentElement.clientWidth) : null;
    });
    if (!scherm.telefoon) {
      const regels = await pagina.evaluate(
        () =>
          new Set(
            [...document.querySelectorAll('[data-tab]')].map((t) =>
              Math.round(t.getBoundingClientRect().top),
            ),
          ).size,
      );
      tabrijen.push({ les, scherm: `${scherm.width}x${scherm.height}`, regels });
    }
    if (!scherm.telefoon) {
      const dubbel = await pagina.evaluate(dubbeleIdsOpPagina);
      if (dubbel.length && !dubbeleIds.some((d) => d.les === les)) dubbeleIds.push({ les, dubbel });
    }
    const tabs = await pagina.locator('[data-tab]').all();
    let vast = false;
    for (const tab of tabs) {
      if (vast) break;
      const id = await tab.getAttribute('data-tab');
      const label = (await tab.innerText()).trim();
      await klok('klikken', () => klikIn(tab));
      // Een oefenveld is klaar als de editor staat (EDITOR_VAN_VELD in
      // meet-selectie.js); daarna nog even voor de hoogte die het voorbeeld
      // zelf meldt.
      await pagina
        .waitForFunction(
          ([id, editor]) => {
            const paneel = document.querySelector(`[data-les-tab="${CSS.escape(id)}"]`);
            return [...paneel.querySelectorAll('[data-zaad]')].every((v) =>
              v.querySelector(editor),
            );
          },
          [id, EDITOR_VAN_VELD],
          { timeout: 10_000 },
        )
        .catch(() => {});
      // Een tabblad met stappen meet per stap; zonder stappen één keer.
      const paneel = pagina.locator(`[data-les-tab="${id}"]`);
      // Alleen stappen die te zien zijn: een deel met stappen kan in een
      // uitklapblok staan dat dicht is (de uitleg van I2C bij robotica).
      const stappen = await paneel.locator('[data-stap]:visible').all();
      for (const stap of stappen.length ? stappen : [null]) {
        if (stap) {
          await klok('klikken', () => klikIn(stap));
        }
        if (VASTE_WACHT) {
          await pagina.waitForTimeout(scherm.telefoon ? 50 : 400);
          // Het lettertype van de code laadt pas als er code in beeld komt, en
          // pasCode meet opnieuw als het binnen is (loadingdone). Op de runner
          // van CI was het na 400 ms nog niet binnen: daar viel code van 62
          // tekens 27 px af die lokaal paste. Dus wachten tot elk lettertype
          // er is, en pasCode een frame geven.
          await pagina.evaluate(() => document.fonts.ready);
          await pagina.waitForTimeout(scherm.telefoon ? 50 : 150);
        } else {
          await klok('wachten', () => wachtOpRust(pagina, id, Boolean(scherm.telefoon)));
        }
        await pagina.evaluate(() => window.scrollTo(0, 0));
        const meetScherm = () =>
          pagina.evaluate(
            ([id, binnen]) => {
              const paneel = document.querySelector(`[data-les-tab="${CSS.escape(id)}"]`);
              const r = paneel.getBoundingClientRect();
              // Een oefenveld naast de les telt mee (zie ONDERKANT).
              const naast = [...paneel.parentElement.children].find((k) =>
                k.hasAttribute('data-les-naast'),
              );
              const n = naast?.getBoundingClientRect();
              const onder =
                n && n.height > 0 && n.left >= r.right - 1
                  ? Math.max(r.bottom, n.bottom)
                  : r.bottom;
              // Wat het scherm zelf inneemt: het paneel zonder de rij Vorige
              // en Volgende en zonder de rij stappen. Daarmee rekent
              // `versplinterd` uit of twee schermen samen passen.
              const metMarge = (el) => {
                if (!el || el.getClientRects().length === 0) return 0;
                const stijl = getComputedStyle(el);
                return (
                  el.getBoundingClientRect().height +
                  Number.parseFloat(stijl.marginTop) +
                  Number.parseFloat(stijl.marginBottom)
                );
              };
              const verder = [...paneel.children].find((k) => k.hasAttribute('data-les-verder'));
              const stappenrij = [...paneel.querySelectorAll('[data-les-stappen] > [role=tablist]')]
                .filter((rij) => !rij.closest('details:not([open])'))
                .find((rij) => rij.getClientRects().length > 0);
              return {
                over: Math.round(onder - document.documentElement.clientHeight),
                inhoud: Math.round(r.height - metMarge(verder) - metMarge(stappenrij)),
                werkvorm:
                  document
                    .getElementById(`tab-${id}`)
                    ?.querySelector('[data-werkvorm]')
                    ?.getAttribute('data-werkvorm') ?? '',
                naast: !!n && n.height > 0,
                boven: Math.round(r.top),
                pagina:
                  document.documentElement.scrollHeight - document.documentElement.clientHeight,
                // Niet innerWidth: daar hoort de schuifbalk van de pagina bij, en
                // op een telefoon groeit hij mee met een pagina die te breed is.
                zijwaarts: Math.max(
                  0,
                  document.documentElement.scrollWidth - document.documentElement.clientWidth,
                ),
                velden: paneel.querySelectorAll('[data-zaad], [data-play-veld]').length,
                volgendeLes: volgendeLesInBeeld(paneel),
                // Op hoeveel regels de rij stappen staat: een tweede regel kost
                // elk scherm van dat tabblad veertig pixels.
                stapregels: new Set(
                  [...paneel.querySelectorAll('[data-stap]')]
                    .filter(
                      (s) => s.getClientRects().length > 0 && !s.closest('details:not([open])'),
                    )
                    .map((s) => Math.round(s.getBoundingClientRect().top)),
                ).size,
                ...new Function(`return ${binnen}`)()(paneel),
              };

              // De link naar de volgende les terwijl dit scherm zelf een knop
              // Volgende heeft: die zegt hetzelfde en slaat de rest van de les
              // over.
              function volgendeLesInBeeld(paneel) {
                const knop = [
                  ...paneel.querySelectorAll('[data-les-verder] [data-les-volgende]'),
                ].some((k) => k.getClientRects().length > 0);
                const link = document.querySelector('.pagination-nav__link--next');
                if (!knop || !link || link.getClientRects().length === 0) return false;
                return link.getBoundingClientRect().top < document.documentElement.clientHeight;
              }
            },
            [id, binnenHetScherm.toString()],
          );
        let maat = await klok('meten', meetScherm);
        // Past het scherm niet, dan nog één keer na een halve seconde. De les
        // rekent na een wissel zelf nog (kleinere letters, de vrije ruimte,
        // een lettertype dat binnenkomt), en op een drukke runner was dat
        // na de vaste wachttijd niet altijd klaar: in robotica viel er in
        // één run 12 px code af op een scherm dat in de runs ervoor en
        // lokaal paste. Wat een leerling blijft zien, staat er dan nog; wat
        // alleen even zo stond, komt als waarschuwing in het verslag.
        if (pastNiet(maat, Boolean(scherm.telefoon))) {
          await pagina.waitForTimeout(500);
          await pagina.evaluate(() => window.scrollTo(0, 0));
          const opnieuw = await meetScherm();
          if (!pastNiet(opnieuw, Boolean(scherm.telefoon)))
            teVroeg.push({ les, id, scherm: `${scherm.width}x${scherm.height}` });
          maat = opnieuw;
        }
        const naam = stap
          ? `${label} › ${(await stap.innerText()).replace(/\s+/g, ' ').trim()}`
          : label;
        let naOpen = {};
        if (OPEN && !scherm.telefoon) {
          try {
            naOpen = await meetNaOpen(pagina, paneel, id);
          } catch (/** @type {any} */ fout) {
            console.error(
              `${les} | ${naam} | ${scherm.width} (--open): ${fout.message.split('\n')[0]}`,
            );
          }
        }
        let naKlik = {};
        if (KLIK && !scherm.telefoon) {
          try {
            naKlik = {
              ...(await meetNaKlik(pagina, paneel, id)),
              ...(await meetNaHulp(pagina, paneel, id)),
              ...(await meetNaAntwoord(pagina, paneel, id)),
              ...(await meetNaPuzzel(pagina, paneel, id)),
            };
          } catch (/** @type {any} */ fout) {
            // Een programma dat blijft draaien, houdt de hele pagina vast:
            // de rest van deze les op dit scherm vervalt.
            console.error(`${les} | ${naam} | ${scherm.width}: ${fout.message.split('\n')[0]}`);
            vast = true;
          }
        }
        rijen.push({
          les,
          tab: naam,
          scherm: `${scherm.width}x${scherm.height}`,
          telefoon: Boolean(scherm.telefoon),
          ...maat,
          ...naOpen,
          ...naKlik,
        });
        if (vast) break;
      }
    }
    await context.close();
  }
}

// Een les zonder tabbladen (één sectie, of een korte stap waarvan de
// afsluiter bij de tekst erboven staat) is één scherm: de tekst van de les
// hoort dan ook op het scherm te passen. In de editor-cursus is dat de helft
// van de pagina's, met de git-simulator erop. Ook hier telt wat "past" niet
// ziet: code die zijwaarts is afgesneden of afbreekt, en een dubbel id.
// Eerst mat het alleen de hoogte en de breedte, en zag `--streng` de rest
// op 67 pagina's niet.
const zonderTabs = [];
async function meetZonderTabs(les) {
  for (const scherm of SCHERMEN) {
    const { context, pagina } = await laad(scherm, les);
    await pagina.waitForSelector('.theme-doc-markdown');
    await pagina.evaluate(() => document.fonts.ready);
    await pagina.waitForTimeout(scherm.telefoon ? 100 : 500);
    // Het lettertype van de code laadt pas als er code in beeld komt, en
    // pasCode meet opnieuw als het binnen is (zie meetLes).
    await pagina.evaluate(() => document.fonts.ready);
    if (!scherm.telefoon) {
      const dubbel = await pagina.evaluate(dubbeleIdsOpPagina);
      if (dubbel.length && !dubbeleIds.some((d) => d.les === les)) dubbeleIds.push({ les, dubbel });
    }
    zonderTabs.push({
      les,
      scherm: `${scherm.width}x${scherm.height}`,
      telefoon: Boolean(scherm.telefoon),
      ...(await pagina.evaluate((binnen) => {
        const tekst = document.querySelector('.theme-doc-markdown');
        return {
          over: Math.round(
            tekst.getBoundingClientRect().bottom - document.documentElement.clientHeight,
          ),
          zijwaarts: Math.max(
            0,
            document.documentElement.scrollWidth - document.documentElement.clientWidth,
          ),
          ...new Function(`return ${binnen}`)()(tekst),
        };
      }, binnenHetScherm.toString())),
    });
    await context.close();
  }
}

// Een paar lessen tegelijk, elk in zijn eigen context. De uitkomst staat
// daarna weer in de volgorde van de lessen.
const los = lessen('data-les-zonder-tabs');
const wachtrij = lessen();
if (DELEN > 1 && los.length + wachtrij.length === 0) {
  // Minder lessen dan delen: dit deel heeft er geen. Meld het, zodat een
  // leeg deel niet stil "Elk gemeten scherm past" zegt.
  console.error(`Deel ${DEEL} van ${DELEN}: geen lessen.`);
  process.exit(0);
}
const volgorde = new Map(wachtrij.map((les, i) => [les, i]));
await Promise.all(
  Array.from({ length: TEGELIJK }, async () => {
    for (let les = wachtrij.shift(); les; les = wachtrij.shift()) await meetLes(les);
  }),
);
const opVolgorde = (a, b) => volgorde.get(a.les) - volgorde.get(b.les);
rijen.sort(opVolgorde);
tabrijen.sort(opVolgorde);

const plek = new Map(los.map((les, i) => [les, i]));
await Promise.all(
  Array.from({ length: TEGELIJK }, async () => {
    for (let les = los.shift(); les; les = los.shift()) await meetZonderTabs(les);
  }),
);
zonderTabs.sort((a, b) => plek.get(a.les) - plek.get(b.les));

await browser.close();
server.close();

const naam = (les) => les.replace(/^docs\//, '');
if (PROFIEL)
  console.error(
    `profiel (seconden, opgeteld): ${Object.entries(tijd)
      .map(([wat, ms]) => `${wat} ${Math.round(ms / 1000)}`)
      .join(', ')}`,
  );
// Versplinterd: twee schermen na elkaar die samen op het kleinste scherm
// passen (zie versplinterd in meet-selectie.js).
const kleinste = SCHERMEN.find((s) => !s.telefoon);
const splinters = [];
{
  const perLes = new Map();
  for (const r of rijen.filter((r) => r.scherm === `${kleinste.width}x${kleinste.height}`))
    perLes.set(r.les, [...(perLes.get(r.les) ?? []), r]);
  for (const [les, schermen] of perLes)
    for (const v of versplinterd(schermen)) splinters.push({ les, ...v });
}
if (ALS_JSON) {
  console.log(
    JSON.stringify(
      {
        kolomBreedte,
        rijen,
        tabrijen,
        dubbeleIds,
        opnieuwOpgebouwd: [...opnieuwOpgebouwd.keys()],
        zonderTabs,
        splinters,
      },
      null,
      2,
    ),
  );
} else {
  for (const { width, height } of SCHERMEN.filter((s) => !s.telefoon)) {
    const scherm = `${width}x${height}`;
    const deze = rijen.filter((r) => r.scherm === scherm);
    const past = deze.filter((r) => r.over <= 0);
    console.log(`\n## ${scherm}: ${past.length} van ${deze.length} schermen passen\n`);
    console.log('| Les | Tabblad of stap | Velden | Te lang (px) |');
    console.log('|---|---|---:|---:|');
    for (const r of deze.filter((r) => r.over > 0).sort((a, b) => b.over - a.over))
      console.log(`| ${naam(r.les)} | ${r.tab} | ${r.velden} | ${r.over} |`);
    const dubbel = tabrijen.filter((t) => t.scherm === scherm && t.regels > 1);
    console.log(
      dubbel.length
        ? `\nDe rij tabbladen staat op meer dan één regel in: ${dubbel.map((t) => naam(t.les)).join(', ')}.`
        : '\nDe rij tabbladen staat in elke les op één regel.',
    );
  }
  if (KLIK) {
    for (const [veld, wat] of [
      ['naUitvoeren', 'Uitvoeren'],
      ['naStappen', 'Stap voor stap'],
      ['naHulp', 'Tip en Oplossing in het veld'],
      ['naAntwoord', 'een antwoord op de vraag'],
      ['naPuzzel', 'Controleer in de puzzel'],
    ]) {
      const gemeten = rijen.filter((r) => r[veld] !== undefined);
      const telang = gemeten.filter((r) => r.over <= 0 && r[veld] > 0);
      console.log(
        `\n## Na een klik op ${wat}: ${telang.length} van ${gemeten.length} metingen niet meer passend\n`,
      );
      for (const r of telang.sort((a, b) => b[veld] - a[veld]))
        console.log(`- ${naam(r.les)} | ${r.tab} | ${r.scherm}: ${r[veld]} px te lang`);
    }
  }
  if (OPEN) {
    const gemeten = rijen.filter((r) => r.naOpen !== undefined);
    const telang = gemeten.filter((r) => r.over <= 0 && r.naOpen > 0);
    console.log(
      `\n## Met een uitklapblok open: ${telang.length} van ${gemeten.length} metingen niet meer passend\n`,
    );
    for (const r of telang.sort((a, b) => b.naOpen - a.naOpen))
      console.log(
        `- ${naam(r.les)} | ${r.tab} | ${r.scherm}: "${r.naOpenBlok}" ${r.naOpen} px te lang`,
      );
    const alles = gemeten.filter((r) => r.over <= 0 && r.naAllesOpen > 0 && r.open.length > 1);
    console.log(
      `\n## Met alle uitklapblokken tegelijk open (schermen met meer dan één): ${alles.length} niet meer passend\n`,
    );
    for (const r of alles.sort((a, b) => b.naAllesOpen - a.naAllesOpen))
      console.log(
        `- ${naam(r.les)} | ${r.tab} | ${r.scherm}: ${r.naAllesOpen} px te lang (${r.open.map((o) => `"${o.blok}"`).join(', ')})`,
      );
  }
  // Per tabblad één keer, op het kleinste brede scherm.
  const [smal] = SCHERMEN.filter((s) => !s.telefoon);
  const dubbeleRij = new Map();
  for (const r of rijen.filter((r) => r.scherm === `${smal.width}x${smal.height}`))
    if (r.stapregels > 1) dubbeleRij.set(`${naam(r.les)} | ${r.tab.split(' › ')[0]}`, r.stapregels);
  console.log(`\n## Een rij stappen op meer dan één regel: ${dubbeleRij.size} tabbladen\n`);
  for (const [waar, regels] of dubbeleRij) console.log(`- ${waar}: ${regels} regels`);
  const metLink = rijen.filter((r) => r.volgendeLes);
  console.log(
    `\n## De link naar de volgende les naast de knop Volgende: ${metLink.length} schermen\n`,
  );
  for (const r of metLink) console.log(`- ${naam(r.les)} | ${r.tab} | ${r.scherm}`);
  const breed = rijen.filter((r) => r.zijwaarts > 0);
  console.log(`\n## Zijwaarts schuiven: ${breed.length} schermen\n`);
  for (const r of breed.sort((a, b) => b.zijwaarts - a.zijwaarts))
    console.log(`- ${naam(r.les)} | ${r.tab} | ${r.scherm}: ${r.zijwaarts} px te breed`);
  // Wat een scherm dat past toch verbergt, op het kleinste brede scherm.
  const [eerste] = SCHERMEN.filter((s) => !s.telefoon);
  const klein = rijen.filter((r) => r.scherm === `${eerste.width}x${eerste.height}`);
  const af = klein.filter((r) => r.afgesneden > 0);
  console.log(`\n## Code zijwaarts afgesneden: ${af.length} schermen\n`);
  for (const r of af.sort((a, b) => b.afgesneden - a.afgesneden))
    console.log(`- ${naam(r.les)} | ${r.tab}: ${r.afgesneden} px verborgen`);
  const gebroken = klein.filter((r) => r.afgebroken > 0);
  console.log(`\n## Een regel code die afbreekt: ${gebroken.length} schermen\n`);
  for (const r of gebroken) console.log(`- ${naam(r.les)} | ${r.tab}`);
  const kleiner = klein.filter((r) => r.letters < 14);
  console.log(`\n## Code met kleinere letters: ${kleiner.length} schermen\n`);
  for (const r of kleiner.sort((a, b) => a.letters - b.letters).slice(0, 20))
    console.log(`- ${naam(r.les)} | ${r.tab}: ${r.letters} px`);
  const vak = klein.filter((r) => r.schuift.length > 0);
  console.log(`\n## Een programma in een vak dat schuift: ${vak.length} schermen\n`);
  for (const r of vak)
    for (const v of r.schuift)
      console.log(`- ${naam(r.les)} | ${r.tab}: ${v.zichtbaar} van de ${v.regels} regels te zien`);
  const weinig = klein.filter((r) =>
    (r.editors ?? []).some((e) => e.zichtbaar < Math.min(MIN_EDITOR, e.regels)),
  );
  console.log(
    `\n## Een editor met minder dan ${MIN_EDITOR} regels in beeld: ${weinig.length} schermen\n`,
  );
  for (const r of weinig)
    for (const e of r.editors)
      console.log(`- ${naam(r.les)} | ${r.tab}: ${e.zichtbaar} van de ${e.regels} regels te zien`);
  const zonder = klein.filter((r) => r.kleinZonderVergroting > 0);
  console.log(
    `\n## Plaatjes onder een derde van hun grootte: ${klein.filter((r) => r.klein > 0).length} schermen, waarvan ${zonder.length} zonder vergroting\n`,
  );
  for (const r of zonder) console.log(`- ${naam(r.les)} | ${r.tab}`);
  for (const { width, height } of SCHERMEN.filter((sch) => !sch.telefoon)) {
    const scherm = `${width}x${height}`;
    const deze = zonderTabs.filter((r) => r.scherm === scherm);
    const telang = deze.filter((r) => r.over > 0).sort((a, b) => b.over - a.over);
    console.log(
      `\n## ${scherm}, pagina's zonder tabbladen: ${deze.length - telang.length} van ${deze.length} passen\n`,
    );
    for (const r of telang) console.log(`- ${naam(r.les)}: ${r.over} px te lang`);
  }
  const zonderKlein = zonderTabs.filter((r) => r.scherm === `${eerste.width}x${eerste.height}`);
  const zonderAf = zonderKlein.filter((r) => r.afgesneden > 0);
  console.log(`\n## Pagina's zonder tabbladen, code zijwaarts afgesneden: ${zonderAf.length}\n`);
  for (const r of zonderAf.sort((a, b) => b.afgesneden - a.afgesneden))
    console.log(`- ${naam(r.les)}: ${r.afgesneden} px verborgen`);
  const zonderGebroken = zonderKlein.filter((r) => r.afgebroken > 0);
  console.log(
    `\n## Pagina's zonder tabbladen, een regel code die afbreekt: ${zonderGebroken.length}\n`,
  );
  for (const r of zonderGebroken)
    console.log(
      `- ${naam(r.les)}: ${r.afgebroken} blokken${r.afgebrokenCode ? `, waarvan ${r.afgebrokenCode} met een taal` : ''}`,
    );
  console.log(
    `\n## Schermen die samen op één scherm passen: ${splinters.length}${VOLLE_SCHERMEN.includes(SITE) ? '' : ' (in deze cursus geen fout)'}\n`,
  );
  for (const v of splinters)
    console.log(`- ${naam(v.les)}: ${v.eerste} en ${v.tweede} (dan nog ${v.over} px vrij)`);
  const gevuld = rijen
    .filter((r) => r.scherm === `${eerste.width}x${eerste.height}` && typeof r.inhoud === 'number')
    .map((r) => {
      const ruimte = r.inhoud - r.over;
      return ruimte > 0 ? Math.min(1, r.inhoud / ruimte) : 1;
    });
  if (gevuld.length)
    console.log(
      `\nGemiddeld is een scherm voor ${Math.round((gevuld.reduce((a, b) => a + b, 0) / gevuld.length) * 100)}% gevuld; ${gevuld.filter((g) => g < 0.5).length} van de ${gevuld.length} voor minder dan de helft.`,
    );
  console.log(`\n## Dubbele id's: ${dubbeleIds.length} pagina's\n`);
  for (const d of dubbeleIds) console.log(`- ${naam(d.les)}: ${d.dubbel.join(', ')}`);
  console.log(`\n## Pagina's die React opnieuw opbouwt: ${opnieuwOpgebouwd.size}\n`);
  for (const [les, melding] of opnieuwOpgebouwd) console.log(`- ${naam(les)}: ${melding}`);
  console.log(`\nDe les gebruikt ${kolomBreedte}% van de breedte naast de lessenlijst.`);
}

if (teVroeg.length) {
  console.log(`\n## Pas bij de tweede meting passend: ${teVroeg.length} schermen\n`);
  for (const r of teVroeg) {
    console.log(`- ${r.les} | ${r.id} | ${r.scherm}`);
    if (STRENG)
      console.error(
        `::warning::${r.les} | ${r.id} | ${r.scherm}: paste pas bij de tweede meting (de les was nog aan het rekenen)`,
      );
  }
}

if (STRENG) {
  const uitzonderingen = JSON.parse(
    readFileSync(new URL('./meet-les-tabs-uitzonderingen.json', import.meta.url), 'utf8'),
  ).filter((u) => u.site === SITE);
  const bewust = (les, tab) =>
    uitzonderingen.some((u) => u.les === les && (u.tab === undefined || u.tab === tab));
  const fouten = [];
  for (const r of rijen) {
    if (bewust(r.les, r.tab)) continue;
    if (!r.telefoon && r.over > 0)
      fouten.push(`${r.les} | ${r.tab} | ${r.scherm}: ${r.over} px te lang`);
    if (r.zijwaarts > 0)
      fouten.push(`${r.les} | ${r.tab} | ${r.scherm}: ${r.zijwaarts} px te breed`);
    if (!r.telefoon && r.afgesneden > 0)
      fouten.push(`${r.les} | ${r.tab} | ${r.scherm}: code ${r.afgesneden} px afgesneden`);
    for (const e of r.telefoon ? [] : (r.editors ?? []))
      if (e.zichtbaar < Math.min(KLEINSTE_EDITOR, e.regels))
        fouten.push(
          `${r.les} | ${r.tab} | ${r.scherm}: de editor laat ${e.zichtbaar} van de ${e.regels} regels zien`,
        );
  }
  for (const t of tabrijen)
    if (t.regels > 1 && !bewust(t.les))
      fouten.push(`${t.les} | ${t.scherm}: de rij tabbladen staat op ${t.regels} regels`);
  for (const r of zonderTabs) {
    if (bewust(r.les)) continue;
    if (!r.telefoon && r.over > 0) fouten.push(`${r.les} | ${r.scherm}: ${r.over} px te lang`);
    if (r.zijwaarts > 0) fouten.push(`${r.les} | ${r.scherm}: ${r.zijwaarts} px te breed`);
    if (!r.telefoon && r.afgesneden > 0)
      fouten.push(`${r.les} | ${r.scherm}: code ${r.afgesneden} px afgesneden`);
    // Een foutmelding of uitvoer van de terminal mag afbreken, code niet.
    if (!r.telefoon && r.afgebrokenCode > 0)
      fouten.push(
        `${r.les} | ${r.scherm}: ${r.afgebrokenCode} codeblokken met een regel die afbreekt`,
      );
  }
  for (const d of dubbeleIds)
    if (!bewust(d.les)) fouten.push(`${d.les}: dubbele id's ${d.dubbel.join(', ')}`);
  // Geen uitzondering mogelijk: dit is altijd een fout in de HTML.
  for (const les of opnieuwOpgebouwd.keys())
    fouten.push(
      `${les}: React bouwt de pagina na het laden opnieuw op (#418). De browser leest de HTML anders dan React, bijvoorbeeld door een <summary> zonder lege regel eronder of tekst in een <iframe>`,
    );
  if (VOLLE_SCHERMEN.includes(SITE))
    for (const v of splinters)
      if (!bewust(v.les, v.eerste) && !bewust(v.les, v.tweede))
        fouten.push(
          `${v.les} | ${v.eerste} en ${v.tweede}: passen samen op één scherm (dan nog ${v.over} px vrij); zet ze bij elkaar`,
        );
  if (fouten.length) {
    console.error(`\nFouten: ${fouten.length} (schermen: zie de schrijfgids, §2)`);
    for (const f of fouten) console.error(`- ${f}`);
    console.error(
      'Splits een te lang scherm met een ### of kort het in; staat het bewust zo, zet het met een reden in scripts/meet-les-tabs-uitzonderingen.json.',
    );
    process.exit(1);
  }
  console.error('Elk gemeten scherm past.');
}
