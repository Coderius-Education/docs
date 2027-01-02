import { createRequire } from 'node:module';
import type * as monacoNs from 'monaco-editor';
import { describe, expect, it } from 'vitest';
import { defineCoderiusThemes } from './themes';

// De regelnummers van de Online Editor stonden in licht op 3,1:1 en in donker
// op 3,7:1, en attributen en de doctype in HTML (rood en grijs van `vs`) op
// 4,0:1. Elke kleur die hier staat, haalt 4,5:1, ook op de regel met de cursor.

const { contrast } = createRequire(import.meta.url)('../../../shared/huisstijl/kleur') as {
  contrast: (a: string, b: string) => number;
};

const themas: Record<string, monacoNs.editor.IStandaloneThemeData> = {};
defineCoderiusThemes({
  editor: {
    defineTheme: (naam: string, data: monacoNs.editor.IStandaloneThemeData) => {
      themas[naam] = data;
    },
  },
} as unknown as typeof monacoNs);

describe('de kleuren van de Online Editor', () => {
  it.each(['coderius-light', 'coderius-dark'])('%s: regelnummers en code halen 4,5:1', (naam) => {
    const { colors, rules } = themas[naam];
    const gronden = [colors['editor.background'], colors['editor.lineHighlightBackground']];
    const kleuren = [
      colors['editorLineNumber.foreground'],
      ...rules.map((r) => `#${r.foreground}`),
    ];
    expect(kleuren.length).toBeGreaterThan(2);
    for (const kleur of kleuren)
      for (const grond of gronden)
        expect(contrast(kleur, grond), `${kleur} op ${grond}`).toBeGreaterThanOrEqual(4.5);
  });

  it('de soorten die in vs en vs-dark te zwak zijn, hebben een eigen kleur', () => {
    const soorten = (naam: string) => themas[naam].rules.map((r) => r.token);
    expect(soorten('coderius-light')).toEqual(
      expect.arrayContaining(['attribute.name', 'metatag.html']),
    );
    expect(soorten('coderius-dark')).toEqual(expect.arrayContaining(['comment', 'metatag.html']));
  });
});
