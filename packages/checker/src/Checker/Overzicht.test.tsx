// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { algemeneConfig } from '../algemeen';
import { analyze } from '../matchConcepts';
import { maakOverzicht } from '../overzicht';
import type { ProjectFiles } from '../types';
import { Overzicht } from './Overzicht';
import { ReportView } from './ReportView';
import { Vragen } from './Vragen';

const config = algemeneConfig({
  storageKey: 'coderius:test:overzicht-weergave',
  naam: 'Test',
  beeldenKop: 'Beelden van je project',
});

const files: ProjectFiles = Object.fromEntries(
  (
    [
      ['main.cpp', '// start\nint main() {\n  return 0;\n}\n'],
      ['robot.blend', null],
    ] as const
  ).map(([path, content]) => [
    path,
    { path, kind: config.classify(path), content, sizeBytes: 1500, tooLarge: false },
  ]),
);

afterEach(cleanup);

describe('Overzicht', () => {
  it('toont per soort de bestanden, de regels en het commentaar', () => {
    render(<Overzicht overzicht={maakOverzicht(files, config)} config={config} />);
    const rijen = screen
      .getAllByRole('row')
      .map((rij) => Array.from(rij.children).map((cel) => cel.textContent));
    expect(rijen).toContainEqual(['C en C++', '1', '3', '1']);
    // Een model wordt niet gelezen: een streepje, geen 0.
    expect(rijen).toContainEqual(['3D-modellen', '1', '–', '–']);
    expect(screen.getByText(/2 bestanden\. 3 regels code in C en C\+\+/)).toBeTruthy();
  });

  it('opent een gelezen bestand in de code, en een model niet', () => {
    const onOpen = vi.fn();
    render(<Overzicht overzicht={maakOverzicht(files, config)} config={config} onOpen={onOpen} />);
    fireEvent.click(screen.getByRole('button', { name: 'main.cpp' }));
    expect(onOpen).toHaveBeenCalledWith('main.cpp');
    expect(screen.queryByRole('button', { name: 'robot.blend' })).toBeNull();
  });

  it('de lege lijst met vragen wijst naar het overzicht, niet naar concepten', () => {
    // De algemene nakijker heeft geen concepten om op te klikken.
    const props = { vragen: [], files, onWijzig: () => {}, onOpen: () => {} };
    const { rerender } = render(<Vragen {...props} viaOverzicht />);
    expect(screen.getByText(/Alle bestanden/).textContent).not.toMatch(/concept/);
    rerender(<Vragen {...props} />);
    expect(screen.getByText(/Nog geen vragen/).textContent).toMatch(/op een concept/);
  });

  it('staat in het rapport op de plek van de tellers, zonder lege onderwerpen', () => {
    const { container } = render(<ReportView report={analyze(files, config)} config={config} />);
    expect(screen.getByRole('heading', { name: 'Projectoverzicht' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: 'Bestandsoverzicht' })).toBeNull();
    // De algemene nakijker heeft geen concepten: geen kaart met 0 / 0.
    expect(container.textContent).not.toMatch(/toegepast/);
  });
});
