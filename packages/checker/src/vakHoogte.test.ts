import { describe, expect, it } from 'vitest';
import { KLEINSTE_VAK, vakHoogte } from './vakHoogte';

describe('vakHoogte', () => {
  it('geeft het vak wat er op het scherm over is, tot de footer', () => {
    // 1280×720: het rapport begint op 300 pixels, de footer is 47 hoog.
    expect(vakHoogte({ venster: 720, boven: 300, footer: 47 })).toBe(337);
    // Een hoger scherm geeft een hoger vak: daar hoeft niets te schuiven.
    expect(vakHoogte({ venster: 1080, boven: 300, footer: 47 })).toBe(697);
  });

  it('wordt nooit lager dan de ondergrens', () => {
    // Een laag venster: de pagina schuift dan liever dan dat het vak twee
    // regels laat zien.
    expect(vakHoogte({ venster: 480, boven: 300, footer: 47 })).toBe(KLEINSTE_VAK);
  });
});
