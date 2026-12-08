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
  FS: { mkdir(pad: string): void; writeFile(pad: string, inhoud: string | Uint8Array): void };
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
