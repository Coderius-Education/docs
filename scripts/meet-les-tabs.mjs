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
// opnieuw. Staat het stuk in geen enkel pad, dan stopt het met afsluitcode 2.
// Het opent vier lessen tegelijk (`--tegelijk=1` voor één): de 150 pagina's
// van de python-cursus kostten na elkaar zestien minuten.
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
// scripts/meet-les-tabs-uitzonderingen.json. CI klikt niet; met `--klik` erbij
// telt ook een scherm dat na een klik niet meer past. Een open uitklapblok
// (`--open`) telt niet: een open antwoord schuift in zijn eigen vak als het
// scherm anders te lang wordt (openBlokInVak).
//
// Dit bestand opent de lessen en houdt de metingen bij. De rest staat in
// scripts/meet/: de vlaggen (opties), de build (build), wat er in de pagina
// wordt uitgerekend (in-de-pagina), wanneer een scherm stilstaat (wachten),
// de klikken van een leerling (handelingen) en het verslag (verslag). Zet een
// nieuw bestand daar ook in METER van packages/shared/build-hash.js.

import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { chromium } from 'playwright';
import { MET_TABS, ZONDER_TABS, lessenIn, serveer } from './meet/build.mjs';
import {
  klapLijstIn,
  meetNaAntwoord,
  meetNaHulp,
  meetNaKlik,
  meetNaOpen,
  meetNaPuzzel,
} from './meet/handelingen.mjs';
import {
  binnenHetScherm,
  breedteVanDeLes,
  dubbeleIdsOpPagina,
  maatVanScherm,
  maatZonderTabs,
  regelsTabrij,
} from './meet/in-de-pagina.mjs';
import { leesOpties } from './meet/opties.mjs';
import { foutenIn, naamVan, splintersIn, verslag } from './meet/verslag.mjs';
import { volgAanvragen, wachtOpRust } from './meet/wachten.mjs';

const require = createRequire(import.meta.url);
const { SITES_BY_ID, siteDir } = require('../packages/shared/sites.js');
const {
  EDITOR_VAN_VELD,
  deelVan,
  docsMappen,
  houdtNummers,
  isHydratieFout,
  lessenVoorMeting,
  pastNiet,
} = require('../packages/shared/meet-selectie.js');

let opties;
try {
  opties = leesOpties(process.argv.slice(2));
} catch (/** @type {any} */ fout) {
  console.error(fout.message);
  process.exit(2);
}
const { site: SITE, streng: STRENG, deel: DEEL, delen: DELEN, vasteWacht: VASTE_WACHT } = opties;

const tijd = {};
async function klok(wat, werk) {
  if (!opties.profiel) return werk();
  const begin = performance.now();
  try {
    return await werk();
  } finally {
    tijd[wat] = (tijd[wat] ?? 0) + performance.now() - begin;
  }
}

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
const PYTHON_RUNTIME = /\/pyodide\/(?!pyodide\.js(\?|$))[^/]+$/;
const BUILD = resolve(join(siteDir(SITE), 'build'));
const BASIS = `/${SITES_BY_ID[SITE].path}/`;
const SCHERMEN = [
  { width: 1280, height: 720 },
  { width: 1366, height: 768 },
  // Op een telefoon scrolt de leerling; hier telt alleen zijwaarts.
  { width: 390, height: 800, telefoon: true },
];

if (!existsSync(BUILD)) {
  console.error(`Geen build in ${BUILD}. Bouw de site eerst.`);
  process.exit(2);
}

// Met --bronnen: alleen de lessen die de wijziging raakt.
let KEUZE = null;
if (opties.bronnen) {
  const config = join(siteDir(SITE), 'docusaurus.config.ts');
  const configBron = existsSync(config) ? readFileSync(config, 'utf8') : '';
  const keuze = lessenVoorMeting({
    plan: JSON.parse(readFileSync(opties.bronnen, 'utf8')),
    site: SITE,
    siteMap: siteDir(SITE),
    lessen: lessenIn(BUILD, [MET_TABS, ZONDER_TABS]),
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

// Elke `--les` hoort een les te raken. Anders meet het script stil iets anders
// dan je vroeg, of zegt het "Elk gemeten scherm past" over niets.
const alleLessen = lessenIn(BUILD, [MET_TABS, ZONDER_TABS]);
const onbekend = opties.alleen.filter((stuk) => !alleLessen.some((les) => les.includes(stuk)));
if (onbekend.length) {
  console.error(
    `Geen les met ${onbekend.join(' of ')} in het pad. Schrijf een stuk van het adres, zoals --les=js-basics/events; de vlag mag vaker.`,
  );
  process.exit(2);
}

/** De lessen met dit merk die deze run meet: na de keuze, `--les` en `--deel`. */
function teMeten(merk) {
  const lessen = lessenIn(BUILD, [merk]).filter(
    (les) =>
      (!KEUZE || KEUZE.has(les)) &&
      (!opties.alleen.length || opties.alleen.some((stuk) => les.includes(stuk))),
  );
  return deelVan(lessen, DEEL, DELEN);
}
const zonder = teMeten(ZONDER_TABS);
const met = teMeten(MET_TABS);
if (met.length + zonder.length === 0) {
  if (DELEN > 1) {
    console.error(`Deel ${DEEL} van ${DELEN}: geen lessen.`);
    process.exit(0);
  }
  console.error('Geen les om te meten.');
  process.exit(2);
}

const server = await serveer(BUILD, BASIS);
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
  ...(opties.verborgenBalken ? {} : { ignoreDefaultArgs: ['--hide-scrollbars'] }),
});
/** Een context op de maat van een scherm. Een telefoon heeft schuifbalken
 *  die over de inhoud liggen en geen muis. */
async function nieuweContext(scherm) {
  const context = await browser.newContext({
    viewport: { width: scherm.width, height: scherm.height },
    ...(opties.zonderPython ? { serviceWorkers: 'block' } : {}),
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
  if (opties.zonderPython) await context.route(PYTHON_RUNTIME, () => {});
  return context;
}

const rijen = [];
const tabrijen = [];
const dubbeleIds = [];
// De lessen die React na het laden opnieuw opbouwt (isHydratieFout).
const opnieuwOpgebouwd = new Map();
let kolomBreedte = null;

/**
 * Een les openen in een verse context. Laadt hij niet binnen de tijd, dan
 * nog één keer: in CI gaf een les van web op één runner geen `load` binnen
 * dertig seconden, terwijl dezelfde build een run eerder gewoon laadde, en
 * dan viel de meting van de hele cursus om. Een les die twee keer niet laadt,
 * is een fout.
 */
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
      if (opties.lijstDicht) await klapLijstIn(pagina);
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

/** Schermen die bij de eerste meting niet pasten en een halve seconde later wel. */
const teVroeg = [];

/** Wat van de hele pagina geldt, en niet van een tabblad. */
async function meetPagina(pagina, les, scherm) {
  if (scherm.telefoon) return;
  const dubbel = await pagina.evaluate(dubbeleIdsOpPagina);
  if (dubbel.length && !dubbeleIds.some((d) => d.les === les)) dubbeleIds.push({ les, dubbel });
}

/**
 * Een oefenveld is klaar als de editor staat (EDITOR_VAN_VELD in
 * meet-selectie.js); de hoogte die het voorbeeld zelf meldt, komt daarna.
 */
const wachtOpEditors = (pagina, id) =>
  pagina
    .waitForFunction(
      ([id, editor]) => {
        const paneel = document.querySelector(`[data-les-tab="${CSS.escape(id)}"]`);
        return [...paneel.querySelectorAll('[data-zaad]')].every((v) => v.querySelector(editor));
      },
      [id, EDITOR_VAN_VELD],
      { timeout: 10_000 },
    )
    .catch(() => {});

async function wachtTotStil(pagina, id, telefoon) {
  if (!VASTE_WACHT) return klok('wachten', () => wachtOpRust(pagina, id, telefoon));
  await pagina.waitForTimeout(telefoon ? 50 : 400);
  // Het lettertype van de code laadt pas als er code in beeld komt, en
  // pasCode meet opnieuw als het binnen is (loadingdone). Op de runner
  // van CI was het na 400 ms nog niet binnen: daar viel code van 62
  // tekens 27 px af die lokaal paste. Dus wachten tot elk lettertype
  // er is, en pasCode een frame geven.
  await pagina.evaluate(() => document.fonts.ready);
  await pagina.waitForTimeout(telefoon ? 50 : 150);
}

/** De maten van het scherm dat open staat, zo nodig van een tweede meting. */
async function meetMaat(pagina, les, id, scherm) {
  const telefoon = Boolean(scherm.telefoon);
  const meet = async () => {
    await pagina.evaluate(() => window.scrollTo(0, 0));
    return pagina.evaluate(maatVanScherm, [id, binnenHetScherm.toString()]);
  };
  const maat = await klok('meten', meet);
  if (!pastNiet(maat, telefoon)) return maat;
  // Past het scherm niet, dan nog één keer na een halve seconde. De les
  // rekent na een wissel zelf nog (kleinere letters, de vrije ruimte,
  // een lettertype dat binnenkomt), en op een drukke runner was dat
  // na de vaste wachttijd niet altijd klaar: in robotica viel er in
  // één run 12 px code af op een scherm dat in de runs ervoor en
  // lokaal paste. Wat een leerling blijft zien, staat er dan nog; wat
  // alleen even zo stond, komt als waarschuwing in het verslag.
  await pagina.waitForTimeout(500);
  const opnieuw = await meet();
  if (!pastNiet(opnieuw, telefoon)) teVroeg.push({ les, id, scherm: naamVan(scherm) });
  return opnieuw;
}

/** Eén scherm: een tabblad zonder stappen, of een stap. Geeft terug of de pagina vastloopt. */
async function meetScherm({ pagina, paneel, les, id, scherm, tab }) {
  await wachtTotStil(pagina, id, Boolean(scherm.telefoon));
  const maat = await meetMaat(pagina, les, id, scherm);
  const mislukt = (fout, vlag = '') =>
    console.error(`${les} | ${tab} | ${scherm.width}${vlag}: ${fout.message.split('\n')[0]}`);
  let naOpen = {};
  if (opties.open && !scherm.telefoon) {
    try {
      naOpen = await meetNaOpen(pagina, paneel, id);
    } catch (/** @type {any} */ fout) {
      mislukt(fout, ' (--open)');
    }
  }
  let naKlik = {};
  let vast = false;
  if (opties.klik && !scherm.telefoon) {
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
      mislukt(fout);
      vast = true;
    }
  }
  rijen.push({
    les,
    tab,
    scherm: naamVan(scherm),
    telefoon: Boolean(scherm.telefoon),
    ...maat,
    ...naOpen,
    ...naKlik,
  });
  return vast;
}

/** Elk tabblad en elke stap van een les op één scherm. */
async function meetTabbladen(pagina, les, scherm) {
  for (const tab of await pagina.locator('[data-tab]').all()) {
    const id = await tab.getAttribute('data-tab');
    const label = (await tab.innerText()).trim();
    await klok('klikken', () => klikIn(tab));
    await wachtOpEditors(pagina, id);
    const paneel = pagina.locator(`[data-les-tab="${id}"]`);
    // Een tabblad met stappen meet per stap; zonder stappen één keer.
    // Alleen stappen die te zien zijn: een deel met stappen kan in een
    // uitklapblok staan dat dicht is (de uitleg van I2C bij robotica).
    const stappen = await paneel.locator('[data-stap]:visible').all();
    for (const stap of stappen.length ? stappen : [null]) {
      if (stap) await klok('klikken', () => klikIn(stap));
      const naam = stap && (await stap.innerText()).replace(/\s+/g, ' ').trim();
      const deze = { pagina, paneel, les, id, scherm, tab: naam ? `${label} › ${naam}` : label };
      if (await meetScherm(deze)) return;
    }
  }
}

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
    kolomBreedte ??= await pagina.evaluate(breedteVanDeLes);
    if (!scherm.telefoon)
      tabrijen.push({
        les,
        scherm: naamVan(scherm),
        regels: await pagina.evaluate(regelsTabrij),
      });
    await meetPagina(pagina, les, scherm);
    await meetTabbladen(pagina, les, scherm);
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
    // pasCode meet opnieuw als het binnen is (zie wachtTotStil).
    await pagina.evaluate(() => document.fonts.ready);
    await meetPagina(pagina, les, scherm);
    zonderTabs.push({
      les,
      scherm: naamVan(scherm),
      telefoon: Boolean(scherm.telefoon),
      ...(await pagina.evaluate(maatZonderTabs, binnenHetScherm.toString())),
    });
    await context.close();
  }
}

/**
 * Een paar lessen tegelijk, elk in zijn eigen context. De uitkomst staat
 * daarna weer in de volgorde van de lessen.
 */
async function meetAlle(lessen, meet, ...uitkomsten) {
  const wachtrij = [...lessen];
  await Promise.all(
    Array.from({ length: opties.tegelijk }, async () => {
      for (let les = wachtrij.shift(); les; les = wachtrij.shift()) await meet(les);
    }),
  );
  const plek = new Map(lessen.map((les, i) => [les, i]));
  for (const uitkomst of uitkomsten) uitkomst.sort((a, b) => plek.get(a.les) - plek.get(b.les));
}
await meetAlle(met, meetLes, rijen, tabrijen);
await meetAlle(zonder, meetZonderTabs, zonderTabs);

await browser.close();
server.close();

if (opties.profiel)
  console.error(
    `profiel (seconden, opgeteld): ${Object.entries(tijd)
      .map(([wat, ms]) => `${wat} ${Math.round(ms / 1000)}`)
      .join(', ')}`,
  );
const gemeten = {
  kolomBreedte,
  rijen,
  tabrijen,
  dubbeleIds,
  opnieuwOpgebouwd,
  zonderTabs,
  splinters: splintersIn(rijen, SCHERMEN),
  teVroeg,
};
console.log(
  opties.alsJson
    ? JSON.stringify({ ...gemeten, opnieuwOpgebouwd: [...opnieuwOpgebouwd.keys()] }, null, 2)
    : verslag({ ...gemeten, site: SITE, schermen: SCHERMEN, klik: opties.klik, open: opties.open }),
);

if (STRENG) {
  for (const r of teVroeg)
    console.error(
      `::warning::${r.les} | ${r.id} | ${r.scherm}: paste pas bij de tweede meting (de les was nog aan het rekenen)`,
    );
  const uitzonderingen = JSON.parse(
    readFileSync(new URL('./meet-les-tabs-uitzonderingen.json', import.meta.url), 'utf8'),
  );
  const fouten = foutenIn({ ...gemeten, site: SITE, uitzonderingen });
  if (fouten.length) {
    console.error(`\nFouten: ${fouten.length} (schermen: zie de schrijfgids, §2)`);
    for (const f of fouten) console.error(`- ${f}`);
    console.error(
      'Splits een te lang scherm met een ### of kort het in; staat het bewust zo, zet het met een reden in scripts/meet-les-tabs-uitzonderingen.json.',
    );
    process.exit(1);
  }
  console.error(`Elk gemeten scherm past (${rijen.length + zonderTabs.length} metingen).`);
}
