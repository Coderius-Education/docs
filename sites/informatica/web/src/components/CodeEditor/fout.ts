import type { Fout } from '@coderius/shared/components/FoutMelding';
import type { Plek } from './buildDoc';

/**
 * Wat het voorbeeld bij een fout stuurt (buildDoc.ts): de soort en de tekst
 * van de fout, de regel in het document als de browser die gaf, en anders de
 * stapel, waar hij in staat.
 */
export interface FoutBericht {
  naam?: unknown;
  tekst?: unknown;
  regel?: unknown;
  stapel?: unknown;
}

// Het voorbeeld is een srcdoc-iframe: zo heet zijn document in een stapel,
// in Chromium ("at klik (about:srcdoc:16:5)") en in Firefox en Safari
// ("klik@about:srcdoc:16:5"). De eerste is de plek waar het misging.
const IN_STAPEL = /about:srcdoc:(\d+):\d+/;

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

  let docRegel: number | null = null;
  if (typeof bericht.regel === 'number' && bericht.regel > 0) {
    docRegel = bericht.regel;
  } else if (typeof bericht.stapel === 'string') {
    const inStapel = IN_STAPEL.exec(bericht.stapel);
    if (inStapel) docRegel = Number(inStapel[1]);
  }
  const waar = docRegel === null ? null : plek(docRegel);
  // CSS loopt niet vast: een regel daar is geen plek om te zoeken.
  const vanLeerling = waar && waar.bestand !== 'style.css' ? waar : null;

  return {
    tekst: soort ? (tekst ? `${soort}: ${tekst}` : soort) : tekst,
    soort,
    regel: vanLeerling ? vanLeerling.regel : null,
    bestand: vanLeerling ? vanLeerling.bestand : null,
  };
}
