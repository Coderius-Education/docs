// Bewerkingen in de textarea-editors (python-cursus, algoritmes) die een
// editor als VS Code ook heeft: haakjes en aanhalingstekens sluiten vanzelf,
// Ctrl+/ zet commentaar aan en uit, Alt+pijl verplaatst een regel, Shift+Alt+
// pijl verdubbelt hem, en het bijpassende haakje licht op. De editors van web,
// play, robotica en de IDE (CodeMirror en Monaco) hadden dat al; deze niet.
// Puur, zoals inspringen.ts: elke bewerking zegt welk bereik verandert, en
// voerUit zet hem in de undo-stack van de browser.

import type { Bewerking } from './inspringen';

/** Een openend teken en het teken dat hem sluit. */
export const PAREN: Readonly<Record<string, string>> = {
  '(': ')',
  '[': ']',
  '{': '}',
  '"': '"',
  "'": "'",
};

const SLUITEND = new Set([')', ']', '}']);
const QUOTES = new Set(['"', "'"]);
const WOORD = /[\p{L}\p{N}_]/u;

function bewerking(
  code: string,
  van: number,
  tot: number,
  tekst: string,
  start: number,
  end = start,
): Bewerking {
  return { code: `${code.slice(0, van)}${tekst}${code.slice(tot)}`, start, end, van, tot, tekst };
}

/** Alleen de cursor verplaatsen. */
const verplaats = (code: string, positie: number): Bewerking =>
  bewerking(code, positie, positie, '', positie);

/**
 * Een getypt teken. Een openend haakje of aanhalingsteken krijgt zijn
 * sluitende erbij, of zet een selectie ertussen; een sluitend teken dat er
 * al staat, typt de leerling eroverheen. Null: gewoon typen.
 *
 * Een haakje sluit alleen vanzelf als er na de cursor niets staat dat erbij
 * hoort (een spatie, het eind van de regel, een sluitend haakje): vóór een
 * woord wil wie typt meestal dat woord tussen de haakjes. Een aanhalingsteken
 * sluit niet na een letter of cijfer (`it's`), en niet voor een woord.
 */
export function typTeken(
  code: string,
  start: number,
  end: number,
  teken: string,
): Bewerking | null {
  const sluit = PAREN[teken];
  const na = code.charAt(end);
  const voor = code.charAt(start - 1);
  if (sluit && start !== end) {
    const midden = code.slice(start, end);
    return bewerking(code, start, end, `${teken}${midden}${sluit}`, start + 1, end + 1);
  }
  // Wat erna mag staan om iets vanzelf te sluiten: niets dat erbij hoort.
  const vrij = na === '' || /[\s)\]}:,]/.test(na);
  if (QUOTES.has(teken)) {
    // Over het aanhalingsteken dat de string sluit waar de cursor in staat;
    // vóór een string staat zijn openende, en daar komt er gewoon een bij.
    if (na === teken && start > 0) {
      const isCode = codeTekens(code);
      if (!isCode[start - 1] && !isCode[end]) return verplaats(code, start + 1);
    }
    // Na een letter niet (`it's`), behalve na een voorvoegsel van een string:
    // `f"`, `r"`, `b"`, `rb"`, `fr"` (de f-strings van de python-cursus).
    const voorvoegsel = /(?:^|[^\p{L}\p{N}_])(?:[rbuf]|rb|br|fr|rf)$/iu.test(
      code.slice(Math.max(0, start - 3), start),
    );
    if (!vrij || (WOORD.test(voor) && !voorvoegsel) || voor === teken) return null;
    return bewerking(code, start, end, `${teken}${teken}`, start + 1);
  }
  if (sluit) {
    if (!vrij) return null;
    return bewerking(code, start, end, `${teken}${sluit}`, start + 1);
  }
  // Over een sluithaakje dat er al staat, alleen als er van dat soort niet al
  // te weinig zijn: in `print(len(x|)` is het haakje van de leerling nodig.
  if (SLUITEND.has(teken) && start === end && na === teken && !teWeinig(code, teken)) {
    return verplaats(code, start + 1);
  }
  return null;
}

/** Staan er meer openende dan sluitende haakjes van deze soort, buiten strings en commentaar? */
function teWeinig(code: string, sluitend: string): boolean {
  const open = SLUIT_HAAKJE[sluitend];
  const isCode = codeTekens(code);
  let saldo = 0;
  for (let i = 0; i < code.length; i++) {
    if (!isCode[i]) continue;
    if (code[i] === open) saldo++;
    else if (code[i] === sluitend) saldo--;
  }
  return saldo > 0;
}

/** Backspace tussen een leeg paar (`(|)`, `"|"`) haalt beide weg. Null: gewoon. */
export function backspace(code: string, start: number, end: number): Bewerking | null {
  if (start !== end || start === 0) return null;
  const voor = code.charAt(start - 1);
  if (!PAREN[voor] || code.charAt(start) !== PAREN[voor]) return null;
  return bewerking(code, start - 1, start + 1, '', start - 1);
}

function regelBeginVan(code: string, positie: number): number {
  return code.lastIndexOf('\n', positie - 1) + 1;
}

function regelEindVan(code: string, positie: number): number {
  const i = code.indexOf('\n', positie);
  return i === -1 ? code.length : i;
}

/**
 * De hele regels die de selectie raakt. Eindigt een selectie over meer regels
 * precies aan het begin van een regel, dan telt die regel niet mee, zoals bij
 * Tab (inspringen.ts).
 */
function blok(code: string, start: number, end: number): { begin: number; eind: number } {
  const laatste = end > start && code.charAt(end - 1) === '\n' ? end - 1 : end;
  return { begin: regelBeginVan(code, start), eind: regelEindVan(code, laatste) };
}

/**
 * Ctrl+/: commentaar aan of uit voor de regels van de selectie. Begint elke
 * regel met tekst al met `#`, dan gaat dat (en een spatie erna) eraf; anders
 * komt er `# ` voor, op de inspringing van de minst ingesprongen regel, zodat
 * het blok netjes onder elkaar blijft. Lege regels blijven leeg.
 */
export function wisselCommentaar(code: string, start: number, end: number): Bewerking {
  const { begin, eind } = blok(code, start, end);
  const regels = code.slice(begin, eind).split('\n');
  const metTekst = regels.filter((r) => r.trim() !== '');
  if (metTekst.length === 0) return verplaats(code, start);
  const uit = metTekst.every((r) => r.trimStart().startsWith('#'));
  const inspring = Math.min(...metTekst.map((r) => r.length - r.trimStart().length));
  let verschilStart = 0;
  let verschil = 0;
  let positie = begin;
  const nieuw = regels.map((r) => {
    let uitkomst = r;
    let delta = 0;
    let op = 0;
    if (r.trim() !== '') {
      if (uit) {
        op = r.length - r.trimStart().length;
        const weg = r.slice(op).startsWith('# ') ? 2 : 1;
        uitkomst = r.slice(0, op) + r.slice(op + weg);
        delta = -weg;
      } else {
        op = inspring;
        uitkomst = `${r.slice(0, op)}# ${r.slice(op)}`;
        delta = 2;
      }
    }
    // Hoe de cursor schuift: alleen wat vóór hem veranderde.
    // Begint een selectie precies waar `# ` komt, dan valt het erbinnen; een
    // losse cursor daar schuift mee, achter het commentaarteken.
    const losseCursor = start === end;
    if (positie + op < start || (positie + op === start && delta > 0 && losseCursor))
      verschilStart += delta;
    if (positie + op < end || (positie + op === end && delta > 0)) verschil += delta;
    positie += r.length + 1;
    return uitkomst;
  });
  const tekst = nieuw.join('\n');
  const zet = (p: number, d: number) => Math.max(begin, p + d);
  return bewerking(code, begin, eind, tekst, zet(start, verschilStart), zet(end, verschil));
}

/**
 * Alt+pijl: de regels van de selectie een regel omhoog of omlaag, met de
 * cursor mee. Null bovenaan of onderaan.
 */
export function verplaatsRegels(
  code: string,
  start: number,
  end: number,
  richting: -1 | 1,
): Bewerking | null {
  const { begin, eind } = blok(code, start, end);
  const regels = code.slice(begin, eind);
  if (richting < 0) {
    if (begin === 0) return null;
    const vorigeBegin = regelBeginVan(code, begin - 1);
    const vorige = code.slice(vorigeBegin, begin - 1);
    const schuif = vorige.length + 1;
    return bewerking(code, vorigeBegin, eind, `${regels}\n${vorige}`, start - schuif, end - schuif);
  }
  if (eind === code.length) return null;
  const volgendeEind = regelEindVan(code, eind + 1);
  const volgende = code.slice(eind + 1, volgendeEind);
  const schuif = volgende.length + 1;
  return bewerking(
    code,
    begin,
    volgendeEind,
    `${volgende}\n${regels}`,
    start + schuif,
    end + schuif,
  );
}

/**
 * Shift+Alt+pijl: de regels van de selectie nog eens, eronder (omlaag, de
 * cursor gaat mee naar de kopie) of erboven (omhoog, de cursor blijft op de
 * bovenste).
 */
export function dupliceerRegels(
  code: string,
  start: number,
  end: number,
  richting: -1 | 1,
): Bewerking {
  const { begin, eind } = blok(code, start, end);
  const regels = code.slice(begin, eind);
  if (richting < 0) return bewerking(code, begin, begin, `${regels}\n`, start, end);
  const schuif = regels.length + 1;
  return bewerking(code, eind, eind, `\n${regels}`, start + schuif, end + schuif);
}

/**
 * Welke tekens code zijn: niet in een string en niet in commentaar. Een
 * haakje in `print("(")` hoort bij niets.
 */
function codeTekens(code: string): boolean[] {
  const uit = new Array<boolean>(code.length).fill(true);
  let i = 0;
  while (i < code.length) {
    const c = code[i];
    if (c === '#') {
      while (i < code.length && code[i] !== '\n') uit[i++] = false;
      continue;
    }
    if (c === '"' || c === "'") {
      const drie = code.startsWith(c.repeat(3), i);
      const sluit = drie ? c.repeat(3) : c;
      let j = i + sluit.length;
      while (j < code.length) {
        if (code[j] === '\\') {
          j += 2;
          continue;
        }
        if (!drie && code[j] === '\n') break;
        if (code.startsWith(sluit, j)) {
          j += sluit.length;
          break;
        }
        j++;
      }
      for (let k = i; k < Math.min(j, code.length); k++) uit[k] = false;
      i = j;
      continue;
    }
    i++;
  }
  return uit;
}

const OPEN_HAAKJE: Readonly<Record<string, string>> = { '(': ')', '[': ']', '{': '}' };
const SLUIT_HAAKJE: Readonly<Record<string, string>> = { ')': '(', ']': '[', '}': '{' };

/**
 * Het haakje naast de cursor en het haakje dat erbij hoort, als posities in
 * de code. Eerst het teken vóór de cursor, dan dat erna, zoals VS Code. Null
 * als er geen haakje naast de cursor staat, of geen bijpassend.
 */
export function paarBij(code: string, cursor: number): [number, number] | null {
  const isCode = codeTekens(code);
  for (const p of [cursor - 1, cursor]) {
    if (p < 0 || p >= code.length || !isCode[p]) continue;
    const c = code[p];
    if (OPEN_HAAKJE[c]) {
      let diepte = 0;
      for (let i = p; i < code.length; i++) {
        if (!isCode[i]) continue;
        if (code[i] === c) diepte++;
        else if (code[i] === OPEN_HAAKJE[c] && --diepte === 0) return [p, i];
      }
      return null;
    }
    if (SLUIT_HAAKJE[c]) {
      let diepte = 0;
      for (let i = p; i >= 0; i--) {
        if (!isCode[i]) continue;
        if (code[i] === c) diepte++;
        else if (code[i] === SLUIT_HAAKJE[c] && --diepte === 0) return [i, p];
      }
      return null;
    }
  }
  return null;
}

/** Regel (vanaf 0) en kolom van een positie in de code. */
export function regelEnKolom(code: string, positie: number): { regel: number; kolom: number } {
  let regel = 0;
  let begin = 0;
  for (let i = code.indexOf('\n'); i !== -1 && i < positie; i = code.indexOf('\n', i + 1)) {
    regel++;
    begin = i + 1;
  }
  return { regel, kolom: positie - begin };
}
