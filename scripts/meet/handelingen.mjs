// Wat het meetscript in een scherm doet zoals een leerling: klikken op
// Uitvoeren, Tip en Oplossing, een vraag beantwoorden, een puzzel oplossen,
// uitklapblokken openen (`--klik` en `--open` van meet-les-tabs.mjs). Elke
// functie meet na elke klik hoeveel pixels het scherm dan over de rand gaat.

import { overDeRand } from './in-de-pagina.mjs';

const over = (pagina, id) => pagina.evaluate(overDeRand, id);

// Een knop van het veld, niet de knop van een stap: pixel-art stap 5 heeft
// een stap die zelf "Stap voor stap" heet.
const KNOP = 'button:visible:not([role=tab])';

const binnen = (belofte, ms) =>
  Promise.race([
    belofte,
    new Promise((_, nee) => setTimeout(() => nee(new Error('duurt te lang')), ms)),
  ]);

/**
 * De knop Stop van de speeltuin van play, als hij er is. Na een run die op
 * een fatale fout eindigt, is hij weg: een klik wachtte dan dertig seconden
 * en brak de meting van de les af, in plaats van het scherm te meten.
 */
async function stopSpel(paneel) {
  const stop = paneel.locator(KNOP, { hasText: 'Stop' }).first();
  if ((await stop.count()) > 0) await stop.click({ timeout: 2000 }).catch(() => {});
}

/**
 * Klikt in het scherm dat open staat op Uitvoeren en op Stap voor stap, en
 * meet na elke klik. Leeg als er geen Python-veld staat of het veld op een
 * antwoord zou wachten.
 */
export async function meetNaKlik(pagina, paneel, id) {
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
export async function meetNaHulp(pagina, paneel, id) {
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
export async function meetNaAntwoord(pagina, paneel, id) {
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
export async function meetNaPuzzel(pagina, paneel, id) {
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
export async function meetNaOpen(pagina, paneel, id) {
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
 * De lijst met lessen links inklappen (`--lijst-dicht`). De les is dan 255
 * pixels breder: tekst breekt minder af, maar een plaatje of een veld dat met
 * de breedte meegroeit, kan hoger worden. Op een telefoon is er geen knop.
 */
export async function klapLijstIn(pagina) {
  const knop = pagina.locator('button[class*="collapseSidebarButton"]').first();
  if ((await knop.count()) === 0 || !(await knop.isVisible())) return;
  await knop.evaluate((el) => el.click());
  await pagina
    .locator('[class*="expandButton"]')
    .first()
    .waitFor({ state: 'visible', timeout: 5000 });
}
