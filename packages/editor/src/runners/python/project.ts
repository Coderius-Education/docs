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

/** De mappen boven een bestand, de diepste eerst. */
function mappenVan(pad: string): string[] {
  const delen = pad.split('/').slice(0, -1);
  return delen.map((_, i) => delen.slice(0, delen.length - i).join('/'));
}

/**
 * Schrijft de projectbestanden naar Pyodide, op het startbestand na: dat
 * draait de runner als tekst, zodat een regelnummer in een fout klopt.
 */
export function schrijfProject(
  pyodide: MetFS,
  files: Readonly<Record<string, string>>,
  entry: string,
): void {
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
