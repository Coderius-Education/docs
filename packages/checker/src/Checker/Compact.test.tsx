// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { algemeneConfig } from '../algemeen';
import { CheckerInner } from './CheckerInner';

// De leerlingpagina van de algemene nakijker past op één scherm
// (config.compact): de uitleg staat er tot de upload, daarna is het uploadvak
// één regel en staan het overzicht en de beelden naast elkaar. Of het echt
// past, meet alleen een browser; hier ligt vast wat er wanneer staat.

const config = algemeneConfig({ storageKey: 'coderius:test:compact', naam: 'Test' });

afterEach(cleanup);

async function upload(container: HTMLElement) {
  const veld = container.querySelector('input[type=file]:not([webkitdirectory])');
  const inhoud = '# begin\nprint("hoi")\n';
  const bestand = new File([inhoud], 'main.py', { type: 'text/x-python' });
  // De File van jsdom kent arrayBuffer niet; een browser wel.
  Object.defineProperty(bestand, 'arrayBuffer', {
    value: async () => new TextEncoder().encode(inhoud).buffer,
  });
  fireEvent.change(veld as Element, { target: { files: [bestand] } });
  await screen.findByRole('heading', { name: 'Projectoverzicht' });
}

describe('de leerlingpagina op één scherm', () => {
  it('toont de uitleg tot er iets is geüpload, en daarna het rapport', async () => {
    const { container } = render(
      <CheckerInner config={config} variant="leerling" voorUpload={<p>Dit telt niet mee</p>} />,
    );
    expect(screen.getByText('Dit telt niet mee')).toBeTruthy();
    expect(screen.getByText(/Sleep hier je projectmap/)).toBeTruthy();

    await upload(container);
    // De uitleg maakt plaats voor het rapport: samen passen ze niet.
    expect(screen.queryByText('Dit telt niet mee')).toBeNull();
    // Het uploadvak is één regel, en heeft zijn twee knoppen nog.
    expect(screen.getByText(/Een ander project\?/)).toBeTruthy();
    expect(screen.queryByText(/Sleep hier je projectmap/)).toBeNull();
    expect(screen.getByRole('button', { name: 'Kies een map' })).toBeTruthy();
    expect(
      screen.getByText(/1 bestand\. 1 regel code in Python, en 1 regel commentaar\./),
    ).toBeTruthy();
  });

  it('zegt bij een project zonder beelden zelf wat de leerling doet', async () => {
    // De uitleg over de map screenshots is na de upload weg; de zin wijst
    // daarom niet naar een kop op de pagina.
    const { container } = render(<CheckerInner config={config} variant="leerling" />);
    await upload(container);
    const zin = screen.getByText(/geen schermafbeeldingen of video meegestuurd/);
    expect(zin.textContent).toMatch(/map screenshots in je projectmap/);
    expect(zin.textContent).not.toMatch(/op deze pagina/);
  });

  it('de docent houdt het grote uploadvak: daar past het rapport toch niet op een scherm', () => {
    sessionStorage.setItem(config.teacher.storageKey, '1');
    render(<CheckerInner config={config} variant="docent" voorUpload={<p>Dit telt niet mee</p>} />);
    expect(screen.queryByText('Dit telt niet mee')).toBeNull();
  });
});
