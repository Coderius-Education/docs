// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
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

  it('de docent ziet de uitleg van de leerling niet', () => {
    sessionStorage.setItem(config.teacher.storageKey, '1');
    render(<CheckerInner config={config} variant="docent" voorUpload={<p>Dit telt niet mee</p>} />);
    expect(screen.queryByText('Dit telt niet mee')).toBeNull();
  });
});

// Ook de docentpagina past op één scherm: beoordelingen, project, vragen en
// opmerkingen stonden onder elkaar (1981 pixels na een upload). Nu is er één
// onderdeel tegelijk in beeld. De andere blijven in de DOM: de PDF bevat ze
// alle (.exporting in de opmaak), en wat de docent typte, blijft staan.
describe('de docentpagina op één scherm', () => {
  const knop = (naam: string) => screen.getByRole('button', { name: naam }) as HTMLButtonElement;
  const dicht = (el: Element) => el.closest('[data-dicht]') !== null;

  it('heeft zonder beoordeling alleen de lijst en het uploadvak', () => {
    sessionStorage.setItem(config.teacher.storageKey, '1');
    render(<CheckerInner config={config} variant="docent" />);
    expect(knop('Beoordelingen').getAttribute('aria-pressed')).toBe('true');
    for (const naam of ['Project', 'Vragen', 'Opmerkingen en PDF'])
      expect(knop(naam).disabled).toBe(true);
    expect(dicht(screen.getByRole('heading', { name: 'Nieuwe beoordeling' }))).toBe(false);
  });

  it('toont na een upload het project, en houdt de andere onderdelen in de DOM', async () => {
    sessionStorage.setItem(config.teacher.storageKey, '1');
    const { container } = render(<CheckerInner config={config} variant="docent" />);
    await upload(container);
    await waitFor(() => expect(knop('Project').getAttribute('aria-pressed')).toBe('true'));

    const overzicht = screen.getByRole('heading', { name: 'Projectoverzicht' });
    const opmerkingen = screen.getByLabelText('Opmerkingen voor de leerling');
    const nieuw = screen.getByRole('heading', { name: 'Nieuwe beoordeling' });
    expect([dicht(overzicht), dicht(opmerkingen), dicht(nieuw)]).toEqual([false, true, true]);
    // De naam en de code staan in de rij met onderdelen, bij elk onderdeel.
    expect(screen.getByLabelText('Leerling')).toBeTruthy();
    expect(knop('Code bekijken')).toBeTruthy();

    fireEvent.change(opmerkingen, { target: { value: 'Mooi werk' } });
    fireEvent.click(knop('Opmerkingen en PDF'));
    expect([dicht(overzicht), dicht(opmerkingen), dicht(nieuw)]).toEqual([true, false, true]);
    expect(knop('Opslaan als PDF')).toBeTruthy();

    fireEvent.click(knop('Beoordelingen'));
    expect([dicht(overzicht), dicht(opmerkingen), dicht(nieuw)]).toEqual([true, true, false]);
    // Terug naar de beoordeling die al open is: het project, met wat er stond.
    fireEvent.click(screen.getByRole('button', { name: /nu open/ }));
    expect(dicht(overzicht)).toBe(false);
    expect((opmerkingen as HTMLTextAreaElement).value).toBe('Mooi werk');
  });

  it('een nakijker van een cursus heeft geen onderdelen: daar staat alles onder elkaar', async () => {
    const gewoon = { ...config, compact: false };
    sessionStorage.setItem(gewoon.teacher.storageKey, '1');
    const { container } = render(<CheckerInner config={gewoon} variant="docent" />);
    await upload(container);
    expect(screen.queryByRole('button', { name: 'Opmerkingen en PDF' })).toBeNull();
    expect(container.querySelector('[data-onderdeel]')).toBeNull();
    expect(screen.getByLabelText('Opmerkingen voor de leerling')).toBeTruthy();
  });

  // In de opmaak. Een onderdeel dat dicht is, was eerst gewoon te zien: de
  // regel stond vóór het raster van zijn eigen vak, en verloor.
  it('een dicht onderdeel is weg op het scherm, en staat in de PDF', () => {
    const css = readFileSync(join(__dirname, 'styles.module.css'), 'utf8');
    // Wat voor het scherm geldt, staat vóór de regels van de PDF.
    const scherm = css.slice(0, css.indexOf('\n.exporting '));
    const dichtOp = scherm.indexOf('\n.paneelDicht {\n  display: none;\n}');
    expect(dichtOp).toBeGreaterThan(-1);
    for (const raster of ['.tweeVakken {', '.naastElkaar {'])
      expect(scherm.lastIndexOf(raster), raster).toBeLessThan(dichtOp);
    expect(css).toContain('.exporting .paneelDicht {\n  display: block;\n}');
    // Een vak dat op het scherm schuift, staat heel in de PDF.
    expect(css).toContain('.exporting .vak {\n  max-height: none;\n  overflow: visible;\n}');
  });
});
