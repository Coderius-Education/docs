import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { webConfig } from './config';

// Beelden van het werk (issue 239): schermafbeeldingen en een opname, met de
// gedeelde regel van packages/checker/src/beelden.ts en de gedeelde uitleg
// (BeeldenUitleg). Hier alleen wat per cursus anders is.

const pagina = readFileSync(
  fileURLToPath(new URL('../pages/website-checken.mdx', import.meta.url)),
  'utf8',
);

describe('webConfig — beelden van het werk', () => {
  it('telt een schermafbeelding en een opname, niet wat bij het project hoort', () => {
    expect(webConfig.classify('screenshots/menu.png')).toBe('schermafbeelding');
    expect(webConfig.classify('Schermafbeelding (1).png')).toBe('schermafbeelding');
    expect(webConfig.classify('screenshots/spel.mp4')).toBe('opname');
    expect(webConfig.classify('Schermopname 2026-11-25 om 10.15.23.mov')).toBe('opname');
    // Een plaatje of video van het project zelf blijft wat het was.
    expect(webConfig.classify('img/logo.png')).toBe('image');
    expect(webConfig.classify('filmpje.mp4')).toBe('other');
    expect(webConfig.classify('mijn-site/img/screenshots/project1.png')).toBe('image');
    expect(webConfig.classify('screenshot.png')).toBe('image');
  });

  it('leest beelden in, toont ze ook aan de leerling, en laat video kiezen', () => {
    // De plaatjes van de site gaan mee naar de online editor (imageKinds); de
    // strip toont alleen de beelden (beeldKinds). Zonder 'image' stond de site
    // zonder plaatjes in de editor, en geen test merkte het.
    expect(webConfig.imageKinds).toEqual(['image', 'schermafbeelding']);
    expect(webConfig.beeldKinds).toEqual(['schermafbeelding']);
    expect(webConfig.videoKinds).toEqual(['opname']);
    expect(webConfig.beeldenVoorLeerling).toBe(true);
    for (const ext of ['.mp4', '.mov', '.webm', '.m4v']) {
      expect(webConfig.accept.split(','), ext).toContain(ext);
    }
  });

  it('de pagina gebruikt de gedeelde uitleg, met de koppen die de strip noemt', () => {
    expect(pagina).toContain('## Beelden van je website');
    expect(webConfig.beeldenLeeg?.leerling).toContain('Beelden van je website');
    expect(pagina).toMatch(/<BeeldenUitleg[\s\S]*kop="Beelden van de website"/);
    expect(webConfig.beeldenTitel).toBe('Beelden van de website');
    // Hier kan een video bij het project horen: de uitleg zegt wanneer hij telt.
    expect(pagina).not.toMatch(/<BeeldenUitleg[^/]*videoAltijd/);
    // De site draait in de browser: daar neemt de leerling hem op.
    expect(pagina).toMatch(/venster="het browservenster met je website"/);
  });

  it('de uitleg staat onder de nakijker: wie alleen uploadt, scrolt er niet langs', () => {
    expect(pagina.indexOf('<Checker ')).toBeLessThan(pagina.indexOf('## Beelden van je website'));
  });
});
