// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { BEELDEN_ACCEPT, isOpname, isSchermafbeelding } from '../beelden';
import { MAX_VIDEO_FILE_SIZE } from '../readFiles';
import { BeeldenUitleg } from './BeeldenUitleg';

// De uitleg op de uploadpagina zegt wat de nakijker doet: elke naam die hij
// noemt, telt, elke soort video kan de leerling kiezen, en de grens is die
// van readFiles.ts. Eerst stond dit per cursus in de pagina, en zei Godot
// "begint met Screenshot" terwijl de regel een spatie erna eiste.

afterEach(cleanup);

function tekst(videoAltijd: boolean, extra: { terwijl?: string; venster?: string } = {}): string {
  const { container } = render(
    <BeeldenUitleg
      {...extra}
      wat="dat je spel draait"
      voorbeelden="het menu en een level"
      werk="je spel"
      bestand="main.py"
      kop="Beelden van het spel"
      plaatje="een plaatje van je spel"
      videoAltijd={videoAltijd}
    />,
  );
  return container.textContent ?? '';
}

describe('BeeldenUitleg', () => {
  it('elke naam die hij noemt, telt als schermafbeelding', () => {
    const t = tekst(true);
    const zin = /begint met (.*?) en daarna een spatie/.exec(t)?.[1] ?? '';
    const namen = zin.split(/, | of /);
    expect(namen).toEqual(['Schermafbeelding', 'Schermafdruk', 'Screenshot']);
    for (const naam of namen) {
      expect(isSchermafbeelding(`${naam} (1).png`), naam).toBe(true);
      // Zonder spatie niet: zo zegt de uitleg het ook.
      expect(isSchermafbeelding(`${naam}-menu.png`), naam).toBe(false);
      expect(isSchermafbeelding(`${naam}.png`), naam).toBe(false);
    }
    expect(isSchermafbeelding('mijn-werk/screenshots/x.png')).toBe(true);
    expect(t).toContain('een map screenshots');
  });

  it('noemt de soorten video die de nakijker leest, en de grens', () => {
    const t = tekst(true);
    for (const soort of ['MP4', 'MOV', 'WebM']) {
      expect(t).toContain(soort);
      expect(BEELDEN_ACCEPT).toContain(`.${soort.toLowerCase()}`);
    }
    expect(t).toContain(`hooguit ${MAX_VIDEO_FILE_SIZE / (1024 * 1024)} MB`);
  });

  it('zegt in play en web wanneer een video telt, en in Godot niet', () => {
    expect(tekst(true)).not.toContain('Schermopname');
    const t = tekst(false);
    expect(t).toContain('alleen als zijn naam begint met Schermopname en daarna een spatie');
    expect(isOpname('Schermopname 2026-11-25 101523.mp4')).toBe(true);
    expect(isOpname('filmpje.mp4')).toBe(false);
  });

  it('neemt op wat de cursus zegt: het venster van het spel, of het browservenster', () => {
    const spel = tekst(true);
    expect(spel).toContain('Maak ze terwijl je spel draait');
    // Het Knipprogramma laat bij opnemen een rechthoek slepen, geen venster kiezen.
    expect(spel).toContain('sleep een rechthoek om het venster van je spel');
    const site = tekst(false, {
      terwijl: 'je website open staat in de browser',
      venster: 'het browservenster met je website',
    });
    expect(site).toContain('Maak ze terwijl je website open staat in de browser');
    expect(site).toContain('sleep een rechthoek om het browservenster met je website');
  });

  it('zegt dat beelden niet hoeven, en wat de leerling daarna ziet', () => {
    const t = tekst(true);
    expect(t).toContain('Dat hoeft niet, tenzij je docent erom vraagt.');
    expect(t).toContain('Na het uploaden zie je ze onder Beelden van het spel');
    expect(t).toContain('de map met main.py');
  });
});
