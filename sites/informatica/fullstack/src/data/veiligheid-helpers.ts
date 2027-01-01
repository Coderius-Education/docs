import { createRequire } from 'node:module';

// Wat de tests van de reeksen in Veiligheid allemaal over een les vragen.
// scriptsZonderDraai stond eerst in veiligheid-invoer en veiligheid-zichtbaar,
// twee keer dezelfde code, en liet een script zonder einde of met een streepje
// in zijn naam stil door.

const require = createRequire(import.meta.url);
const GEDEELD = '../../../../../packages/shared/plugins';
const { schermenVan } = require(`${GEDEELD}/les-schermen.js`);

type Scherm = { naam: string; blokken: { soort: string; tekst: string }[] };

/**
 * Een script dat de les neerzet ({/* bestand: x.py *\/}), krijgt een zin met
 * `python x.py` voordat de uitvoer of het Gelukt-blok komt. In zeven scripts
 * van vier lessen stond na de code direct "Uitvoer:", en begon het volgende
 * scherm daarmee, terwijl het script op het scherm ervoor stond.
 *
 * Het stuk na het script loopt tot de draai-marker, "Uitvoer", het
 * Gelukt-blok of de volgende `##`, wat het eerst komt: zonder einde telde
 * eerst de hele rest van de les mee, ook een `python x.py` onder Er gaat iets
 * mis. De zin mag ook in de alinea vlak voor het script staan ("Maak … en
 * draai het met `python x.py`:"). Dan blijft "Uitvoer:" direct onder de code,
 * en zet de les code en uitvoer naast elkaar (LesVoorbeeld).
 */
export function scriptsZonderDraai(tekst: string): string[] {
  const fout: string[] = [];
  for (const m of tekst.matchAll(/\{\/\* bestand: ([\w/.-]+\.py) \*\/\}/g)) {
    const naam = m[1];
    const rest = tekst.slice((m.index ?? 0) + m[0].length);
    const einden = [
      rest.search(new RegExp(`\\{/\\* draai: ${naam.replace(/[.-]/g, '\\$&')}`)),
      rest.search(/^Uitvoer/m),
      rest.indexOf('<Gelukt>'),
      rest.search(/^## /m),
    ].filter((i) => i >= 0);
    const stuk = rest.slice(0, einden.length ? Math.min(...einden) : rest.length);
    const voor = tekst.slice(0, m.index).trimEnd();
    const alinea = voor.slice(voor.lastIndexOf('\n\n') + 2);
    if (!new RegExp(`python3? ${naam.replace(/[.-]/g, '\\$&')}\\b`).test(`${alinea}\n${stuk}`))
      fout.push(naam);
  }
  return fout;
}

/**
 * De schermen die beginnen met "Uitvoer:" of met het Gelukt-blok: dan staat
 * wat de leerling moet doen op het scherm ervoor. Alleen `Gelukt` telt als
 * veld; een scherm dat met het diagram of een nagebouwd paneel opent, is goed.
 * Het tabblad `main.py` begint met het bestand en telt niet.
 */
export function schermenZonderBegin(
  bron: string,
  parse: (bron: string) => { children: object[] },
): string[] {
  const schermen = schermenVan(bron, parse, {
    velden: ['Gelukt'],
    volScherm: true,
    stapNaam: true,
  }) as Scherm[];
  return schermen
    .filter((s) => {
      const eerste = s.blokken[0];
      if (!eerste || s.naam === 'main.py') return false;
      if (eerste.soort === 'tekst' && /^\s*Uitvoer\b/.test(eerste.tekst)) return true;
      return eerste.soort === 'veld';
    })
    .map((s) => s.naam);
}
