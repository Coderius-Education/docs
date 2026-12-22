// @vitest-environment jsdom
import { maakProjectHash } from '@coderius/shared/projectlink';
import { describe, expect, it, vi } from 'vitest';
import { listProjects, saveProject } from '../../vfs/store';
import { alsBibliotheek, luisterNaarLinks, projectUitLink } from './uitLink';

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
    update: async (key: string, maak: (nu: unknown) => unknown, store: Store) => {
      store.set(key, maak(store.get(key)));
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
    const p = (await projectUitLink(link, 'proef-1:', 1000))?.project;
    expect(p).toMatchObject({
      name: 'Een formulier versturen',
      runnerId: 'fastapi',
      entry: 'main.py',
    });
    expect(p?.files['templates/groet.html']).toBe('<p>hoi</p>\n');
    expect((await listProjects('proef-1:')).map((s) => s.id)).toEqual([p?.id]);
  });

  it('dezelfde link opent hetzelfde project, een veranderd project geeft een nieuw', async () => {
    const eerst = (await projectUitLink(link, 'proef-2:'))?.project;
    const weer = (await projectUitLink(link, 'proef-2:'))?.project;
    expect(weer?.id).toBe(eerst?.id);
    if (!eerst) throw new Error('geen project');
    await saveProject('proef-2:', { ...eerst, files: { ...eerst.files, 'main.py': 'app = 2\n' } });
    const nieuw = (await projectUitLink(link, 'proef-2:'))?.project;
    expect(nieuw?.id).not.toBe(eerst.id);
    expect(await listProjects('proef-2:')).toHaveLength(2);
  });

  it('een link naar een script opent het script, naast het startbestand', async () => {
    const naarScript = maakProjectHash({
      naam: 'Een script als bezoeker: bezoeker.py',
      runnerId: 'fastapi',
      entry: 'main.py',
      files: { 'main.py': 'app = 1\n', 'bezoeker.py': 'import httpx\n' },
      open: 'bezoeker.py',
    });
    const uit = await projectUitLink(naarScript, 'proef-6:');
    expect(uit?.open).toBe('bezoeker.py');
    expect(uit?.project.entry).toBe('main.py');
    expect((await projectUitLink(link, 'proef-6:'))?.open).toBe('main.py');
  });

  it('zonder project in de link gebeurt er niets', async () => {
    expect(await projectUitLink('', 'proef-3:')).toBeNull();
    expect(await projectUitLink('#boeken', 'proef-3:')).toBeNull();
    expect(await listProjects('proef-3:')).toEqual([]);
  });
});

describe('wat een link van buiten mag', () => {
  it('opent alleen een FastAPI-project: een web-project zou meteen draaien', async () => {
    const web = maakProjectHash({
      naam: 'x',
      runnerId: 'web',
      entry: 'index.html',
      files: { 'index.html': '<p>' },
    });
    expect(await projectUitLink(web, 'proef-7:')).toBeNull();
    expect(await listProjects('proef-7:')).toEqual([]);
  });

  it('haalt een bibliotheek op die de link bij naam noemt', async () => {
    const metHtmx = maakProjectHash({
      naam: 'XSS',
      runnerId: 'fastapi',
      entry: 'main.py',
      files: { 'main.py': 'app = 1\n' },
      haal: { 'static/js/htmx.min.js': 'htmx' },
    });
    const gevraagd: string[] = [];
    const uit = await projectUitLink(metHtmx, 'proef-8:', 1, async (naam) => {
      gevraagd.push(naam);
      return '/* htmx */';
    });
    expect(gevraagd).toEqual(['htmx']);
    expect(uit?.project.files['static/js/htmx.min.js']).toBe('/* htmx */');
    // Dezelfde link nog eens: hetzelfde project, ook met het opgehaalde bestand.
    const weer = await projectUitLink(metHtmx, 'proef-8:', 2, async () => '/* htmx */');
    expect(weer?.project.id).toBe(uit?.project.id);
    // Lukt ophalen niet, dan komt het project er zonder dat bestand.
    const zonder = await projectUitLink(metHtmx, 'proef-9:', 1, async () => null);
    expect(zonder?.project.files['static/js/htmx.min.js']).toBeUndefined();
    // Een volgende klik waarbij het ophalen weer niet lukt: hetzelfde project,
    // geen (2). En lukt het wel, dan ook: het bestand ontbrak alleen.
    const nogEens = await projectUitLink(metHtmx, 'proef-8:', 3, async () => null);
    expect(nogEens?.project.id).toBe(uit?.project.id);
    expect(nogEens?.project.files['static/js/htmx.min.js']).toBe('/* htmx */');
    // Andersom: opgeslagen zonder (het ophalen lukte toen niet) en nu wel. Ook
    // dan hetzelfde project, met de bibliotheek erbij.
    const eerstZonder = await projectUitLink(metHtmx, 'proef-8b:', 1, async () => null);
    const nuMet = await projectUitLink(metHtmx, 'proef-8b:', 2, async () => '/* htmx */');
    expect(nuMet?.project.id).toBe(eerstZonder?.project.id);
    expect(nuMet?.project.files['static/js/htmx.min.js']).toBe('/* htmx */');
    expect(await listProjects('proef-8b:')).toHaveLength(1);
  });

  it('een HTML-pagina is geen bibliotheek', () => {
    // Een server die bij een onbekend adres de startpagina geeft, antwoordt 200.
    expect(alsBibliotheek('<!DOCTYPE html><html>…', 'text/html; charset=utf-8')).toBeNull();
    expect(alsBibliotheek('  <html>', null)).toBeNull();
    expect(alsBibliotheek('var htmx=1', 'application/javascript')).toBe('var htmx=1');
    expect(alsBibliotheek('(function(){})()', 'text/javascript')).toBe('(function(){})()');
  });

  it('een project dat de link opnieuw opent, komt bovenaan; een nieuw krijgt een nummer', async () => {
    const eerst = await projectUitLink(link, 'proef-10:', 1000);
    const weer = await projectUitLink(link, 'proef-10:', 2000);
    expect(weer?.project.updatedAt).toBe(2000);
    // Herladen opent het nieuwste project: dat is dit.
    expect((await listProjects('proef-10:'))[0].id).toBe(eerst?.project.id);
    if (!eerst) throw new Error('geen project');
    await saveProject('proef-10:', { ...eerst.project, files: { 'main.py': 'mijn werk\n' } });
    const nieuw = await projectUitLink(link, 'proef-10:', 3000);
    expect(nieuw?.project.name).toBe('Een formulier versturen (2)');
    // En weer dezelfde link: het nieuwe project, niet nog een.
    expect((await projectUitLink(link, 'proef-10:', 4000))?.project.id).toBe(nieuw?.project.id);
  });
});

describe('een tweede link in het open tabblad', () => {
  // Elke link opende een nieuw tabblad, en elk tabblad laadde Python en
  // FastAPI opnieuw. Nu komt een link in het tabblad van de editor; alleen het
  // #-deel verandert, en de editor opent het project zonder te herladen.
  const naar = (hash: string) => {
    window.location.hash = hash;
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  };

  it('bewaart eerst het open project, opent dan het project uit de link', async () => {
    const gebeurd: string[] = [];
    let geopend: { resolve: (naam: string) => void } | null = null;
    const klaar = new Promise<string>((resolve) => {
      geopend = { resolve };
    });
    const stop = luisterNaarLinks('proef-4:', {
      bewaar: async () => {
        gebeurd.push('bewaar');
      },
      open: ({ project: p }) => {
        gebeurd.push('open');
        geopend?.resolve(p.name);
      },
    });
    naar(link);
    expect(await klaar).toBe('Een formulier versturen');
    expect(gebeurd).toEqual(['bewaar', 'open']);
    // Het #-deel is weg: herladen opent het project, en maakt geen tweede.
    expect(window.location.hash).toBe('');
    expect(await listProjects('proef-4:')).toHaveLength(1);
    stop();
  });

  it('een gewoon anker of een gestopte luisteraar doet niets', async () => {
    const open = vi.fn();
    const bewaar = vi.fn(async () => {});
    const stop = luisterNaarLinks('proef-5:', { bewaar, open });
    naar('#boeken');
    stop();
    naar(link);
    await new Promise((r) => setTimeout(r, 20));
    expect(bewaar).not.toHaveBeenCalled();
    expect(open).not.toHaveBeenCalled();
    expect(await listProjects('proef-5:')).toEqual([]);
  });

  it('twee links vlak na elkaar: na elkaar, en alleen de laatste opent', async () => {
    const tweede = maakProjectHash({
      naam: 'Tweede',
      runnerId: 'fastapi',
      entry: 'main.py',
      files: { 'main.py': 'app = 2\n' },
    });
    const geopend: string[] = [];
    let klaar: () => void = () => {};
    const gedaan = new Promise<void>((r) => {
      klaar = r;
    });
    const stop = luisterNaarLinks('proef-11:', {
      bewaar: async () => {},
      open: ({ project }) => {
        geopend.push(project.name);
        klaar();
      },
    });
    naar(link);
    naar(link);
    naar(tweede);
    await gedaan;
    await new Promise((r) => setTimeout(r, 20));
    stop();
    expect(geopend).toEqual(['Tweede']);
    expect((await listProjects('proef-11:')).map((s) => s.name)).toEqual(['Tweede']);
  });
});
