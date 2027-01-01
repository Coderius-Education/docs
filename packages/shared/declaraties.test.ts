import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative } from 'node:path';
import { describe, expect, it } from 'vitest';

// Naast een gewone .js staat soms een .d.ts die met de hand geschreven is.
// TypeScript leest dan alleen die, en legt hem nooit naast de code: een functie
// die erbij kwam bestond voor een importeur niet (`blokkenNodig` in
// wijzigingen.js), en een die weg is, leek er nog te zijn.
const require = createRequire(import.meta.url);

function declaraties(map: string): string[] {
  return readdirSync(map, { withFileTypes: true }).flatMap((item) => {
    const pad = join(map, item.name);
    if (item.name === 'node_modules') return [];
    if (item.isDirectory()) return declaraties(pad);
    return item.name.endsWith('.d.ts') && existsSync(pad.replace(/\.d\.ts$/, '.js')) ? [pad] : [];
  });
}

const WAARDE = /^export (?:declare )?(?:const|function|class) (\w+)/gm;

describe.each(declaraties(__dirname).map((pad) => [relative(__dirname, pad), pad]))(
  '%s',
  (_naam, pad) => {
    it('noemt precies wat de .js exporteert', () => {
      const genoemd = [...readFileSync(pad, 'utf8').matchAll(WAARDE)].map((m) => m[1]);
      const echt = Object.keys(require(pad.replace(/\.d\.ts$/, '.js')));
      expect([...new Set(genoemd)].sort()).toEqual(echt.sort());
    });
  },
);
