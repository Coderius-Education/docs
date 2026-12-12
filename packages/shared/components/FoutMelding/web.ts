import type { Fout } from './index';

// Van een fout in het voorbeeld van een website naar de melding boven de
// code. Het oefenveld van web en een website-project in de Online Editor
// bouwen allebei één document uit de bestanden van de leerling, en zetten bij
// een fout de regel van dat document terug naar de regel in zijn bestand
// (`plek`). Daarom staat dit hier, en niet in een van beide.

/**
 * Een plek in een bestand van de leerling. Zonder regel: de fout hoort bij
 * dat bestand, maar de browser wijst naar iets dat het veld erbij zette.
 */
export interface Plek {
  bestand: string;
  regel: number | null;
}

/**
 * Wat het voorbeeld bij een fout stuurt (buildDoc.ts): de soort en de tekst
 * van de fout, de stapel, en de regel en het bestand uit het event voor als
 * de stapel de regel niet heeft.
 */
export interface FoutBericht {
  naam?: unknown;
  tekst?: unknown;
  regel?: unknown;
  /** Het bestand waar `regel` over gaat (`e.filename`). */
  bron?: unknown;
  stapel?: unknown;
}

/** Zo heet het document van het voorbeeld, een srcdoc-iframe. */
const DOCUMENT = 'about:srcdoc';

// Een regel van de stapel die naar het document wijst: in Chromium
// "at klik (about:srcdoc:16:5)", in Firefox en Safari "klik@about:srcdoc:16:5".
// Aan het eind van de regel: een regel over eval noemt het document ook
// ("at eval (eval at klik (about:srcdoc:3:3), <anonymous>:2:1)"), maar eindigt
// op de plek binnen die eval.
const IN_DOCUMENT = /about:srcdoc:(\d+):\d+\)?\s*$/;

/** De regel in het document van de bovenste regel van de stapel die erin staat. */
function regelUitStapel(stapel: string): number | null {
  for (const regel of stapel.split('\n')) {
    const gevonden = IN_DOCUMENT.exec(regel);
    if (gevonden) return Number(gevonden[1]);
  }
  return null;
}

// Een fout zonder object erbij (een script van een andere site) komt als
// tekst: "Uncaught TypeError: …" in Chromium, zonder "Uncaught" in Firefox.
const MET_SOORT = /^(?:Uncaught )?([A-Z][A-Za-z]*(?:Error|Exception)): ([\s\S]*)$/;

/**
 * De fout voor de melding boven het veld: de soort, de tekst zoals de
 * console hem geeft, en de regel in het bestand van de leerling.
 *
 * @param plek bij een regel van het document de regel in een bestand van de
 *   leerling (`bouwDoc`). Een regel die het veld zelf schreef, of een regel
 *   in de CSS, is geen plek waar een leerling kan zoeken: dan geen regel.
 */
export function foutVan(bericht: FoutBericht, plek: (docRegel: number) => Plek | null): Fout {
  let soort = typeof bericht.naam === 'string' && bericht.naam ? bericht.naam : null;
  let tekst = typeof bericht.tekst === 'string' ? bericht.tekst : String(bericht.tekst ?? '');
  if (!soort) {
    const gevonden = MET_SOORT.exec(tekst);
    if (gevonden) {
      soort = gevonden[1];
      tekst = gevonden[2];
    } else {
      tekst = tekst.replace(/^Uncaught /, '');
    }
  }

  // Eerst de stapel: de bovenste regel die naar het document wijst, is de
  // regel van de leerling. Het event gaat niet altijd over het document. Bij
  // een fout in eval, in een setTimeout met tekst of in een script van een
  // andere site noemt het een regel van díé code, en bij JSON.parse en bij
  // een schrijffout in eval of new Function een regel in de tekst die daar
  // gelezen werd, met de naam van het document erbij: dan stond er "regel 1
  // van index.html" bij een fout op regel 2 van script.js.
  // Zonder stapel (een haakje vergeten: de browser kon het script niet lezen;
  // `throw 'kapot'`) is er alleen het event, en dat telt als het over het
  // document gaat.
  let docRegel: number | null = null;
  if (typeof bericht.stapel === 'string') docRegel = regelUitStapel(bericht.stapel);
  if (
    docRegel === null &&
    typeof bericht.regel === 'number' &&
    bericht.regel > 0 &&
    bericht.bron === DOCUMENT
  ) {
    docRegel = bericht.regel;
  }
  const waar = docRegel === null ? null : plek(docRegel);
  // CSS loopt niet vast: een regel daar is geen plek om te zoeken.
  const vanLeerling = waar && !/\.css$/i.test(waar.bestand) ? waar : null;

  return {
    tekst: soort ? (tekst ? `${soort}: ${tekst}` : soort) : tekst,
    soort,
    regel: vanLeerling ? vanLeerling.regel : null,
    bestand: vanLeerling ? vanLeerling.bestand : null,
  };
}
