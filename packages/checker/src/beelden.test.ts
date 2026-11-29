import { describe, expect, it } from 'vitest';
import { BEELDEN_ACCEPT, VIDEO_EXT, beeldSoort, isOpname, isSchermafbeelding } from './beelden';

// De gedeelde regel voor beelden van het werk (issue 239), voor elke nakijker.

describe('beelden — welk plaatje een schermafbeelding is', () => {
  it('telt de namen die het systeem geeft, en de map screenshots', () => {
    for (const pad of [
      'Schermafbeelding 2026-11-25 101523.png',
      'Schermafbeelding (1).png',
      'Schermafbeelding.png',
      'Screenshot 2026-11-25 at 10.15.23.png',
      'Screenshot_20261125-101523.png',
      'Schermafdruk van 2026-11-25 10-15-23.png',
      'mijn-werk/screenshots/menu.png',
      'Captures/Mijn game 25-11-2026 10_15_23.png',
      'Mijn game 2026-11-25 10_15_23.png',
    ]) {
      expect(isSchermafbeelding(pad), pad).toBe(true);
    }
  });

  it('laat een plaatje van het project zelf staan', () => {
    for (const pad of [
      'sprites/screenshot_knop.png',
      'assets/screenshots_bg.png',
      'img/ScreenshotButton.png',
      'Screenshot-level1.png',
      'logo.png',
    ]) {
      expect(isSchermafbeelding(pad), pad).toBe(false);
    }
  });
});

describe('beelden — welke video een opname is', () => {
  it('telt in Godot en robotica elke video (videoAltijd)', () => {
    expect(isOpname('IMG_0423.MOV', true)).toBe(true);
    expect(isOpname('intro.ogv', true)).toBe(false);
  });

  it('telt in play en web alleen in de map screenshots of met de naam van een opname', () => {
    // play.new_video en een <video> op een site: van het project zelf.
    expect(isOpname('assets/intro.mp4')).toBe(false);
    expect(isOpname('filmpje.webm')).toBe(false);
    for (const pad of [
      'screenshots/spel.mp4',
      'Schermopname 2026-11-25 om 10.15.23.mov',
      'Schermopname 2026-11-25 101523.mp4',
      'Screen Recording 2026-11-25 at 10.15.23.mov',
      'Captures/Mijn spel 2026-11-25 10-15-23.mp4',
    ]) {
      expect(isOpname(pad), pad).toBe(true);
    }
  });

  it('kiest de soort: opname, schermafbeelding of niets', () => {
    expect(beeldSoort('screenshots/a.png', { isPlaatje: true })).toBe('schermafbeelding');
    expect(beeldSoort('screenshots/a.mp4', { isPlaatje: false })).toBe('opname');
    expect(beeldSoort('sprites/a.png', { isPlaatje: true })).toBeNull();
    // Een plaatje dat de cursus niet als plaatje kent (een .svg in robotica).
    expect(beeldSoort('screenshots/a.svg', { isPlaatje: false })).toBeNull();
  });

  it('laat elke soort video kiezen die hij als opname telt', () => {
    for (const ext of BEELDEN_ACCEPT.split(',')) expect(VIDEO_EXT.test(`a${ext}`), ext).toBe(true);
  });
});
