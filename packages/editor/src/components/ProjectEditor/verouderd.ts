/**
 * Of het project anders is dan bij de laatste run: een paneel zonder live
 * voorbeeld (de API van FastAPI) zegt dan dat de wijziging nog niet draait.
 * De inhoud telt, niet het object: elke toets maakt een nieuw `files`, en wie
 * een letter typte en hem weer weghaalde, heeft niets veranderd.
 */
export function isVerouderd(
  gedraaid: Readonly<Record<string, string>> | null,
  nu: Readonly<Record<string, string>> | null | undefined,
  entry?: string,
): boolean {
  if (!gedraaid || !nu) return false;
  if (gedraaid === nu) return false;
  // Een los script (bezoeker.py) hoort niet bij de app: wie het aanpast,
  // hoeft de server niet opnieuw te starten. Een bestand dat de app
  // importeert, telt wel.
  const los = entry ? losseScripts(nu, entry) : new Set<string>();
  const telt = (naam: string) => !los.has(naam);
  const namen = Object.keys(nu).filter(telt);
  const oud = Object.keys(gedraaid).filter(telt);
  if (namen.length !== oud.length) return true;
  return namen.some((naam) => gedraaid[naam] !== nu[naam]);
}

const IMPORT = /^[ \t]*(?:from[ \t]+([\w.]+)[ \t]+import|import[ \t]+([\w., \t]+))/gm;

/**
 * De .py-bestanden die geen ander .py-bestand importeert, behalve het
 * startbestand: scripts die je los draait. Twijfel telt als import (een naam
 * die ergens in een import staat), zodat de melding liever één keer te vaak
 * komt dan dat een wijziging aan de app stil blijft.
 */
export function losseScripts(files: Readonly<Record<string, string>>, entry: string): Set<string> {
  const geimporteerd = new Set<string>();
  for (const [pad, code] of Object.entries(files)) {
    if (!pad.endsWith('.py')) continue;
    for (const m of code.matchAll(IMPORT)) {
      const delen = (m[1] ?? m[2] ?? '').split(/[,\s]+/);
      for (const deel of delen) {
        for (const naam of deel.split('.')) if (naam) geimporteerd.add(`${pad}|${naam}`);
      }
    }
  }
  const los = new Set<string>();
  for (const pad of Object.keys(files)) {
    if (pad === entry || !pad.endsWith('.py')) continue;
    const naam = pad.split('/').pop()?.replace(/\.py$/, '') ?? '';
    const ergensGeimporteerd = [...geimporteerd].some((s) => {
      const [van, mod] = s.split('|');
      return van !== pad && mod === naam;
    });
    if (!ergensGeimporteerd) los.add(pad);
  }
  return los;
}
