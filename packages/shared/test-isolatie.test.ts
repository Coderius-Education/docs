import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import config, { MOET_APART, OOK_APART, testsZonderDom, tsApart } from '../../vitest.config';

// De meeste tests delen een proces en wat daar geladen is (project `gedeeld`
// in vitest.config.ts): de suite ging daarmee van 54 naar 33 s. Dat is alleen
// goed als een test het bestand na hem niet raakt. Wat dat wel kan, draait in
// een eigen omgeving (project `apart`). Deze test legt de verdeling vast.

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const bron = (pad: string) => readFileSync(join(ROOT, pad), 'utf8');

type Project = { test: { name: string; include: string[]; exclude: string[]; isolate?: boolean } };
const projecten = (config as { test: { projects: Project[] } }).test.projects;
const project = (naam: string) =>
  projecten.find((p) => p.test.name === naam)?.test as Project['test'];

describe('welke tests een proces delen', () => {
  const apart = tsApart();
  const alle = testsZonderDom();

  it('vindt elk testbestand dat git kent', () => {
    const inGit = execFileSync('git', ['ls-files', 'packages/**/*.test.ts', 'sites/**/*.test.ts'], {
      cwd: ROOT,
      encoding: 'utf8',
    })
      .split('\n')
      .filter((pad) => pad && existsSync(join(ROOT, pad)));
    expect(inGit.length).toBeGreaterThan(300);
    for (const pad of inGit) expect(alle, pad).toContain(pad);
  });

  it('een test die mockt, de klok vervangt of een DOM vraagt, draait apart', () => {
    expect(apart).toContain('packages/editor/src/vfs/store.test.ts');
    expect(apart).toContain('packages/shared/components/LesTabs/pasCode.test.ts');
    for (const pad of alle) {
      const moet = pad in OOK_APART || MOET_APART.test(bron(pad));
      expect(apart.includes(pad), pad).toBe(moet);
    }
  });

  // Draaide bijna alles apart, dan was de winst weg zonder dat iemand het zag.
  it('de meeste tests delen een proces', () => {
    expect(apart.length).toBeLessThan(alle.length / 5);
  });

  it('elke uitzondering met de hand bestaat en heeft een reden', () => {
    for (const [pad, reden] of Object.entries(OOK_APART)) {
      expect(existsSync(join(ROOT, pad)), pad).toBe(true);
      expect(reden.length, pad).toBeGreaterThan(20);
    }
  });

  it('gedeeld: alle *.test.ts behalve de aparte, zonder isolatie', () => {
    const gedeeld = project('gedeeld');
    expect(gedeeld.isolate).toBe(false);
    expect(gedeeld.include).toEqual(['{packages,sites}/**/*.test.ts']);
    for (const pad of apart) expect(gedeeld.exclude, pad).toContain(pad);
    expect(gedeeld.exclude).toContain('**/node_modules/**');
  });

  it('apart: elke componenttest en de aparte *.test.ts, met isolatie', () => {
    const los = project('apart');
    expect(los.isolate).toBeUndefined();
    expect(los.include).toEqual(['{packages,sites}/**/*.test.tsx', ...apart]);
    expect(los.exclude).toContain('**/node_modules/**');
  });

  it('samen draaien ze elke test één keer', () => {
    expect(projecten.map((p) => p.test.name)).toEqual(['gedeeld', 'apart']);
  });
});

// Wat de regel niet ziet: een test die een global of een pakket van buiten
// blijvend verandert zonder de hulp van vitest. De volgorde waarin bestanden
// een proces delen wisselt per run, dus zo'n test valt maar soms om. De
// nachtelijke run draait het gedeelde project daarom in één proces en in een
// willekeurige volgorde.
describe('de nachtelijke run zoekt tests die elkaar raken', () => {
  const workflow = bron('.github/workflows/build.yml');
  const stap =
    workflow.match(/\n {6}- name: Tests in een willekeurige volgorde[\s\S]*?(?=\n\n)/)?.[0] ?? '';

  it('draait het gedeelde project in één proces, in een volgorde die na te spelen is', () => {
    expect(stap).toContain(
      "if: steps.plan.outputs.test == 'true' && github.event_name == 'schedule'",
    );
    expect(stap).toMatch(
      /vitest run --project gedeeld --maxWorkers=1 --sequence\.shuffle\.files --sequence\.seed="\$volgorde"/,
    );
    expect(stap).toContain('echo "Volgorde: --sequence.seed=$volgorde"');
  });
});
