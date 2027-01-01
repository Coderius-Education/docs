import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { fullstackConfig } from './config';

// Beelden van het werk (issue 239): schermafbeeldingen en een opname, met de
// gedeelde regel van packages/checker/src/beelden.ts en de gedeelde uitleg
// (BeeldenUitleg). Hier alleen wat per cursus anders is.

const pagina = readFileSync(
  fileURLToPath(new URL('../pages/project-checken.mdx', import.meta.url)),
  'utf8',
);

describe('fullstackConfig — beelden van het werk', () => {
  it('telt een schermafbeelding en een opname, niet wat bij het project hoort', () => {
    expect(fullstackConfig.classify('screenshots/menu.png')).toBe('schermafbeelding');
    expect(fullstackConfig.classify('Schermafbeelding (1).png')).toBe('schermafbeelding');
    expect(fullstackConfig.classify('screenshots/spel.mp4')).toBe('opname');
    expect(fullstackConfig.classify('Schermopname 2026-11-25 om 10.15.23.mov')).toBe('opname');
    // Een plaatje of video van het project zelf blijft wat het was.
    expect(fullstackConfig.classify('static/logo.png')).toBe('image');
    expect(fullstackConfig.classify('static/intro.mp4')).toBe('other');
    expect(fullstackConfig.classify('static/screenshot.png')).toBe('image');
    expect(fullstackConfig.classify('gastenboek/static/screenshots/a.png')).toBe('image');
  });

  it('leest beelden in, toont ze ook aan de leerling, en laat video kiezen', () => {
    expect(fullstackConfig.beeldKinds ?? fullstackConfig.imageKinds).toEqual(['schermafbeelding']);
    expect(fullstackConfig.videoKinds).toEqual(['opname']);
    expect(fullstackConfig.beeldenVoorLeerling).toBe(true);
    for (const ext of ['.mp4', '.mov', '.webm', '.m4v']) {
      expect(fullstackConfig.accept.split(','), ext).toContain(ext);
    }
  });

  it('de pagina gebruikt de gedeelde uitleg, met de koppen die de strip noemt', () => {
    expect(pagina).toContain('## Beelden van je site');
    expect(fullstackConfig.beeldenLeeg?.leerling).toContain('Beelden van je site');
    expect(pagina).toMatch(/<BeeldenUitleg[\s\S]*kop="Beelden van de site"/);
    expect(fullstackConfig.beeldenTitel).toBe('Beelden van de site');
    // Hier kan een video bij het project horen: de uitleg zegt wanneer hij telt.
    expect(pagina).not.toMatch(/<BeeldenUitleg[^/]*videoAltijd/);
    // De site draait in de browser, niet in een eigen venster.
    expect(pagina).toMatch(/venster="het browservenster met je site"/);
  });

  it('de uitleg staat onder de nakijker: wie alleen uploadt, scrolt er niet langs', () => {
    const nakijker = pagina.indexOf('<Checker ');
    const beelden = pagina.indexOf('## Beelden van je site');
    expect(nakijker).toBeLessThan(beelden);
    // en vóór Je server controleren, dat over iets anders gaat.
    expect(beelden).toBeLessThan(pagina.indexOf('## Je server controleren'));
  });
});
