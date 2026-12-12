// Pakketten uit Pyodide die de Python-runner laadt als het project ze
// importeert: scikit-learn voor Shopping van CS50 AI, en wat het nodig heeft.
// De IDE serveert hun wheels uit static/pyodide/ (haal:wheels in zijn
// package.json; pakketten.test.ts eist dat elk pakket daar staat). Een import
// die hier niet staat, laat de runner met rust: Python zegt dan zelf dat hij
// de module niet kent.

/** Naam in een import -> naam van het pakket in Pyodide. */
export const PAKKETTEN_PYTHON: Readonly<Record<string, string>> = {
  sklearn: 'scikit-learn',
  numpy: 'numpy',
  scipy: 'scipy',
};

// `import a, b.c as d` en `from a.b import c`: de naam vóór de eerste punt.
const IMPORT = /^[ \t]*import[ \t]+([^#\n]+)/gm;
const FROM = /^[ \t]*from[ \t]+([A-Za-z_]\w*)/gm;

/** De namen uit PAKKETTEN_PYTHON die een `.py`-bestand van het project importeert. */
export function teLaden(files: Record<string, string>): string[] {
  const gevonden = new Set<string>();
  for (const [pad, code] of Object.entries(files)) {
    if (!pad.endsWith('.py')) continue;
    for (const m of code.matchAll(IMPORT)) {
      for (const deel of m[1].split(',')) {
        const naam = deel.trim().split(/[.\s]/)[0];
        if (naam) gevonden.add(naam);
      }
    }
    for (const m of code.matchAll(FROM)) gevonden.add(m[1]);
  }
  return Object.keys(PAKKETTEN_PYTHON).filter((naam) => gevonden.has(naam));
}

// threadpoolctl (onder scikit-learn) roept in Pyodide een functie aan die
// Pyodide afkeurt, en dan stond er bij de eerste training "RuntimeWarning:
// JsProxy.as_object_map() is deprecated" in de uitvoer van de leerling. Alleen
// die waarschuwing, en alleen uit threadpoolctl, gaat weg.
export const ZONDER_WAARSCHUWING = String.raw`__import__('warnings').filterwarnings('ignore', message=r'JsProxy\.as_object_map\(\) is deprecated', category=RuntimeWarning, module='threadpoolctl')`;

interface PyodideMetPakketten {
  loadPackage(
    namen: string[],
    opties: { messageCallback: (m: string) => void; errorCallback: (m: string) => void },
  ): Promise<unknown>;
  runPython(code: string): unknown;
  loadedPackages?: Record<string, unknown>;
}

/**
 * Laadt de pakketten voor deze namen, en zegt in de uitvoer dat het laden
 * even duurt als het de eerste keer is. Geeft false als een pakket er daarna
 * niet is: loadPackage gooit niet als een wheel niet aankomt (een
 * schoolnetwerk dat één bestand tegenhoudt), dus de runner probeert de import.
 */
export async function laadPakketten(
  pyodide: PyodideMetPakketten,
  namen: string[],
  meld: (tekst: string) => void,
): Promise<boolean> {
  if (namen.length === 0) return true;
  const pakketten = namen.map((naam) => PAKKETTEN_PYTHON[naam]);
  const nieuw = pakketten.filter((p) => !pyodide.loadedPackages?.[p]);
  if (nieuw.length > 0) {
    meld(`${nieuw.join(' en ')} laden… De eerste keer duurt dat even.\n`);
    await pyodide.loadPackage(nieuw, { messageCallback: () => {}, errorCallback: () => {} });
  }
  for (const naam of namen) {
    try {
      // __import__ en geen import: de naam komt zo niet in de gedeelde globals.
      pyodide.runPython(`__import__('${naam}')`);
    } catch {
      meld(
        `${PAKKETTEN_PYTHON[naam]} kon niet geladen worden. Misschien houdt het netwerk het bestand tegen. Probeer het opnieuw, of op een ander netwerk.\n`,
      );
      return false;
    }
  }
  if (namen.includes('sklearn')) pyodide.runPython(ZONDER_WAARSCHUWING);
  return true;
}
