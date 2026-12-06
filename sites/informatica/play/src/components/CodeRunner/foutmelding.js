/**
 * Een foutmelding in de console van de speeltuin, ingekort tot wat van de
 * leerling is. Pure functies, zonder DOM: `foutmelding.test.ts` legt ze naast
 * de meldingen zoals ze in de browser binnenkomen.
 *
 * Wat er binnenkomt, is veel langer dan wat een leerling nodig heeft:
 *
 * - Een fout op het hoofdniveau begint met de binnenkant van Pyodide
 *   (`_pyodide/_base.py`): tien regels voor een NameError, eenentwintig voor
 *   een vergeten haakje.
 * - Een fout in een functie die play aanroept (`@play.repeat_forever`,
 *   `@play.when_program_starts`) komt van de logger van play: een regel met
 *   datum en `play - CRITICAL - Error in game_loop:`, negen stappen door de
 *   bestanden van play, ` (game_loop_wrapper.py:31)` erachter, en de
 *   kleurcodes van een terminal eromheen. Drieëntwintig regels, waarvan de
 *   twee die ertoe doen onderaan staan.
 *
 * Over blijft de melding zoals Python hem zelf geeft voor een programma van
 * één bestand: `Traceback`, de regels in de code van de leerling (met de
 * regel code erbij, die Python hier weglaat omdat het bestand niet op schijf
 * staat) en de fout zelf.
 */

/** De naam waaronder de code van de leerling draait (engine.js). */
export const EIGEN_BESTAND = '<jouw_code>';

/** Een kleurcode van een terminal; in een browser staat hij er als `[0m`. */
// biome-ignore lint/suspicious/noControlCharactersInRegex: de logger van play schrijft het teken ESC, en precies dat moet weg
const KLEURCODE = /\u001b\[[0-9;]*m/g;
/** De kop van een regel uit de logger van play (play/io/logging.py). */
const LOGKOP = /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d,\d+ - play - ([A-Z]+) - (.*)$/;
/** Waar in play de logger werd aangeroepen: het eind van elk logbericht. */
const LOGSTAART = / \([\w.]+\.py:\d+\)$/;
/** Een logbericht dat een traceback aankondigt, en waarna het spel stopt. */
const STOPT = /^(Error in .+|Unhandled exception in task .+):$/;
const STAP = /^ {2}File "([^"]*)", line (\d+)/;
const TRACEBACK = 'Traceback (most recent call last):';

/** Wat de console onder een fout zet waarna het spel niet meer loopt. */
export const GESTOPT = 'Het spel is gestopt door deze fout.';

/**
 * @param {string} tekst De melding zoals hij binnenkomt (stderr, of de fout
 *   van een run).
 * @param {string} [code] De code die draaide, zoals hij in de editor staat:
 *   daaruit komt de regel code onder een stap.
 * @returns {{ tekst: string, heel: string, ingekort: boolean, gestopt: boolean }}
 *   `heel` is de melding zonder kleurcodes, voor wie alles wil zien.
 */
export function kortMelding(tekst, code = '') {
  const heel = String(tekst).replace(KLEURCODE, '');
  const bron = String(code).split('\n');
  const uit = [];
  let gestopt = false;
  // In een logbericht: tot de regel die op ` (bestand.py:12)` eindigt.
  let inLog = false;
  // In een traceback: de stap waar we in zitten is van de leerling, of niet.
  let inTraceback = false;
  let stapEigen = false;
  // De regel code die nog onder een stap van de leerling hoort, als Python
  // hem niet zelf geeft.
  let codeBij = null;

  const sluitStap = () => {
    if (codeBij !== null) uit.push(`    ${codeBij}`);
    codeBij = null;
  };

  for (const ruw of heel.split('\n')) {
    let regel = ruw;
    const kop = LOGKOP.exec(regel);
    if (kop) {
      inLog = true;
      regel = kop[2];
      if (STOPT.test(regel)) {
        gestopt = true;
        continue;
      }
    }
    if (inLog && LOGSTAART.test(regel)) {
      inLog = false;
      regel = regel.replace(LOGSTAART, '');
      // Na een traceback staat de plek in play op een eigen regel.
      if (regel === '') continue;
    }

    if (regel === TRACEBACK) {
      sluitStap();
      inTraceback = true;
      stapEigen = false;
      uit.push(regel);
      continue;
    }
    if (inTraceback) {
      const stap = STAP.exec(regel);
      if (stap) {
        sluitStap();
        stapEigen = stap[1] === EIGEN_BESTAND;
        if (stapEigen) {
          uit.push(regel);
          const regelCode = bron[Number(stap[2]) - 1]?.trim();
          codeBij = regelCode || null;
        }
        continue;
      }
      if (/^ {4}/.test(regel)) {
        // De regel code van een stap, en de streepjes eronder. Geeft Python
        // hem zelf (een syntaxfout), dan hoeft de onze er niet bij.
        if (stapEigen) {
          codeBij = null;
          uit.push(regel);
        }
        continue;
      }
      // De fout zelf (of een lege regel): de traceback is voorbij.
      sluitStap();
      inTraceback = false;
    }
    uit.push(regel);
  }
  sluitStap();

  let kort = uit.join('\n');
  if (gestopt) kort = `${kort.replace(/\n+$/, '')}\n${GESTOPT}\n`;
  return { tekst: kort, heel, ingekort: kort !== heel, gestopt };
}

/**
 * De regels van de console, met elke foutmelding ingekort. Een melding komt
 * regel voor regel binnen: opeenvolgende foutregels zijn samen één melding.
 *
 * @param {{ text: string, isError: boolean }[]} regels
 * @param {string} [code]
 * @returns {{ regels: { text: string, isError: boolean }[], heel: { text: string, isError: boolean }[], ingekort: boolean, fout: boolean }}
 *   `fout`: er staat een melding met een traceback, of een fout waarna het
 *   spel stopte; dan krijgt de console meer ruimte.
 */
export function kortConsole(regels, code = '') {
  const kort = [];
  const heel = [];
  let ingekort = false;
  let fout = false;
  let blok = null;
  const sluit = () => {
    if (blok === null) return;
    const m = kortMelding(blok, code);
    kort.push({ text: m.tekst, isError: true });
    heel.push({ text: m.heel, isError: true });
    ingekort = ingekort || m.tekst !== m.heel;
    fout = fout || m.gestopt || m.heel.includes(TRACEBACK);
    blok = null;
  };
  for (const regel of regels) {
    if (regel.isError) {
      blok = (blok ?? '') + regel.text;
      continue;
    }
    sluit();
    kort.push(regel);
    heel.push(regel);
  }
  sluit();
  return { regels: kort, heel, ingekort, fout };
}
