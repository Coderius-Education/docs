import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { CURSUS_KLEUREN } from '@coderius/shared/huisstijl';
import { leesLeerdoelen } from '@coderius/shared/leerdoelen';
import { SITES, siteDir } from '@coderius/shared/sites';
import { describe, expect, it } from 'vitest';
import {
  andereCursussenVan,
  bijNaam,
  cursusNiveaus,
  hoortBij,
  kleurVan,
  zonderLeerdoelen,
} from './niveaus';

// Het overzicht van de niveaus (/docent/niveaus) leest src/leerdoelen.json van
// elke cursus. Een cursus die leerdoelen krijgt, hoort er vanzelf in te komen,
// met precies de niveaus uit zijn bestand en links naar de pagina's die de
// cursussite daarvan maakt (packages/shared/plugins/leerdoelen.js).

const require = createRequire(import.meta.url);
const { routes } = require('@coderius/shared/plugins/leerdoelen');

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const bestand = (id: string) => `${ROOT}${siteDir(id)}/src/leerdoelen.json`;
const metLeerdoelen = SITES.filter((s) => s.id !== 'ide' && existsSync(bestand(s.id))).map(
  (s) => s.id,
);

describe('het overzicht van de niveaus', () => {
  it('heeft elke cursus met leerdoelen, en de rest staat bij Nog zonder leerdoelen', () => {
    expect(metLeerdoelen.length).toBeGreaterThan(0);
    expect(cursusNiveaus.map((r) => r.cursus.id).sort()).toEqual([...metLeerdoelen].sort());
    expect(zonderLeerdoelen.map((c) => c.id)).not.toContain('ide');
    for (const c of zonderLeerdoelen) expect(metLeerdoelen).not.toContain(c.id);
  });

  it('heeft per cursus precies de niveaus uit zijn bestand, met de naam van de cursussite', () => {
    const namen = JSON.parse(
      readFileSync(`${ROOT}packages/shared/leerdoelen/niveaus.json`, 'utf8'),
    ) as { id: string; label: string }[];
    for (const r of cursusNiveaus) {
      const bron = JSON.parse(readFileSync(bestand(r.cursus.id), 'utf8'));
      expect(r.niveaus.map((n) => n.id)).toEqual(bron.niveaus);
      for (const n of r.niveaus) {
        expect(n.label).toBe(namen.find((x) => x.id === n.id)?.label);
      }
    }
  });

  it('telt de leerdoelen per niveau; een niveau met een tentamen heet tentamen', () => {
    const algoritmes = cursusNiveaus.find((r) => r.cursus.id === 'algorithms');
    const godot = cursusNiveaus.find((r) => r.cursus.id === 'godot');
    expect(algoritmes?.niveaus.find((n) => n.id === '2')?.tentamen).toBe(true);
    expect(algoritmes?.niveaus.find((n) => n.id === '1')?.tentamen).toBe(false);
    // Een concept met null op een niveau hoort daar niet bij.
    for (const r of cursusNiveaus) {
      const bron = JSON.parse(readFileSync(bestand(r.cursus.id), 'utf8'));
      for (const n of r.niveaus) {
        const verwacht = bron.concepten.filter((c: Record<string, unknown>) => c[n.id] != null);
        expect(n.aantal, `${r.cursus.id} niveau ${n.id}`).toBe(verwacht.length);
        expect(n.aantal).toBeGreaterThan(0);
      }
    }
    expect(godot?.niveaus.map((n) => n.id)).toEqual(['1', '3', '4']);
  });

  it('linkt alleen naar pagina’s die de cursussite maakt', () => {
    // De routes komen uit de plugin zelf. Eerst linkte de tab ook bij
    // Algoritmes naar Niveaus vergelijken, maar met niveau 2 als tentamen heeft
    // die cursus maar één project en geen vergelijking (cross-links vond het).
    for (const r of cursusNiveaus) {
      const site = SITES.find((s) => s.id === r.cursus.id);
      const url = site?.url.replace(/\/+$/, '') ?? '';
      const pad = new URL(url).pathname;
      const leerdoelen = leesLeerdoelen(JSON.parse(readFileSync(bestand(r.cursus.id), 'utf8')));
      const bestaat = new Set<string>(
        routes(`${pad}/`, leerdoelen).map(
          (x: { path: string }) => `${new URL(url).origin}${x.path}`,
        ),
      );
      const links = [r.overzicht, ...r.niveaus.map((n) => n.url), r.vergelijken].filter(
        (l): l is string => l !== null,
      );
      for (const l of links) expect(bestaat, `${r.cursus.id}: ${l}`).toContain(l);
      // En omgekeerd: is er een vergelijking, dan staat de link erbij.
      if ([...bestaat].some((b) => b.endsWith('/vergelijken')))
        expect(r.vergelijken).not.toBeNull();
    }
    expect(cursusNiveaus.find((r) => r.cursus.id === 'algorithms')?.vergelijken).toBeNull();
  });

  it('noemt per niveau de andere cursussen waar leerdoelen geleerd worden', () => {
    // Uit het veld les: een site:-link naar een andere cursus. Elk leerdoel telt
    // één keer per cursus, ook met twee lessen daar.
    for (const r of cursusNiveaus) {
      const bron = JSON.parse(readFileSync(bestand(r.cursus.id), 'utf8'));
      for (const n of r.niveaus) {
        const op = bron.concepten.filter((c: Record<string, unknown>) => c[n.id] != null);
        const verwacht: Record<string, number> = {};
        for (const c of op) {
          const lessen = (Array.isArray(c.les) ? c.les : [c.les]).filter(
            (l: unknown) => typeof l === 'string' && l.startsWith('site:'),
          );
          const ids = new Set(lessen.map((l: string) => l.slice(5).split('/')[0]));
          ids.delete(r.cursus.id);
          for (const id of ids) verwacht[id as string] = (verwacht[id as string] ?? 0) + 1;
        }
        expect(Object.fromEntries(n.anderen.map((a) => [a.id, a.aantal]))).toEqual(verwacht);
        for (const a of n.anderen) {
          expect(a.url).toBe(SITES.find((s) => s.id === a.id)?.url.replace(/\/+$/, ''));
        }
      }
    }
  });

  it('de balk van een niveau telt elk leerdoel één keer: eigen plus de andere cursussen', () => {
    // Elk deel van de balk is een aantal leerdoelen. Wijst een leerdoel naar
    // twee andere cursussen, dan telde het twee keer en was de balk langer dan
    // het niveau; dat komt nu niet voor, en deze test zegt het als het wel komt.
    for (const r of cursusNiveaus) {
      for (const n of r.niveaus) {
        const som = n.eigen + n.anderen.reduce((t, a) => t + a.aantal, 0);
        expect(som, `${r.cursus.id} niveau ${n.id}`).toBe(n.aantal);
      }
    }
    const godot = cursusNiveaus.find((r) => r.cursus.id === 'godot');
    for (const n of godot?.niveaus ?? []) expect(n.eigen).toBe(n.aantal);
  });

  it('kleurt een andere cursus met zijn eigen kleur uit de huisstijl, in licht en donker', () => {
    // De kleur hoort bij de cursus, niet bij de plek in de balk: Python is
    // overal blauw, ook waar het de tweede andere cursus is.
    for (const r of cursusNiveaus) {
      for (const n of r.niveaus) {
        for (const a of n.anderen) {
          expect(a.kleur).toEqual({
            licht: CURSUS_KLEUREN[a.id].licht.primary,
            donker: CURSUS_KLEUREN[a.id].donker.primary,
          });
        }
      }
    }
    expect(() => kleurVan('bestaat-niet')).toThrow();
  });

  it('Linux hoort bij Fullstack niveau 3, en staat bij de cursussen zonder eigen leerdoelen', () => {
    const fullstack = cursusNiveaus.find((r) => r.cursus.id === 'fullstack');
    const n3 = fullstack?.niveaus.find((n) => n.id === '3');
    expect(n3?.anderen.map((a) => a.id)).toEqual(['linux']);
    expect(n3?.anderen[0].aantal).toBeGreaterThan(0);
    expect(hoortBij.linux?.map(bijNaam)).toEqual(['Fullstack (FastAPI) niveau 3']);
    expect(zonderLeerdoelen.map((c) => c.id)).toContain('linux');
  });

  it('Webontwikkeling (HTML, CSS) hoort bij Fullstack niveau 1 en 2', () => {
    // Vier leerdoelen van Fullstack wijzen ook naar de les in Webontwikkeling
    // waar het HTML- en CSS-deel geleerd wordt: CSS koppelen, een afbeelding,
    // links tussen pagina's en een formulier.
    const fullstack = cursusNiveaus.find((r) => r.cursus.id === 'fullstack');
    for (const id of ['1', '2']) {
      const n = fullstack?.niveaus.find((x) => x.id === id);
      expect(n?.anderen.find((a) => a.id === 'web')?.aantal).toBe(4);
    }
    expect(hoortBij.web?.map(bijNaam)).toEqual(['Fullstack (FastAPI) niveau 1 en 2']);
  });

  it('Python hoort bij Fullstack niveau 1 en 2', () => {
    // Drie leerdoelen van Fullstack gaan over Python zelf (if else, een
    // geneste dictionary, een dictionary aanpassen) en wijzen ook naar de les
    // in de Python-cursus. Data opslaan met sqlitedict niet: dat gaat over
    // sqlitedict.
    const fullstack = cursusNiveaus.find((r) => r.cursus.id === 'fullstack');
    for (const id of ['1', '2']) {
      const n = fullstack?.niveaus.find((x) => x.id === id);
      expect(n?.anderen.find((a) => a.id === 'python')?.aantal).toBe(3);
    }
    expect(hoortBij.python?.map(bijNaam)).toContain('Fullstack (FastAPI) niveau 1 en 2');
  });

  it('hoortBij is het omgekeerde van de andere cursussen per niveau', () => {
    const heen = cursusNiveaus
      .flatMap((r) =>
        r.niveaus.flatMap((n) => n.anderen.map((a) => `${a.id}<${r.cursus.id}:${n.id}`)),
      )
      .sort();
    const terug = Object.entries(hoortBij)
      .flatMap(([id, lijst]) =>
        lijst.flatMap((h) => h.niveaus.map((n) => `${id}<${h.cursus.id}:${n.id}`)),
      )
      .sort();
    expect(terug).toEqual(heen);
  });

  it('een leerdoel uit de eigen cursus of zonder site:-link telt niet als andere cursus', () => {
    expect(andereCursussenVan({ les: 'terminal/mappen' }, 'linux')).toEqual([]);
    expect(andereCursussenVan({ les: 'site:linux/docs/a' }, 'linux')).toEqual([]);
    expect(
      andereCursussenVan({ les: ['site:python/docs/a', 'site:python/docs/b', 'x'] }, 'play'),
    ).toEqual(['python']);
    expect(andereCursussenVan({ les: null }, 'play')).toEqual([]);
  });

  it('noemt meer niveaus als een opsomming', () => {
    const robotica = cursusNiveaus.find((r) => r.cursus.id === 'robotica');
    const h = hoortBij.python?.find((x) => x.cursus.id === 'robotica');
    expect(h && bijNaam(h)).toBe(
      `${robotica?.cursus.label} niveau ${robotica?.niveaus
        .map((n) => n.id)
        .slice(0, -1)
        .join(', ')} en ${robotica?.niveaus.at(-1)?.id}`,
    );
  });
});
