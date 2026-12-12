import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Het venster Letters en sneltoetsen. Of het past, ziet alleen een browser;
// hier staan de regels.

const css = readFileSync(new URL('./styles.module.css', import.meta.url), 'utf8');

describe('de opmaak van het venster', () => {
  it('op een telefoon staan de toetsen boven hun uitleg', () => {
    // Naast elkaar bleef er op 390 pixels voor de uitleg een woord per regel
    // over, en viel de rest buiten het venster.
    const telefoon = css.split('@media (max-width: 600px)')[1] ?? '';
    expect(telefoon).toMatch(/\.tabel td \{\s*display: block/);
    expect(css.split('\n.tabel th {')[1]?.split('}')[0]).not.toContain('nowrap');
    expect(css.split('\n.combinatie {')[1]?.split('}')[0]).toContain('white-space: nowrap');
  });
});
