import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// Wat er van de opmaak vastligt. Hoe hoog de editor op een scherm wordt, meet
// alleen een browser.

const css = readFileSync(join(__dirname, 'styles.module.css'), 'utf8').replace(
  /\/\*[\s\S]*?\*\//g,
  '',
);
const huisstijl = readFileSync(
  join(__dirname, '../../../../../../packages/shared/css/cursus/robotica.css'),
  'utf8',
);

/** De declaraties van een regel buiten een media query. */
function regel(selector: string): string {
  const los = css.replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
  const esc = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\})\\s*${esc}\\s*\\{([^}]*)\\}`).exec(los)?.[1] ?? '';
}

function helderheid(hex: string): number {
  const [r, g, b] = [1, 3, 5]
    .map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hoog, laag] = [helderheid(a), helderheid(b)].sort((x, y) => y - x);
  return (hoog + 0.05) / (laag + 0.05);
}

describe('de knoppen Run en Verbind bij aanwijzen', () => {
  it('houden hun eigen letterkleur: .btn:hover zette er de kleur van gewone tekst op', () => {
    expect(regel('.btnPrimary:hover:not(:disabled)')).toMatch(
      /[^-]color:\s*var\(--coderius-on-primary\)/,
    );
    expect(css.indexOf('.btnPrimary:hover')).toBeGreaterThan(css.indexOf('.btn:hover'));
  });

  it('zijn dan in licht en donker te lezen', () => {
    const alle = (naam: string) =>
      [...huisstijl.matchAll(new RegExp(`${naam}:\\s*(#[0-9a-f]{6})`, 'gi'))].map((m) => m[1]);
    const vlak = alle('--ifm-color-primary-dark');
    const letter = alle('--coderius-on-primary');
    expect(vlak).toHaveLength(2);
    vlak.forEach((kleur, i) => expect(contrast(kleur, letter[i])).toBeGreaterThanOrEqual(4.5));
  });
});

describe('de editor vult het scherm', () => {
  it('de pagina geeft de ruimte tot de footer aan de code, de shell en het palet', () => {
    expect(regel('.root')).toMatch(/flex:\s*1 0 auto/);
    expect(regel('.workArea')).toMatch(/flex:\s*1 0 \d+px/);
  });

  it('geen van de kolommen heeft op een breed scherm een vaste hoogte', () => {
    for (const vak of ['.editorWrap', '.repl', '.palet', '.fileList', '.voorbeeld']) {
      expect(regel(vak), vak).not.toBe('');
      expect(regel(vak), vak).not.toMatch(/(?:^|[\s;])height:\s*\d/);
    }
  });
});
