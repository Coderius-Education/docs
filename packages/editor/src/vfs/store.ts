import { storageKey } from '@coderius/shared/opslag';
import { legacyHost } from '@coderius/shared/sites';
import { createStore, del, get, set, update } from 'idb-keyval';
import type { Project, ProjectSummary } from './types';

// IndexedDB in plaats van localStorage: geen ~5 MB-plafond en async, zodat
// grotere projecten (meerdere bestanden) zonder gedoe passen.
const INDEX_KEY = 'project-index';

type IdbStore = ReturnType<typeof createStore>;

const stores = new Map<string, IdbStore>();

function getStore(prefix: string): IdbStore {
  let store = stores.get(prefix);
  if (!store) {
    store = createStore(prefix, 'projects');
    stores.set(prefix, store);
  }
  return store;
}

export async function listProjects(prefix: string): Promise<ProjectSummary[]> {
  const index = await get<ProjectSummary[]>(INDEX_KEY, getStore(prefix));
  return (index ?? []).slice().sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function loadProject(prefix: string, id: string): Promise<Project | undefined> {
  return get<Project>(`project:${id}`, getStore(prefix));
}

/** Zet de samenvatting van het project vooraan in de index. */
async function zetInIndex(store: IdbStore, project: Project): Promise<void> {
  const summary: ProjectSummary = {
    id: project.id,
    name: project.name,
    runnerId: project.runnerId,
    updatedAt: project.updatedAt,
  };
  // update leest en schrijft in één keer: twee tabbladen die tegelijk een
  // project opslaan, schreven anders elkaars regel uit de lijst.
  await update<ProjectSummary[]>(
    INDEX_KEY,
    (index) => [summary, ...(index ?? []).filter((p) => p.id !== project.id)],
    store,
  );
}

/** Slaat het project op, wat er ook staat. Voor een nieuw of geïmporteerd project. */
export async function saveProject(prefix: string, project: Project): Promise<void> {
  const store = getStore(prefix);
  await set(`project:${project.id}`, project, store);
  await zetInIndex(store, project);
}

/**
 * Slaat het project op, tenzij er een versie staat die niet in `bekend` zit:
 * dan schreef een ander tabblad hem, en blijft hij staan. Geeft terug of het
 * project is opgeslagen. Kijken en schrijven gebeurt in één keer.
 */
export async function bewaarAlsBekend(
  prefix: string,
  project: Project,
  bekend: ReadonlySet<number>,
): Promise<boolean> {
  const store = getStore(prefix);
  let bewaard = false;
  await update<Project>(
    `project:${project.id}`,
    (nu) => {
      bewaard = !nu || bekend.has(nu.updatedAt);
      return bewaard || !nu ? project : nu;
    },
    store,
  );
  if (bewaard) await zetInIndex(store, project);
  return bewaard;
}

export async function deleteProject(prefix: string, id: string): Promise<void> {
  const store = getStore(prefix);
  await del(`project:${id}`, store);
  await update<ProjectSummary[]>(
    INDEX_KEY,
    (index) => (index ?? []).filter((p) => p.id !== id),
    store,
  );
}

export function newProjectId(): string {
  return crypto.randomUUID();
}

// Standaard database-naam. ProjectEditor gebruikt 'm als default voor
// storagePrefix, en de /import-pagina van de IDE slaat er een ontvangen project
// in op. Wijken die twee af, dan komt een import in een database die de editor
// nooit opent en lijkt er "niets te gebeuren".
export const DEFAULT_STORAGE_PREFIX = 'coderius-editor';

/**
 * De database van één site: alle cursussen van een vak delen één origin (en
 * dus één IndexedDB), en de projecten van de IDE horen niet in die van een
 * andere cursus. ProjectEditor en de /import-pagina van de IDE gebruiken
 * allebei deze naam.
 */
export function projectOpslag(siteId: string): string {
  // Op het oude subdomein van de site (ide.coderius.nl, dat docs-management
  // een tijd live houdt) staan de projecten van vóór de verhuizing nog in de
  // database zonder voorvoegsel; die origin deelt hij met niemand.
  if (typeof window !== 'undefined' && window.location?.hostname === legacyHost(siteId)) {
    return DEFAULT_STORAGE_PREFIX;
  }
  return storageKey(siteId, DEFAULT_STORAGE_PREFIX);
}
