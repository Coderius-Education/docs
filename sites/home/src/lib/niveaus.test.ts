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
  heeftEigenLes,
  hoortBij,
  kleurVan,
  korteNaam,
  voorkennisVan,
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
        const verwacht: Record<string, { alleen: number; ook: number }> = {};
        for (const c of op) {
          const lessen = (Array.isArray(c.les) ? c.les : [c.les]).filter(
            (l: unknown) => typeof l === 'string',
          );
          const ids = new Set(
            lessen
              .filter((l: string) => l.startsWith('site:'))
              .map((l: string) => l.slice(5).split('/')[0]),
          );
          ids.delete(r.cursus.id);
          // Een les zonder site: is een les van de cursus zelf.
          const soort = lessen.some((l: string) => !l.startsWith('site:')) ? 'ook' : 'alleen';
          for (const id of ids) {
            verwacht[id as string] ??= { alleen: 0, ook: 0 };
            verwacht[id as string][soort]++;
          }
        }
        expect(
          Object.fromEntries(n.anderen.map((a) => [a.id, { alleen: a.alleen, ook: a.ook }])),
        ).toEqual(verwacht);
        for (const a of n.anderen) expect(a.aantal).toBe(a.alleen + a.ook);
        for (const a of n.anderen) {
          expect(a.url).toBe(SITES.find((s) => s.id === a.id)?.url.replace(/\/+$/, ''));
        }
      }
    }
  });

  it('telt elk leerdoel één keer: alleen in de cursus zelf, of (ook) elders', () => {
    // Een leerdoel dat naar twee andere cursussen wijst, telt bij elk van die
    // twee mee; de balk deelt naar verhouding (flex), dus hij blijft vol.
    for (const r of cursusNiveaus) {
      for (const n of r.niveaus) {
        expect(n.eigen + n.elders, `${r.cursus.id} niveau ${n.id}`).toBe(n.aantal);
        const som = n.anderen.reduce((t, a) => t + a.aantal, 0);
        expect(som).toBeGreaterThanOrEqual(n.elders);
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

  it('Webontwikkeling (HTML, CSS) hoort bij Fullstack niveau 1 en 2, als les ernaast', () => {
    // Twee leerdoelen van Fullstack wijzen ook naar de les in Webontwikkeling
    // waar het HTML- en CSS-deel geleerd wordt: CSS koppelen en een afbeelding.
    // Fullstack heeft er zelf ook een les voor, dus ze tellen als "ook in".
    // Links tussen pagina's en een formulier opslaan niet: die lessen in
    // Webontwikkeling gaan alleen over links naar andere sites en over een
    // formulier zonder versturen (een review vond het).
    const fullstack = cursusNiveaus.find((r) => r.cursus.id === 'fullstack');
    for (const id of ['1', '2']) {
      const n = fullstack?.niveaus.find((x) => x.id === id);
      expect(n?.anderen.find((a) => a.id === 'web')).toMatchObject({
        aantal: 2,
        alleen: 0,
        ook: 2,
      });
    }
    expect(hoortBij.web?.map(bijNaam)).toEqual(['Fullstack (FastAPI) niveau 1 en 2']);
  });

  it('Python hoort bij Fullstack niveau 1 en 2', () => {
    // Twee leerdoelen van Fullstack wijzen ook naar de les in de
    // Python-cursus: if else en een geneste dictionary. Een dictionary
    // aanpassen niet: Python 11a wijzigt op de plek zelf, en dat is precies
    // wat bij sqlitedict niet werkt (de Fullstack-les laat dat zien).
    const fullstack = cursusNiveaus.find((r) => r.cursus.id === 'fullstack');
    for (const id of ['1', '2']) {
      const n = fullstack?.niveaus.find((x) => x.id === id);
      expect(n?.anderen.find((a) => a.id === 'python')).toMatchObject({ aantal: 2, ook: 2 });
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

  it('Linux telt bij Fullstack niveau 3 als "alleen daar": Fullstack heeft geen eigen les', () => {
    const n3 = cursusNiveaus
      .find((r) => r.cursus.id === 'fullstack')
      ?.niveaus.find((n) => n.id === '3');
    const linux = n3?.anderen.find((a) => a.id === 'linux');
    expect(linux?.ook).toBe(0);
    expect(linux?.alleen).toBeGreaterThan(0);
  });

  it('herkent een eigen les: een doc-id of een site:-link naar de cursus zelf', () => {
    expect(heeftEigenLes({ les: 'FastAPI/paginas/links' }, 'fullstack')).toBe(true);
    expect(heeftEigenLes({ les: 'site:linux/docs/a' }, 'fullstack')).toBe(false);
    expect(heeftEigenLes({ les: ['site:python/docs/a', 'x/y'] }, 'play')).toBe(true);
    expect(heeftEigenLes({ les: ['site:play/docs/a'] }, 'play')).toBe(true);
    expect(heeftEigenLes({}, 'play')).toBe(false);
  });

  it('de voorkennis hangt af van het niveau: Webontwikkeling niveau 1 vraagt geen VS Code', () => {
    // Niveau 1 van Webontwikkeling maak je in de browser, in het oefenveld van
    // de lessen; voor niveau 2 werk je in VS Code voor web (werktIn met
    // niveaus in de registry). Fullstack vraagt VS Code voor Python bij elk niveau.
    const labels = (id: string, niveau: string) => {
      const r = cursusNiveaus.find((x) => x.cursus.id === id);
      return r ? voorkennisVan(r.cursus, niveau).map((v) => v.label) : null;
    };
    expect(labels('web', '1')).toEqual([]);
    expect(labels('web', '2')).toEqual(['VS Code voor web']);
    for (const n of ['1', '2', '3'])
      expect(labels('fullstack', n)).toEqual(['Python', 'Webontwikkeling', 'VS Code voor Python']);
  });

  it('een niveau in werktIn bestaat in de leerdoelen van die cursus', () => {
    for (const r of cursusNiveaus) {
      for (const w of r.cursus.werktIn) {
        for (const n of w.niveaus ?? [])
          expect(
            r.niveaus.map((x) => x.id),
            `${r.cursus.id}: ${w.label}`,
          ).toContain(n);
      }
    }
  });

  it('noemt de cursus zonder wat er tussen haakjes staat', () => {
    expect(korteNaam('Fullstack (FastAPI)')).toBe('Fullstack');
    expect(korteNaam('Coderius Play')).toBe('Coderius Play');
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
