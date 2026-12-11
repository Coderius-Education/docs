// Wat er op het scherm over is, gaat naar het plaatje of het codevak.
//
// Een paneel past op het scherm doordat een plaatje hooguit 240 pixels hoog
// is en een lang programma in zijn eigen vak schuift. Vaak is er daarna nog
// ruimte over: bij de joystick van robotica stond het aansluitschema op 128
// bij 240 pixels, met 150 pixels leeg eronder, en van een script van 46
// regels waren er twaalf te zien. Die ruimte gaat naar één onderdeel van het
// paneel: het codevak dat schuift, of anders het plaatje naast zijn tekst.
//
// Alleen op een breed scherm (op een telefoon scrolt de leerling), en niet in
// een paneel met een oefenveld: dat neemt de ruimte zelf (pasHoogte.ts).

import { MARGE } from './pasHoogte';

/** Vanaf deze breedte staat de lessenlijst links en past een paneel op het scherm. */
export const BREED = 997;

/** Minder dan dit is het verschuiven niet waard. */
const MINSTE = 8;

/** Lager dan dit wordt een codevak niet: acht regels code. */
export const KLEINSTE_VAK = 190;

/**
 * Zoveel pixels mag een codeblok dat helemaal te zien is, inleveren als het
 * scherm anders niet past: een regel of vier. Daarboven is het aan de auteur
 * om de stap te splitsen.
 */
export const NOODGREEP = 80;

/** Zo hoog blijft het vak met de terugkoppeling van een vraag minstens. */
export const KLEINSTE_NA = 90;

/**
 * En zo hoog blijft een tip of antwoord dat open staat minstens: acht regels
 * code. Met de 90 pixels van hierboven liet een open oplossing in Godot drie
 * regels zien van een script van 35 (opdracht 6.2.b), en twee van het
 * exportrecept: het scherm "paste", maar lezen ging niet. Is er zo weinig
 * ruimte, dan schuift de pagina voor de rest.
 */
export const KLEINSTE_OPEN = 190;

/**
 * De hoogte van een codevak dat al schuift, als het paneel `tekort` pixels
 * te lang is voor het scherm. Het vak geeft toe tot het paneel past, maar
 * niet verder dan KLEINSTE_VAK.
 */
export function vakHoogte(hoogte: number, tekort: number): number {
  if (tekort <= 0 || hoogte <= KLEINSTE_VAK) return hoogte;
  return Math.max(KLEINSTE_VAK, hoogte - tekort);
}

export interface Maten {
  /** De hoogte van het scherm (`window.innerHeight`). */
  scherm: number;
  /** Van de bovenkant van de pagina tot de onderkant van het paneel. */
  onderkant: number;
}

/** Hoeveel pixels er onder het paneel nog vrij zijn, of 0. */
export function speling({ scherm, onderkant }: Maten): number {
  const vrij = Math.floor(scherm - onderkant - MARGE);
  return vrij >= MINSTE ? vrij : 0;
}

/**
 * De hoogte van het vak van een plaatje als het `vrij` pixels erbij krijgt.
 * Nooit hoger dan het plaatje op de breedte van het vak wordt, en nooit hoger
 * dan het plaatje zelf: een plaatje wordt niet opgeblazen.
 */
export function plaatjeHoogte(
  vak: { breedte: number; hoogte: number },
  plaatje: { breedte: number; hoogte: number },
  vrij: number,
): number {
  if (plaatje.breedte <= 0 || plaatje.hoogte <= 0) return vak.hoogte;
  const opBreedte = (plaatje.hoogte * vak.breedte) / plaatje.breedte;
  const hoogste = Math.min(opBreedte, plaatje.hoogte);
  return Math.round(Math.max(vak.hoogte, Math.min(vak.hoogte + vrij, hoogste)));
}

const zichtbaar = (el: Element) => !el.closest('[hidden], details:not([open])');

/** Het kind van `rij` waar `el` in staat: de kolom van de code of de uitleg. */
function kolomVan(rij: HTMLElement, el: HTMLElement): HTMLElement {
  let kolom = el;
  while (kolom.parentElement && kolom.parentElement !== rij) kolom = kolom.parentElement;
  return kolom.parentElement === rij ? kolom : el;
}

/** Wat de vorige keer is aangepast, per wortel: dat gaat eerst terug. */
const aangepast = new WeakMap<HTMLElement, HTMLElement[]>();

/**
 * Geef de vrije ruimte van het open paneel aan zijn codevak of zijn plaatje.
 * Roep dit aan na elke wissel van tabblad of stap, na het laden van een
 * plaatje en na een andere maat van het venster.
 */
export function verdeelSpeling(wortel: HTMLElement): void {
  const paneel = wortel.querySelector<HTMLElement>(':scope > [data-les-tab]:not([hidden])');
  if (!paneel) return;
  // Staat er een tip of antwoord open, dan is het paneel langer dan het
  // scherm, wat we ook doen. Opnieuw meten liet het plaatje krimpen op het
  // moment dat de leerling een antwoord opende.
  if (paneel.querySelector('details[open]')) return;
  for (const el of aangepast.get(wortel) ?? []) {
    el.style.removeProperty('max-height');
    el.style.removeProperty('min-height');
  }
  aangepast.delete(wortel);
  // Een oefenveld dat te zien is, neemt de ruimte zelf. Een veld in een stap
  // die dicht is niet: het tabblad kreeg de markering van zo'n veld, en dan
  // kromp of groeide er in geen enkele stap van dat tabblad nog iets (een
  // voorspelvraag in de python-cursus was na het antwoord tachtig pixels te
  // lang, met een veld twee stappen verder).
  const velden = Array.from(paneel.querySelectorAll<HTMLElement>('[data-les-veld]'));
  const metVeld = velden.length
    ? velden.some(zichtbaar)
    : [paneel, ...Array.from(paneel.querySelectorAll<HTMLElement>('[data-les-stap]'))].some(
        (p) => zichtbaar(p) && p.hasAttribute('data-heeft-veld'),
      );
  if (window.innerWidth < BREED || metVeld) return;
  const onderkant = paneel.getBoundingClientRect().bottom + window.scrollY;
  const vrij = speling({ scherm: window.innerHeight, onderkant });
  if (!vrij) {
    // Het paneel is te lang. Een codevak dat al schuift, geeft toe: de
    // leerling schuift daar toch al, en de pagina hoeft dan niet ook nog te
    // schuiven. In fullstack staat een endpoint van dertig regels met zijn
    // uitleg ernaast en een alinea eronder: veertig pixels te lang.
    let tekort = Math.ceil(onderkant + MARGE - window.innerHeight);
    if (tekort <= 0) return;
    const schuift = (el: HTMLElement) => el.scrollHeight > el.clientHeight + 4;
    const gezet: HTMLElement[] = [];
    const zet = (el: HTMLElement, hoogte: number) => {
      if (hoogte >= el.offsetHeight) return;
      el.style.maxHeight = `${hoogte}px`;
      gezet.push(el);
    };
    // Een vraag die beantwoord is: de terugkoppeling en de uitleg schuiven
    // in hun eigen vak (Voorspel zet `data-voorspel-na`). Bij twintig van de
    // dertig vragen in fullstack paste het scherm tot je antwoordde. Daarna
    // opnieuw meten: naast code wordt het paneel er niet altijd korter van.
    const na = Array.from(paneel.querySelectorAll<HTMLElement>('[data-voorspel-na]')).filter(
      (el) => zichtbaar(el) && el.offsetHeight > KLEINSTE_NA,
    );
    for (const el of na) {
      if (tekort <= 0) break;
      zet(el, Math.max(KLEINSTE_NA, el.offsetHeight - tekort));
      tekort = Math.ceil(
        paneel.getBoundingClientRect().bottom + window.scrollY + MARGE - window.innerHeight,
      );
    }
    // Code met de uitleg ernaast (CodeUitleg) is één rij: zo hoog als het
    // hoogste van de twee. De rij krimpt, maar niet tot onder code die nu
    // helemaal te zien is.
    const rijen = Array.from(paneel.querySelectorAll<HTMLElement>('[data-code-uitleg]')).filter(
      zichtbaar,
    );
    for (const rij of rijen) {
      if (tekort <= 0) break;
      const code = rij.querySelector<HTMLElement>('pre');
      const delen = [code, rij.querySelector<HTMLElement>(':scope > ol')].filter(
        (el): el is HTMLElement => el !== null,
      );
      if (!delen.some(schuift)) continue;
      // Wat er in de kolom onder het vak staat (de link Open in de editor),
      // telt mee voor de hoogte van de rij: met de code en de uitleg op
      // dezelfde hoogte bleef de rij precies zo veel te lang (fullstack,
      // Veiligheid: 21 pixels).
      const onder = (el: HTMLElement) =>
        Math.max(0, kolomVan(rij, el).offsetHeight - el.offsetHeight);
      const nu = Math.max(...delen.map((el) => el.offsetHeight + onder(el)));
      // Code die helemaal te zien is, blijft heel; de uitleg ernaast mag
      // schuiven (dat doet hij al boven 45vh).
      const vast = code && !schuift(code) ? code.offsetHeight + onder(code) : 0;
      const doel = Math.max(vast, vakHoogte(nu, tekort));
      if (doel >= nu) continue;
      for (const el of delen) zet(el, doel - onder(el));
      tekort -= nu - doel;
    }
    const vakken = Array.from(paneel.querySelectorAll<HTMLElement>('pre'))
      .filter((pre) => zichtbaar(pre) && schuift(pre) && !pre.closest('[data-code-uitleg]'))
      .sort((a, b) => b.offsetHeight - a.offsetHeight);
    for (const pre of vakken) {
      if (tekort <= 0) break;
      const hoogte = vakHoogte(pre.offsetHeight, tekort);
      if (hoogte >= pre.offsetHeight) continue;
      tekort -= pre.offsetHeight - hoogte;
      zet(pre, hoogte);
    }
    // Past het dan nog net niet, dan levert het hoogste codeblok dat nu heel
    // te zien is een paar regels in: het schuift in zijn eigen vak, zodat de
    // pagina het niet hoeft. Een foutmelding met elf regels code eronder was
    // in fullstack veertig pixels te lang voor het scherm.
    if (tekort > 0 && tekort <= NOODGREEP) {
      const heel = Array.from(paneel.querySelectorAll<HTMLElement>('pre'))
        .filter(
          (pre) =>
            zichtbaar(pre) &&
            !gezet.includes(pre) &&
            !pre.closest('details') &&
            pre.offsetHeight - tekort >= KLEINSTE_VAK,
        )
        .sort((a, b) => b.offsetHeight - a.offsetHeight)[0];
      if (heel) {
        const hoogte = heel.offsetHeight - tekort;
        zet(heel, hoogte);
        const uitleg = heel
          .closest('[data-code-uitleg]')
          ?.querySelector<HTMLElement>(':scope > ol');
        if (uitleg) zet(uitleg, hoogte);
      }
    }
    if (gezet.length) aangepast.set(wortel, gezet);
    return;
  }

  // Eerst een codevak dat schuift: daar is nu iets niet te zien.
  const vak = Array.from(paneel.querySelectorAll<HTMLElement>('pre')).find(
    (pre) => zichtbaar(pre) && pre.scrollHeight > pre.clientHeight + 4,
  );
  if (vak) {
    const erbij = Math.min(vrij, vak.scrollHeight - vak.clientHeight);
    // De rand telt mee in max-height (box-sizing: border-box bij Infima).
    vak.style.maxHeight = `${vak.offsetHeight + erbij}px`;
    aangepast.set(wortel, [vak]);
    return;
  }
  // Anders het plaatje naast zijn tekst.
  const beeld = Array.from(
    paneel.querySelectorAll<HTMLElement>('[data-les-beeld] > p:first-child'),
  ).find(zichtbaar);
  const img = beeld?.querySelector('img');
  if (!beeld || !img) return;
  // Staat er naast het plaatje meer tekst dan het plaatje hoog is, dan is de
  // rij al hoger dan het vak: tot die hoogte groeit het plaatje zonder dat
  // het paneel langer wordt. Zonder dit bleef bij de joystick 140 pixels
  // ongebruikt: het vak werd 368 hoog, naast 370 pixels tekst.
  const rij = beeld.parentElement?.clientHeight ?? beeld.clientHeight;
  const naastTekst = Math.max(0, rij - beeld.clientHeight);
  const hoogte = plaatjeHoogte(
    { breedte: beeld.clientWidth, hoogte: beeld.clientHeight },
    { breedte: img.naturalWidth, hoogte: img.naturalHeight },
    vrij + naastTekst,
  );
  if (hoogte <= beeld.clientHeight) return;
  beeld.style.minHeight = `${hoogte}px`;
  aangepast.set(wortel, [beeld]);
}

/**
 * De hoogte van de inhoud van een open tip of antwoord als het paneel
 * `tekort` pixels te lang is: wat past, maar nooit lager dan `kleinst`.
 */
export function blokHoogte(hoogte: number, tekort: number, kleinst = KLEINSTE_OPEN): number {
  if (tekort <= 0) return hoogte;
  return Math.max(kleinst, hoogte - tekort);
}

/** De open blokken die de vorige keer een vak kregen, per wortel. */
const blokken = new WeakMap<HTMLElement, HTMLElement[]>();

/** De inhoud van een uitklapblok: wat er naast de summary staat. */
function inhoudVan(blok: HTMLDetailsElement): HTMLElement | null {
  const rest = Array.from(blok.children).filter((k) => k.tagName !== 'SUMMARY');
  if (rest.length !== 1) return null;
  // Docusaurus zet de inhoud in een element dat open- en dichtklapt, met de
  // inhoud zelf erin: het vak komt op de inhoud, niet op wat animeert.
  const klapper = rest[0] as HTMLElement;
  return (klapper.children.length === 1 ? klapper.firstElementChild : klapper) as HTMLElement;
}

/**
 * Een tip of antwoord dat de leerling openklapt, schuift in zijn eigen vak
 * als het paneel anders onder de rand van het scherm komt. In de route
 * machine learning viel een open tip op elk scherm met een veld 85 tot 128
 * pixels buiten beeld, en bij binair zoeken een antwoord tot 667 pixels; de
 * leerling las de eerste regel en moest dan de pagina laten schuiven. Het
 * onderste blok geeft eerst toe. Roep dit aan na elke klik en elke `toggle`.
 *
 * Het vak wordt niet lager dan acht regels (KLEINSTE_OPEN): daaronder is een
 * oplossing niet te lezen, en schuift liever de pagina. Alleen naast een
 * oefenveld voor de hele les (de oefenterminal van Linux) mag het tot een
 * paar regels krimpen: daar moet de tekst naast het veld blijven staan.
 */
export function openBlokInVak(wortel: HTMLElement): void {
  for (const el of blokken.get(wortel) ?? []) {
    el.style.removeProperty('max-height');
    el.style.removeProperty('overflow-y');
  }
  blokken.delete(wortel);
  const paneel = wortel.querySelector<HTMLElement>(':scope > [data-les-tab]:not([hidden])');
  if (!paneel || window.innerWidth < BREED) return;
  const open = Array.from(paneel.querySelectorAll<HTMLDetailsElement>('details[open]')).filter(
    (blok) => zichtbaar(blok) && !blok.parentElement?.closest('details'),
  );
  const naastVeld = wortel.querySelector(':scope > [data-les-naast] > :not([hidden])');
  const kleinst = naastVeld ? KLEINSTE_NA : KLEINSTE_OPEN;
  const gezet: HTMLElement[] = [];
  for (const blok of open.reverse()) {
    const tekort = Math.ceil(
      paneel.getBoundingClientRect().bottom + window.scrollY + MARGE - window.innerHeight,
    );
    if (tekort <= 0) break;
    const inhoud = inhoudVan(blok);
    if (!inhoud) continue;
    const hoogte = blokHoogte(inhoud.offsetHeight, tekort, kleinst);
    if (hoogte >= inhoud.offsetHeight) continue;
    inhoud.style.maxHeight = `${hoogte}px`;
    inhoud.style.overflowY = 'auto';
    gezet.push(inhoud);
  }
  if (gezet.length) blokken.set(wortel, gezet);
}
