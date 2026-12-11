import { maakProjectHash } from '@coderius/shared/projectlink';
import { describe, expect, it, vi } from 'vitest';
import { listProjects, saveProject } from '../../vfs/store';
import { projectUitLink } from './uitLink';

// Zonder IndexedDB in node: een Map per store, zoals in vfs/store.test.ts.
vi.mock('idb-keyval', () => {
  type Store = Map<string, unknown>;
  return {
    createStore: (): Store => new Map(),
    get: async (key: string, store: Store) => store.get(key),
    set: async (key: string, value: unknown, store: Store) => {
      store.set(key, value);
    },
    del: async (key: string, store: Store) => {
      store.delete(key);
    },
  };
});

// "Open in de editor" uit een les van fullstack opent de editor met een
// project in het #-deel. Een tweede klik op dezelfde link opent hetzelfde
// project, en geen kopie: daar staat het werk van de leerling in.

const link = maakProjectHash({
  naam: 'Een formulier versturen',
  runnerId: 'fastapi',
  entry: 'main.py',
  files: { 'main.py': 'app = 1\n', 'templates/groet.html': '<p>hoi</p>\n' },
});

describe('een project uit een link', () => {
  it('maakt een project en bewaart het', async () => {
    const p = await projectUitLink(link, 'proef-1:', 1000);
    expect(p).toMatchObject({
      name: 'Een formulier versturen',
      runnerId: 'fastapi',
      entry: 'main.py',
    });
    expect(p?.files['templates/groet.html']).toBe('<p>hoi</p>\n');
    expect((await listProjects('proef-1:')).map((s) => s.id)).toEqual([p?.id]);
  });

  it('dezelfde link opent hetzelfde project, een veranderd project geeft een nieuw', async () => {
    const eerst = await projectUitLink(link, 'proef-2:');
    const weer = await projectUitLink(link, 'proef-2:');
    expect(weer?.id).toBe(eerst?.id);
    if (!eerst) throw new Error('geen project');
    await saveProject('proef-2:', { ...eerst, files: { ...eerst.files, 'main.py': 'app = 2\n' } });
    const nieuw = await projectUitLink(link, 'proef-2:');
    expect(nieuw?.id).not.toBe(eerst.id);
    expect(await listProjects('proef-2:')).toHaveLength(2);
  });

  it('zonder project in de link gebeurt er niets', async () => {
    expect(await projectUitLink('', 'proef-3:')).toBeNull();
    expect(await projectUitLink('#boeken', 'proef-3:')).toBeNull();
    expect(await listProjects('proef-3:')).toEqual([]);
  });
});
