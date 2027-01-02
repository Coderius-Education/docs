import { inhoudNaarBytes, isDataUrl } from '../../vfs/bestanden';

// Wat de Python-runner en de FastAPI-runner delen: de bestanden van het
// project in het bestandssysteem van Pyodide, zodat `import` en open() tussen
// bestanden werken.

/** De map van het project in Pyodide; ook de werkmap. */
export const PROJECTMAP = '/home/pyodide';

// Vóór elke run: eerder geïmporteerde gebruikersmodules vergeten, zodat een
// gewijzigd hulpbestand bij de volgende run opnieuw geladen wordt.
export const RESET_USER_MODULES = `
import importlib, sys
importlib.invalidate_caches()
for _name, _mod in list(sys.modules.items()):
    _file = getattr(_mod, '__file__', None) or ''
    if _file.startswith('${PROJECTMAP}'):
        del sys.modules[_name]
del _name, _mod, _file
`;

interface MetFS {
  FS: {
    mkdir(pad: string): void;
    writeFile(pad: string, inhoud: string | Uint8Array): void;
    unlink?(pad: string): void;
    rmdir?(pad: string): void;
  };
}

// Wat de vorige run in Pyodide zette. Een bestand dat de leerling daarna
// verwijderde of hernoemde, bleef daar staan: `import oud` werkte nog, en een
// template die weg was, bestond nog. Ook over projecten heen.
const geschreven = new WeakMap<object, Set<string>>();

/**
 * Wat een ander pad dan schrijfProject in Pyodide zette (een script naast de
 * app): de volgende schrijfProject ruimt het mee op als het uit het project
 * verdween.
 */
export function onthoudGeschreven(pyodide: object, paden: Iterable<string>): void {
  const set = geschreven.get(pyodide) ?? new Set<string>();
  for (const pad of paden) set.add(pad);
  geschreven.set(pyodide, set);
}

/** De mappen boven een bestand, de diepste eerst. */
function mappenVan(pad: string): string[] {
  const delen = pad.split('/').slice(0, -1);
  return delen.map((_, i) => delen.slice(0, delen.length - i).join('/'));
}

/**
 * Een bestand en een map met dezelfde naam kan Python niet klaarzetten. De
 * editor weigert dat bij het maken, maar een project van vóór januari 2027 kan
 * het nog hebben: zeg dan wat er mis is. De fout van Pyodide zelf heeft geen
 * tekst, en in de uitvoer stond "[object Object]".
 */
export function controleerNamen(
  files: Readonly<Record<string, string>>,
  mappen: readonly string[] = [],
): void {
  const alleMappen = [
    ...Object.keys(files).flatMap(mappenVan),
    ...mappen.flatMap((m) => [m, ...mappenVan(m)]),
  ];
  const dubbel = alleMappen.find((map) => files[map] !== undefined);
  if (dubbel !== undefined) {
    throw new Error(
      `In je project heten een bestand en een map allebei "${dubbel}". Dat kan niet naast elkaar: verwijder het bestand, of geef het een andere naam.`,
    );
  }
}

/**
 * Schrijft de projectbestanden naar Pyodide, op het startbestand na: dat
 * draait de runner als tekst, zodat een regelnummer in een fout klopt.
 */
export function schrijfProject(
  pyodide: MetFS,
  files: Readonly<Record<string, string>>,
  entry: string,
  mappen: readonly string[] = [],
): void {
  controleerNamen(files, mappen);
  const nu = new Set(Object.keys(files).filter((path) => path !== entry));
  for (const oud of geschreven.get(pyodide) ?? []) {
    if (nu.has(oud)) continue;
    try {
      pyodide.FS.unlink?.(`${PROJECTMAP}/${oud}`);
    } catch {
      // het programma haalde het bestand zelf al weg
    }
    // Een map die daardoor leeg is, gaat mee; een map met iets erin (wat het
    // programma zelf schreef, of een ander bestand) laat rmdir staan.
    for (const map of mappenVan(oud)) {
      try {
        pyodide.FS.rmdir?.(`${PROJECTMAP}/${map}`);
      } catch {
        break;
      }
    }
  }
  geschreven.set(pyodide, nu);
  // Een map die de leerling maakte en waar nog niets in staat, bestaat ook
  // voor zijn programma: StaticFiles(directory="static") stopte anders met
  // "Directory 'static' does not exist" bij een map die in de lijst stond.
  for (const map of mappen) {
    let dir = PROJECTMAP;
    for (const deel of map.split('/').filter(Boolean)) {
      dir = `${dir}/${deel}`;
      try {
        pyodide.FS.mkdir(dir);
      } catch {
        // map bestaat al
      }
    }
  }
  for (const [path, content] of Object.entries(files)) {
    if (path === entry) continue;
    const parts = path.split('/');
    let dir = PROJECTMAP;
    for (const part of parts.slice(0, -1)) {
      dir = `${dir}/${part}`;
      try {
        pyodide.FS.mkdir(dir);
      } catch {
        // map bestaat al
      }
    }
    // Geüploade bestanden (afbeeldingen, data) staan als data:-URL in het
    // project; open() in Python moet de echte bytes lezen.
    pyodide.FS.writeFile(
      `${PROJECTMAP}/${path}`,
      isDataUrl(content) ? inhoudNaarBytes(content) : content,
    );
  }
}
