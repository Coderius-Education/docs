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
  // weghaalt of hernoemt, hoeft de server niet opnieuw te starten. Een
  // bestand dat de app importeert, telt wel.
  const los = entry
    ? new Set([...losseScripts(nu, entry), ...losseScripts(gedraaid, entry)])
    : new Set<string>();
  const telt = (naam: string) => !los.has(naam);
  const namen = Object.keys(nu).filter(telt);
  const oud = Object.keys(gedraaid).filter(telt);
  if (namen.length !== oud.length) return true;
  return namen.some((naam) => gedraaid[naam] !== nu[naam]);
}

const IMPORT =
  /^[ \t]*(?:from[ \t]+([\w.]+)[ \t]+import[ \t]+\(?([\w., \t]+)|import[ \t]+([\w., \t]+))/gm;

/** De namen die een bestand importeert: modules, pakketten en wat na `from … import` staat. */
export function geimporteerdeNamen(code: string): Set<string> {
  const namen = new Set<string>();
  for (const m of code.matchAll(IMPORT)) {
    const stukken = [m[1] ?? '', m[2] ?? '', m[3] ?? ''].join(',');
    for (const deel of stukken.split(',')) {
      // `import x as y`: de naam is x.
      const naam = deel.trim().split(/\s+/)[0] ?? '';
      for (const stuk of naam.split('.')) if (stuk) namen.add(stuk);
    }
  }
  return namen;
}

/**
 * De .py-bestanden die geen ander .py-bestand importeert, behalve het
 * startbestand: scripts die je los draait. Twijfel telt als import: een
 * bestand telt mee als zijn naam of de naam van een map erboven ergens in een
 * import staat (`from routers import boeken`), en een `__init__.py` is nooit
 * los. Zo komt de melding liever één keer te vaak dan dat een wijziging aan
 * de app stil blijft.
 */
export function losseScripts(files: Readonly<Record<string, string>>, entry: string): Set<string> {
  const per = new Map<string, Set<string>>();
  for (const [pad, code] of Object.entries(files)) {
    if (pad.endsWith('.py')) per.set(pad, geimporteerdeNamen(code));
  }
  const los = new Set<string>();
  for (const pad of per.keys()) {
    if (pad === entry) continue;
    const delen = pad.replace(/\.py$/, '').split('/');
    if (delen.at(-1) === '__init__') continue;
    const geimporteerd = [...per].some(
      ([ander, namen]) => ander !== pad && delen.some((deel) => namen.has(deel)),
    );
    if (!geimporteerd) los.add(pad);
  }
  return los;
}
