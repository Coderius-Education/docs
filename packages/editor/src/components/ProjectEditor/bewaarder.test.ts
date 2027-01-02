import { beforeEach, describe, expect, it, vi } from 'vitest';
import { deleteProject, listProjects, loadProject, saveProject } from '../../vfs/store';
import type { Project } from '../../vfs/types';
import { type Lade, maakBewaarder } from './bewaarder';

// Twee tabbladen met hetzelfde project. Een oud tabblad dat dichtging of op de
// achtergrond kwam, schreef zijn versie weg, ook als daar niets veranderd was,
// en het werk uit het andere tabblad was weg. In Chromium nagespeeld; hier is
// elk tabblad een eigen bewaarder op dezelfde opslag.

const idb = vi.hoisted(() => ({ vol: false }));
vi.mock('idb-keyval', () => {
  type Store = Map<string, unknown>;
  const kasten = new Map<string, Store>();
  const schrijf = (store: Store, key: string, waarde: unknown) => {
    if (idb.vol) throw new DOMException('vol', 'QuotaExceededError');
    store.set(key, waarde);
  };
  return {
    createStore: (naam: string): Store => {
      const store = kasten.get(naam) ?? new Map();
      kasten.set(naam, store);
      return store;
    },
    get: async (key: string, store: Store) => store.get(key),
    set: async (key: string, waarde: unknown, store: Store) => schrijf(store, key, waarde),
    del: async (key: string, store: Store) => {
      store.delete(key);
    },
    update: async (key: string, maak: (nu: unknown) => unknown, store: Store) =>
      schrijf(store, key, maak(store.get(key))),
  };
});

let prefix = '';
let nr = 0;
let start: Project;
const met = (p: Project, code: string, updatedAt: number): Project => ({
  ...p,
  files: { 'main.py': code },
  updatedAt,
});
const code = async (id = 'p') => (await loadProject(prefix, id))?.files['main.py'];

/** Een tabblad dat het project opende zoals het nu in de opslag staat. */
const tabblad = async () => {
  const bewaarder = maakBewaarder(prefix);
  const project = await loadProject(prefix, 'p');
  if (!project) throw new Error('geen project');
  bewaarder.geladen(project);
  return { bewaarder, project };
};

beforeEach(async () => {
  idb.vol = false;
  prefix = `proef-${++nr}`;
  start = {
    id: 'p',
    name: 'Gastenboek',
    runnerId: 'fastapi',
    entry: 'main.py',
    files: { 'main.py': 'oud' },
    folders: [],
    createdAt: 1,
    updatedAt: 1,
  };
  await saveProject(prefix, start);
});

describe('twee tabbladen met hetzelfde project', () => {
  it('een tabblad waar niets veranderde, schrijft niets', async () => {
    const a = await tabblad();
    const b = await tabblad();
    expect(await b.bewaarder.bewaar(met(b.project, 'nieuw werk', 10))).toEqual({
      soort: 'bewaard',
    });
    // A gaat dicht: de editor probeert op te slaan wat daar staat.
    expect(await a.bewaarder.bewaar(a.project)).toEqual({ soort: 'niets' });
    expect(await code()).toBe('nieuw werk');
  });

  it('een tabblad waar niets veranderde, neemt de nieuwe versie over', async () => {
    const a = await tabblad();
    const b = await tabblad();
    expect(await a.bewaarder.ververs(a.project)).toBeNull();
    await b.bewaarder.bewaar(met(b.project, 'nieuw werk', 10));
    const nieuw = await a.bewaarder.ververs(a.project);
    expect(nieuw?.files['main.py']).toBe('nieuw werk');
    // Overgenomen: verder werken in A slaat gewoon op.
    a.bewaarder.geladen(nieuw as Project);
    expect(await a.bewaarder.bewaar(met(nieuw as Project, 'verder in A', 20))).toEqual({
      soort: 'bewaard',
    });
    expect(await code()).toBe('verder in A');
  });

  it('is er in beide getypt, dan blijven allebei de versies staan', async () => {
    const a = await tabblad();
    const b = await tabblad();
    await b.bewaarder.bewaar(met(b.project, 'werk in B', 10));
    const inA = met(a.project, 'werk in A', 11);
    expect(await a.bewaarder.ververs(inA)).toBeNull();
    const uit = await a.bewaarder.bewaar(inA);
    if (uit.soort !== 'kopie') throw new Error(uit.soort);
    expect(uit.project.name).toBe('Gastenboek (2)');
    expect(await code()).toBe('werk in B');
    expect(await code(uit.project.id)).toBe('werk in A');
    expect((await listProjects(prefix)).map((p) => p.name).sort()).toEqual([
      'Gastenboek',
      'Gastenboek (2)',
    ]);
    // De editor kent het nieuwe id nog niet: geen tweede kopie.
    const weer = await a.bewaarder.bewaar(met(a.project, 'nog meer in A', 12));
    expect(weer).toMatchObject({ soort: 'kopie', project: { id: uit.project.id } });
    expect(await code(uit.project.id)).toBe('nog meer in A');
    expect(await listProjects(prefix)).toHaveLength(2);
  });

  it('twee keer tegelijk opslaan in één tabblad is geen ander tabblad', async () => {
    const a = await tabblad();
    const uit = await Promise.all([
      a.bewaarder.bewaar(met(a.project, 'een', 10)),
      a.bewaarder.bewaar(met(a.project, 'twee', 11)),
    ]);
    expect(uit.map((u) => u.soort)).toEqual(['bewaard', 'bewaard']);
    expect(await code()).toBe('twee');
  });

  it('een project dat in een ander tabblad weg is, komt alleen terug als hier iets veranderde', async () => {
    const a = await tabblad();
    await deleteProject(prefix, 'p');
    expect(await a.bewaarder.ververs(a.project)).toBeNull();
    await a.bewaarder.bewaar(a.project);
    expect(await code()).toBeUndefined();
    await a.bewaarder.bewaar(met(a.project, 'toch verder', 10));
    expect(await code()).toBe('toch verder');
  });
});

// Een pagina die sluit, haalt het schrijven in IndexedDB niet altijd: herladen
// binnen een halve seconde na het typen kostte de laatste wijziging. In
// Chromium nagespeeld; localStorage schrijft meteen.
describe('de pagina sluit voordat er is opgeslagen', () => {
  const nepLade = (): Lade & { kaart: Map<string, string> } => {
    const kaart = new Map<string, string>();
    return {
      kaart,
      getItem: (k) => kaart.get(k) ?? null,
      setItem: (k, v) => void kaart.set(k, v),
      removeItem: (k) => void kaart.delete(k),
      key: (i) => [...kaart.keys()][i] ?? null,
      get length() {
        return kaart.size;
      },
    };
  };

  it('de noodkopie komt bij het volgende openen in de opslag', async () => {
    const lade = nepLade();
    const a = maakBewaarder(prefix, lade);
    a.geladen(start);
    a.noodkopie(start, true);
    expect(lade.kaart.size).toBe(0); // niets veranderd
    a.noodkopie(met(start, 'net getypt', 10), true);
    await maakBewaarder(prefix, lade).herstel();
    expect(await code()).toBe('net getypt');
    expect(lade.kaart.size).toBe(0);
  });

  it('kwam het project er toch in, dan verandert herstel niets', async () => {
    const lade = nepLade();
    const a = maakBewaarder(prefix, lade);
    a.geladen(start);
    a.noodkopie(met(start, 'net getypt', 10), true);
    await a.bewaar(met(start, 'net getypt', 10));
    expect(lade.kaart.size).toBe(0);
    await maakBewaarder(prefix, lade).herstel();
    expect(await listProjects(prefix)).toHaveLength(1);
  });

  it('schreef een ander tabblad intussen, dan komt de noodkopie ernaast', async () => {
    const lade = nepLade();
    const a = maakBewaarder(prefix, lade);
    a.geladen(start);
    a.noodkopie(met(start, 'net getypt in A', 10), true);
    await saveProject(prefix, met(start, 'werk in B', 11));
    await maakBewaarder(prefix, lade).herstel();
    expect(await code()).toBe('werk in B');
    const kopie = (await listProjects(prefix)).find((p) => p.name === 'Gastenboek (2)');
    expect(await code(kopie?.id)).toBe('net getypt in A');
  });

  it('kwam hij er toch in en werkte een ander tabblad daarop door, dan komt er geen kopie', async () => {
    // Het opslaan lukte nog net, maar de pagina was weg voordat de noodkopie
    // opgeruimd werd. Tabblad B neemt die versie over en werkt verder.
    const lade = nepLade();
    const a = maakBewaarder(prefix, lade);
    a.geladen(start);
    const laatste = met(start, 'laatste in A', 10);
    a.noodkopie(laatste, true);
    await saveProject(prefix, laatste);
    const b = maakBewaarder(prefix, lade);
    b.geladen(laatste);
    await b.bewaar(met(laatste, 'verder in B', 20));
    await maakBewaarder(prefix, lade).herstel();
    expect((await listProjects(prefix)).map((p) => p.name)).toEqual(['Gastenboek']);
    expect(await code()).toBe('verder in B');
  });

  it('een ander tabblad gooit een noodkopie die nergens anders staat niet weg', async () => {
    const lade = nepLade();
    const a = maakBewaarder(prefix, lade);
    const b = maakBewaarder(prefix, lade);
    a.geladen(start);
    b.geladen(start);
    a.noodkopie(met(start, 'net getypt in A', 10), true);
    await b.bewaar(met(start, 'werk in B', 20));
    await maakBewaarder(prefix, lade).herstel();
    expect((await listProjects(prefix)).map((p) => p.name).sort()).toEqual([
      'Gastenboek',
      'Gastenboek (2)',
    ]);
  });

  it('opslaan laat een nieuwere noodkopie staan: de leerling typte door', async () => {
    const lade = nepLade();
    const a = maakBewaarder(prefix, lade);
    a.geladen(start);
    a.noodkopie(met(start, 'een', 10), false);
    const opslaan = a.bewaar(met(start, 'een', 10));
    a.noodkopie(met(start, 'een twee', 11), false);
    await opslaan;
    await maakBewaarder(prefix, lade).herstel();
    expect(await code()).toBe('een twee');
  });

  it('een open tabblad pakt alleen de noodkopie op van een tabblad dat dicht is', async () => {
    const lade = nepLade();
    const a = maakBewaarder(prefix, lade);
    const b = maakBewaarder(prefix, lade);
    a.geladen(start);
    b.geladen(start);
    a.noodkopie(met(start, 'nog aan het typen', 10), false);
    await b.herstel(true);
    expect(await code()).toBe('oud');
    a.noodkopie(met(start, 'dicht', 11), true);
    expect(b.isNoodkopie([...lade.kaart.keys()][0])).toBe(true);
    await b.herstel(true);
    expect((await b.ververs(start))?.files['main.py']).toBe('dicht');
  });

  it('een groot project krijgt alleen bij het sluiten een noodkopie', () => {
    const lade = nepLade();
    const a = maakBewaarder(prefix, lade);
    a.geladen(start);
    const groot = met(start, 'x'.repeat(300_000), 10);
    a.noodkopie(groot, false);
    expect(lade.kaart.size).toBe(0);
    a.noodkopie(groot, true);
    expect(lade.kaart.size).toBe(1);
  });

  it('past de nieuwe noodkopie niet, dan blijft er geen oude staan', () => {
    const lade = nepLade();
    const a = maakBewaarder(prefix, lade);
    a.geladen(start);
    a.noodkopie(met(start, 'klein', 10), true);
    lade.setItem = () => {
      throw new DOMException('vol', 'QuotaExceededError');
    };
    a.noodkopie(met(start, 'met een grote foto', 11), true);
    expect(lade.kaart.size).toBe(0);
  });

  it('blijft staan als de opslag weigert, en een kapotte houdt niets tegen', async () => {
    const lade = nepLade();
    lade.kaart.set(`${prefix}:noodkopie:x`, '{kapot');
    const a = maakBewaarder(prefix, lade);
    a.geladen(start);
    a.noodkopie(met(start, 'net getypt', 10), true);
    idb.vol = true;
    await expect(maakBewaarder(prefix, lade).herstel()).rejects.toThrow('vol');
    expect([...lade.kaart.keys()]).toEqual([`${prefix}:noodkopie:p`]);
    idb.vol = false;
    await maakBewaarder(prefix, lade).herstel();
    expect(await code()).toBe('net getypt');
  });
});

describe('de opslag weigert', () => {
  it('gooit, en het project blijft veranderd tot het wel lukt', async () => {
    const a = await tabblad();
    const werk = met(a.project, 'past niet', 10);
    idb.vol = true;
    await expect(a.bewaarder.bewaar(werk)).rejects.toThrow('vol');
    expect(a.bewaarder.vuil(werk)).toBe(true);
    idb.vol = false;
    expect(await a.bewaarder.bewaar(werk)).toEqual({ soort: 'bewaard' });
    expect(a.bewaarder.vuil(werk)).toBe(false);
  });
});

describe('een project verwijderen', () => {
  const lade = (): Lade & { kast: Map<string, string> } => {
    const kast = new Map<string, string>();
    return {
      kast,
      getItem: (k) => kast.get(k) ?? null,
      setItem: (k, v) => void kast.set(k, v),
      removeItem: (k) => void kast.delete(k),
      key: (i) => [...kast.keys()][i] ?? null,
      get length() {
        return kast.size;
      },
    };
  };

  it('neemt de noodkopie mee, ook als het laatste opslaan mislukte', async () => {
    // Met een volle schijf bleef de noodkopie staan, en zette de editor het
    // verwijderde project bij de volgende keer openen terug.
    const la = lade();
    const bewaarder = maakBewaarder(prefix, la);
    bewaarder.geladen(start);
    const werk = met(start, 'past niet', 10);
    bewaarder.noodkopie(werk, false);
    idb.vol = true;
    await expect(bewaarder.bewaar(werk)).rejects.toThrow();
    idb.vol = false;
    expect(la.kast.size).toBe(1);
    await bewaarder.verwijder('p');
    await maakBewaarder(prefix, la).herstel();
    expect(await listProjects(prefix)).toEqual([]);
  });

  it('wat de editor nog in beeld heeft, komt niet terug', async () => {
    const la = lade();
    const bewaarder = maakBewaarder(prefix, la);
    bewaarder.geladen(start);
    const werk = met(start, 'net getypt', 10);
    // De opslag van dit werk loopt nog als de leerling verwijdert.
    const loopt = bewaarder.bewaar(werk);
    const weg = bewaarder.verwijder('p');
    await Promise.all([loopt, weg]);
    bewaarder.noodkopie(met(start, 'nog later', 11), true);
    expect(await bewaarder.bewaar(met(start, 'nog later', 11))).toEqual({ soort: 'niets' });
    expect(la.kast.size).toBe(0);
    expect(await loadProject(prefix, 'p')).toBeUndefined();
  });
});
