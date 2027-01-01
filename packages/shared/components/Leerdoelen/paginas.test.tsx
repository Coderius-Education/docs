// @vitest-environment jsdom
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, render, screen, within } from '@testing-library/react';
import type { ComponentType } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  BLOOM,
  type Leerdoelen,
  cijferTekst,
  cijferVoor,
  leesLeerdoelen,
  onderwerpenOpNiveau,
} from '../../leerdoelen';
import { zetCursus } from '../../nep-docusaurus/context';
import { SITES, siteDir } from '../../sites';
import LeerdoelenPagina from './LeerdoelenPagina';
import NiveauPagina from './NiveauPagina';
import VergelijkPagina from './VergelijkPagina';

// Elke pagina met leerdoelen van elke cursus, met het echte bestand en de
// routes van de plugin. Een cursus die als eerste iets nieuws doet (een
// tentamen, projecten om uit te kiezen), liet eerder een pagina zien die bij
// een andere cursus niet klopte; de build ziet alleen of een pagina omvalt.

const plugin = require('../../plugins/leerdoelen.js') as {
  koppelLessen(l: Leerdoelen, docs: unknown[]): Leerdoelen;
  routes(
    basis: string,
    l: Leerdoelen,
  ): { path: string; component: string; props: { leerdoelen: Leerdoelen; niveau?: string } }[];
};

vi.mock('@docusaurus/Link', () => import('../../nep-docusaurus/Link'));
afterEach(cleanup);

const ROOT = join(__dirname, '../../../..');
const PAGINAS: Record<string, ComponentType<never>> = {
  LeerdoelenPagina,
  NiveauPagina,
  VergelijkPagina,
};

const cursussen = SITES.map((s) => ({ id: s.id, dir: join(ROOT, siteDir(s.id)) })).filter(
  ({ dir }) => existsSync(join(dir, 'src/leerdoelen.json')),
);

/** De lessen die het bestand noemt, en voor het tentamen ook wat er in hun map staat. */
function docsVan(l: Leerdoelen, dir: string) {
  const docs = new Map<string, { id: string; title: string; permalink: string }>();
  const erbij = (les: string) => {
    const m = /^([\w-]+):(.+)$/.exec(les);
    if (m?.[1] === 'site') return;
    const id = m ? m[2] : les;
    docs.set(les, { id, title: `Les ${id}`, permalink: `/les/${les}`, instantie: m?.[1] } as never);
  };
  if (l.tentamen)
    for (const f of readdirSync(join(dir, 'docs'), { recursive: true, encoding: 'utf8' }))
      if (/\.mdx?$/.test(f)) erbij(f.replace(/\.mdx?$/, '').replaceAll('\\', '/'));
  for (const c of l.concepten) for (const { id } of c.lessen ?? []) erbij(id);
  for (const { id } of Object.values(l.projecten?.start ?? {})) erbij(id);
  if (l.projecten?.route) erbij(l.projecten.route.id);
  return [...docs.values()];
}

describe.each(cursussen)('de leerdoelen van $id', ({ id, dir }) => {
  const kaal = leesLeerdoelen(JSON.parse(readFileSync(join(dir, 'src/leerdoelen.json'), 'utf8')));
  const leerdoelen = plugin.koppelLessen(kaal, docsVan(kaal, dir));
  const routes = plugin.routes('/', leerdoelen);
  const adressen = new Set(routes.map((r) => r.path));

  it.each(routes.map((r) => [r.path, r] as const))('%s', (_pad, { component, props }) => {
    zetCursus(id);
    const Pagina = PAGINAS[component.split('/').at(-1) as string] as ComponentType<typeof props>;
    const { container } = render(<Pagina {...props} />);

    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    // Niets dat de code liet vallen.
    expect(container.textContent).not.toMatch(/undefined|null|NaN|\[object|\$[A-Z]/);

    // Elk adres binnen de leerdoelen is een route, elk anker staat er.
    const ids = Array.from(container.querySelectorAll('[id]')).map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const a of Array.from(container.querySelectorAll('a'))) {
      const href = a.getAttribute('href') ?? '';
      expect(a.textContent, href).not.toBe('');
      if (href.startsWith('/leerdoelen')) expect(adressen, href).toContain(href.split('#')[0]);
      if (href.startsWith('#')) expect(ids, href).toContain(href.slice(1));
    }

    // Een kop slaat geen niveau over: een schermlezer springt langs de koppen.
    const koppen = Array.from(container.querySelectorAll('h1,h2,h3,h4')).map((k) =>
      Number(k.tagName[1]),
    );
    koppen.forEach((k, i) => {
      if (i > 0)
        expect(k, `kop ${i + 1} van ${koppen.join('')}`).toBeLessThanOrEqual(koppen[i - 1] + 1);
    });

    // Een pagina van een niveau heeft elk concept van dat niveau.
    if (props.niveau)
      for (const { concepten } of onderwerpenOpNiveau(leerdoelen, props.niveau))
        for (const c of concepten) expect(container.textContent).toContain(c.concept);
  });
});

describe('de uitleg van het cijfer', () => {
  it('toont in de tabel het cijfer dat de nakijker ook geeft', () => {
    const l = leesLeerdoelen({
      niveaus: ['1'],
      onderwerpen: [{ id: 'py', label: 'Python' }],
      concepten: [{ id: 'a', onderwerp: 'py', concept: 'een lijst', 1: 'basis' }],
    });
    zetCursus('python');
    render(<LeerdoelenPagina leerdoelen={l} />);
    const tabel = screen.getAllByRole('table').at(-1) as HTMLElement;
    for (const d of BLOOM.denkvaardigheden) {
      const rij = within(tabel).getByRole('row', { name: new RegExp(`^${d.label}`) });
      expect(
        within(rij)
          .getAllByRole('cell')
          .map((c) => c.textContent),
      ).toEqual(
        (['niet-aan-basis', 'basis', 'gevorderd'] as const).map((m) =>
          cijferTekst(cijferVoor(d.id, m)),
        ),
      );
    }
  });
});
