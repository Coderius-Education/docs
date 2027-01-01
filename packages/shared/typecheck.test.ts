import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { alleSiteMappen } from './sites.js';

// Gewone JavaScript werd tot januari 2027 nergens op types gecontroleerd:
// twintigduizend regels, waaronder de planner van CI en de stap die een les in
// tabbladen verdeelt. Een package of site met .js in src heeft daarom een
// tsconfig.js.json, en zijn `typecheck` draait die ook.
const ROOT = join(__dirname, '..', '..');
const BUITEN = new Set(['node_modules', 'static', 'build', '.docusaurus', '__fixtures__']);

function heeftJs(map: string): boolean {
  if (!existsSync(map)) return false;
  return readdirSync(map, { withFileTypes: true }).some((item) =>
    item.isDirectory()
      ? !BUITEN.has(item.name) && heeftJs(join(map, item.name))
      : /\.(?:js|jsx|mjs)$/.test(item.name),
  );
}

const mappen = [
  ...readdirSync(join(ROOT, 'packages')).map((naam) => `packages/${naam}`),
  ...alleSiteMappen().map(({ dir }) => dir),
];
// packages/shared heeft zijn .js in de map zelf, de rest in src.
const metJs = mappen.filter((dir) => dir === 'packages/shared' || heeftJs(join(ROOT, dir, 'src')));
const scriptsVan = (dir: string): Record<string, string> =>
  JSON.parse(readFileSync(join(ROOT, dir, 'package.json'), 'utf8')).scripts ?? {};

describe('de gewone JavaScript gaat langs TypeScript', () => {
  it('er zijn packages en sites met gewone JavaScript', () => {
    expect(metJs).toContain('packages/shared');
    expect(metJs).toContain('sites/informatica/linux');
  });

  it.each(metJs)('%s', (dir) => {
    const config = join(ROOT, dir, 'tsconfig.js.json');
    expect(existsSync(config), `${dir} heeft .js, maar geen tsconfig.js.json`).toBe(true);
    expect(readFileSync(config, 'utf8')).toContain('tsconfig.javascript.json');
    expect(scriptsVan(dir).typecheck).toContain('tsc -p tsconfig.js.json');
  });

  it('en de losse scripts ook, in CI bij elke run van de job checks', () => {
    expect(scriptsVan('.').typecheck).toContain('pnpm typecheck:scripts');
    const workflow = readFileSync(join(ROOT, '.github/workflows/build.yml'), 'utf8');
    const stap = workflow.split('- name: Typecheck')[1].split(/\n {2}\w/)[0];
    expect(dirname(scriptsVan('.')['typecheck:scripts'].split('-p ')[1])).toBe('scripts');
    expect(stap).toContain('pnpm typecheck\n');
    expect(stap).toContain('pnpm typecheck:scripts\n');
  });
});
