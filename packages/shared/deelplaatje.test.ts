import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { alleSiteMappen } from '@coderius/shared/sites';
import { describe, expect, it } from 'vitest';

// Het plaatje dat WhatsApp of Teams toont als iemand een link deelt. Tot
// januari 2027 stond in de config van zeven cursussen het standaardplaatje van
// Docusaurus, een dinosaurus met "Build optimized websites"; bij web en
// fullstack bestond dat bestand niet eens. Embedded gaf een svg op, die geen
// van die programma's toont, en dat van onderzoek noemde het oude adres.

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const { DEELPLAATJE } = require('./huisstijl');
const { deelplaatjeSvg, sha256, BREEDTE, HOOGTE } = require('./huisstijl/deelplaatje');
const { createConfig } = require('./config');
const LIJST: Record<string, { svg: string; png: string }> = JSON.parse(
  readFileSync(new URL('./huisstijl/deelplaatjes.json', import.meta.url), 'utf8'),
);
const sites = alleSiteMappen();

describe('het deelplaatje', () => {
  it.each(sites.map((s) => [s.id, s.dir]))(
    '%s heeft een png die bij de huisstijl past',
    (id, dir) => {
      const pad = join(ROOT, dir, 'static', DEELPLAATJE);
      const maak = 'draai node scripts/genereer-deelplaatjes.mjs';
      expect(existsSync(pad), maak).toBe(true);
      const png = readFileSync(pad);
      // De maten staan in het eerste blok van een png (IHDR).
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([BREEDTE, HOOGTE]);
      expect(LIJST[id]?.png, maak).toBe(sha256(png));
      expect(LIJST[id]?.svg, maak).toBe(sha256(deelplaatjeSvg(id)));
    },
  );

  it('noemt de cursus, ook met een & in de naam', () => {
    expect(deelplaatjeSvg('editor')).toContain('<title>Coderius VS Code &amp; Git</title>');
    expect(deelplaatjeSvg('home')).toContain('<title>Coderius</title>');
    expect(() => deelplaatjeSvg('bestaat-niet')).toThrow('Geen huisstijl');
  });

  it('createConfig zet het, en een eigen plaatje van docs-management blijft staan', () => {
    const maak = (themeConfig: object) =>
      createConfig({ siteId: 'python', title: 'Python', presets: [], themeConfig }).themeConfig;
    expect(maak({}).image).toBe(DEELPLAATJE);
    expect(maak({ image: 'img/eigen.png' }).image).toBe('img/eigen.png');
  });

  it('geen site zet er met de hand een', () => {
    for (const { id, dir } of sites) {
      const config = join(ROOT, dir, 'docusaurus.config.ts');
      if (!existsSync(config)) continue;
      expect(readFileSync(config, 'utf8'), id).not.toMatch(/^\s*image:/m);
    }
  });

  it('elke gedeelde pagina van de homepage heeft het, met een volledig adres', () => {
    const src = join(ROOT, 'sites/home/src');
    const deel = readFileSync(join(src, 'lib/components/Deelplaatje.svelte'), 'utf8');
    expect(deel).toContain(`{HOME.url}/${DEELPLAATJE}`);
    const paginas = readdirSync(join(src, 'routes'), { recursive: true, encoding: 'utf8' })
      .filter((p) => p.endsWith('+page.svelte'))
      // De pagina van een klas staat niet in de build: wie de link deelt, krijgt 404.html.
      .filter((p) => !p.startsWith('klas'));
    expect(paginas.length).toBeGreaterThan(4);
    for (const p of paginas)
      expect(readFileSync(join(src, 'routes', p), 'utf8'), p).toMatch(/<(Deelplaatje|VakPagina)\b/);
    expect(readFileSync(join(src, 'lib/components/vakpagina/VakPagina.svelte'), 'utf8')).toContain(
      '<Deelplaatje ',
    );
  });
});
