import type { Project } from '../../vfs/types';

// Pure padlogica van de projecteditor: geldigheid, hernoemen en verwijderen.
// De component houdt de prompts en de tab-boekhouding; wat hier staat is
// precies het stuk dat je zonder browser wilt kunnen testen. Een map is in
// een project alleen een prefix ("src/"), dus hernoemen en verwijderen van
// een map is prefix-werk — en "src" mag "src2" niet raken.

export function isValidPath(path: string): boolean {
  return (
    path.length > 0 &&
    !path.startsWith('/') &&
    !path.endsWith('/') &&
    !path.includes('//') &&
    !path.includes('..') &&
    !/[\\:*?"<>|]/.test(path)
  );
}

/** Het pad na hernoemen van `from` naar `to`; paden die er niet onder vallen blijven gelijk. */
export function renamedPath(path: string, from: string, to: string, isFolder: boolean): string {
  if (!isFolder) return path === from ? to : path;
  const prefix = `${from}/`;
  return path.startsWith(prefix) ? `${to}/${path.slice(prefix.length)}` : path;
}

export function renameInProject<P extends Pick<Project, 'files' | 'folders' | 'entry'>>(
  project: P,
  from: string,
  to: string,
  isFolder: boolean,
): P {
  if (isFolder) {
    return {
      ...project,
      files: Object.fromEntries(
        Object.entries(project.files).map(([k, v]) => [renamedPath(k, from, to, true), v]),
      ),
      folders: project.folders.map((f) => (f === from ? to : renamedPath(f, from, to, true))),
      entry: renamedPath(project.entry, from, to, true),
    };
  }
  const files = { ...project.files };
  files[to] = files[from] ?? '';
  delete files[from];
  return { ...project, files, entry: project.entry === from ? to : project.entry };
}

/**
 * Bestaat `path` al in het project, als bestand óf als map? Een map bestaat
 * als hij expliciet is aangemaakt of als er een bestand onder staat. De check
 * kijkt bewust naar beide soorten, wat er ook hernoemd wordt: een map "src"
 * naar "index.html" zou anders een map en een bestand met hetzelfde pad
 * opleveren, en "src" naar "src2" overschreef stil src2/a.py.
 */
export function pathExists<P extends Pick<Project, 'files' | 'folders'>>(
  project: P,
  path: string,
): boolean {
  if (project.files[path] !== undefined) return true;
  const prefix = `${path}/`;
  return (
    project.folders.includes(path) || Object.keys(project.files).some((k) => k.startsWith(prefix))
  );
}

/** De mappen boven `path`, de buitenste eerst. */
const mappenBoven = (path: string): string[] =>
  path
    .split('/')
    .slice(0, -1)
    .map((_, i, delen) => delen.slice(0, i + 1).join('/'));

/**
 * Waarom er op `path` niets nieuws kan komen, in woorden voor de leerling, of
 * null als de plek vrij is. Een bestand en een map met dezelfde naam kunnen niet
 * naast elkaar staan: wie eerst een bestand `templates` maakte en daarna
 * `templates/index.html`, kreeg bij Uitvoeren alleen "[object Object]". `van`
 * is wat er verhuist bij hernoemen; dat staat straks niet meer in de weg.
 */
export function plekBezet<P extends Pick<Project, 'files' | 'folders'>>(
  project: P,
  path: string,
  van?: { path: string; isFolder: boolean },
): string | null {
  if (project.files[path] !== undefined) return 'Er bestaat al een bestand met deze naam.';
  if (pathExists(project, path)) return 'Er bestaat al een map met deze naam.';
  const bestand = mappenBoven(path).find(
    (map) =>
      project.files[map] !== undefined && !(van && isDeletedPath(map, van.path, van.isFolder)),
  );
  return bestand === undefined
    ? null
    : `"${bestand}" is een bestand, dus er kan niets in. Verwijder het eerst, of geef het een andere naam.`;
}

/** Valt `path` weg als `deleted` (bestand of map) verwijderd wordt? */
export function isDeletedPath(path: string, deleted: string, isFolder: boolean): boolean {
  return isFolder ? path.startsWith(`${deleted}/`) : path === deleted;
}

export function deleteFromProject<P extends Pick<Project, 'files' | 'folders'>>(
  project: P,
  path: string,
  isFolder: boolean,
): P {
  return {
    ...project,
    files: Object.fromEntries(
      Object.entries(project.files).filter(([k]) => !isDeletedPath(k, path, isFolder)),
    ),
    folders: isFolder
      ? project.folders.filter((f) => f !== path && !isDeletedPath(f, path, true))
      : project.folders,
  };
}
