import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { playConfig } from './config';

// Beelden van het werk (issue 239): schermafbeeldingen en een opname, met de
// gedeelde regel van packages/checker/src/beelden.ts en de gedeelde uitleg
// (BeeldenUitleg). Hier alleen wat per cursus anders is.

const pagina = readFileSync(
  fileURLToPath(new URL('../pages/spel-checken.mdx', import.meta.url)),
  'utf8',
);

describe('playConfig — beelden van het werk', () => {
  it('telt een schermafbeelding en een opname, niet wat bij het project hoort', () => {
    expect(playConfig.classify('screenshots/menu.png')).toBe('schermafbeelding');
    expect(playConfig.classify('Schermafbeelding (1).png')).toBe('schermafbeelding');
    expect(playConfig.classify('screenshots/spel.mp4')).toBe('opname');
    expect(playConfig.classify('Schermopname 2026-11-25 om 10.15.23.mov')).toBe('opname');
    // Een plaatje of video van het project zelf blijft wat het was.
    expect(playConfig.classify('sprites/speler.png')).toBe('image');
    expect(playConfig.classify('intro.mp4')).toBe('video');
    // Een sprite met het woord in zijn naam (play.new_image(image='screenshot.png')).
    expect(playConfig.classify('screenshot.png')).toBe('image');
    expect(playConfig.classify('mijn-spel/assets/screenshots/level.png')).toBe('image');
  });

  it('leest beelden in, toont ze ook aan de leerling, en laat video kiezen', () => {
    expect(playConfig.beeldKinds ?? playConfig.imageKinds).toEqual(['schermafbeelding']);
    expect(playConfig.videoKinds).toEqual(['opname']);
    expect(playConfig.beeldenVoorLeerling).toBe(true);
    for (const ext of ['.mp4', '.mov', '.webm', '.m4v']) {
      expect(playConfig.accept.split(','), ext).toContain(ext);
    }
  });

  it('de pagina gebruikt de gedeelde uitleg, met de koppen die de strip noemt', () => {
    expect(pagina).toContain('## Beelden van je spel');
    expect(playConfig.beeldenLeeg?.leerling).toContain('Beelden van je spel');
    expect(pagina).toMatch(/<BeeldenUitleg[\s\S]*kop="Beelden van het spel"/);
    expect(playConfig.beeldenTitel).toBe('Beelden van het spel');
    // Hier kan een video bij het project horen: de uitleg zegt wanneer hij telt.
    expect(pagina).not.toMatch(/<BeeldenUitleg[^/]*videoAltijd/);
  });

  it('de uitleg staat onder de nakijker: wie alleen uploadt, scrolt er niet langs', () => {
    expect(pagina.indexOf('<Checker ')).toBeLessThan(pagina.indexOf('## Beelden van je spel'));
  });
});
