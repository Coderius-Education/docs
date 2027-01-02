// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// De editor als geheel, zonder board. jsdom rekent geen maten uit: de hoogte
// van de shell krijgt hij hier van de test. Of de editor het scherm vult, is
// in Chromium gemeten (zie opmaak.test.ts voor wat daarvan vastligt).

vi.mock('@docusaurus/useBaseUrl', () => ({
  default: (pad: string) => `/robotica${pad}`,
  useBaseUrlUtils: () => ({ withBaseUrl: (pad: string) => `/robotica${pad}` }),
}));
vi.mock('@docusaurus/Link', () => ({
  default: ({ to, children }: { to: string; children: React.ReactNode }) => (
    <a href={to}>{children}</a>
  ),
}));

Object.defineProperty(navigator, 'serial', {
  configurable: true,
  value: { getPorts: async () => [], requestPort: async () => ({}) },
});

const { default: WebMicroEditor } = await import('./index');
const { sessie } = await import('./sessie');

// jsdom kent <dialog> niet als venster.
HTMLDialogElement.prototype.showModal = function open() {
  this.setAttribute('open', '');
};

beforeEach(() => sessie.wis());
afterEach(cleanup);

/** De shell met een vaste hoogte van 100 pixels en een inhoud die de test bepaalt. */
function shellVan(container: HTMLElement) {
  const el = container.querySelector<HTMLElement>('[data-shell]');
  if (!el) throw new Error('geen shell');
  let inhoud = 0;
  Object.defineProperty(el, 'clientHeight', { configurable: true, get: () => 100 });
  Object.defineProperty(el, 'scrollHeight', { configurable: true, get: () => inhoud });
  return {
    el,
    print: (hoogte: number) => {
      inhoud = hoogte;
      act(() => sessie.schrijf('regel\n'));
    },
    scroll: (naar: number) => {
      el.scrollTop = naar;
      fireEvent.scroll(el);
    },
  };
}

describe('de shell schuift mee met de uitvoer', () => {
  it('blijft onderaan zolang de leerling onderaan staat', () => {
    const shell = shellVan(render(<WebMicroEditor />).container);
    shell.print(400);
    expect(shell.el.scrollTop).toBe(400);
    shell.scroll(300);
    shell.print(500);
    expect(shell.el.scrollTop).toBe(500);
  });

  it('blijft staan waar de leerling terugkijkt', () => {
    const shell = shellVan(render(<WebMicroEditor />).container);
    shell.print(400);
    shell.scroll(40);
    shell.print(500);
    shell.print(600);
    expect(shell.el.scrollTop).toBe(40);
  });

  it('volgt weer als de leerling teruggaat naar beneden', () => {
    const shell = shellVan(render(<WebMicroEditor />).container);
    shell.print(400);
    shell.scroll(40);
    shell.scroll(300);
    shell.print(500);
    expect(shell.el.scrollTop).toBe(500);
  });

  it('houdt de tekst van dat moment, en toont met een knop de nieuwe uitvoer', () => {
    // De sessie bewaart de laatste 20.000 tekens. Verdween er vooraan een
    // regel, dan liep de tekst onder de lezer door.
    const shell = shellVan(render(<WebMicroEditor />).container);
    shell.print(400);
    shell.scroll(40);
    const eerst = shell.el.textContent;
    expect(screen.queryByRole('button', { name: 'Nieuwe uitvoer' })).toBeNull();
    act(() => sessie.schrijf('y'.repeat(20000)));
    expect(shell.el.textContent).toBe(eerst);
    fireEvent.click(screen.getByRole('button', { name: 'Nieuwe uitvoer' }));
    expect(shell.el.textContent).toBe('y'.repeat(20000));
    expect(shell.el.scrollTop).toBe(400);
    expect(screen.queryByRole('button', { name: 'Nieuwe uitvoer' })).toBeNull();
  });

  it('volgt weer na Wis: een nieuwe run begint onderaan', () => {
    const shell = shellVan(render(<WebMicroEditor />).container);
    shell.print(400);
    shell.scroll(40);
    fireEvent.click(screen.getByRole('button', { name: 'Wis' }));
    shell.print(500);
    expect(shell.el.scrollTop).toBe(500);
  });
});

describe('de bouwstenen naast de code', () => {
  it('open of dicht blijft zo bij een volgend bezoek', () => {
    const knop = () => screen.getByRole('button', { name: 'Bouwstenen' });
    const open = () => knop().getAttribute('aria-pressed');
    localStorage.clear();
    render(<WebMicroEditor />);
    const eerst = open();
    fireEvent.click(knop());
    const anders = open();
    expect(anders).not.toBe(eerst);
    cleanup();
    render(<WebMicroEditor />);
    expect(open()).toBe(anders);
    fireEvent.click(knop());
    cleanup();
    render(<WebMicroEditor />);
    expect(open()).toBe(eerst);
  });
});

describe('namen', () => {
  it('het invoerveld van de shell heeft een naam voor een schermlezer', () => {
    render(<WebMicroEditor />);
    expect(screen.getByRole('textbox', { name: 'Regel voor de shell' })).toBeTruthy();
  });

  it('de melding bij een fout noemt de pagina zoals hij heet', () => {
    render(<WebMicroEditor />);
    act(() =>
      sessie.schrijf(
        "Traceback (most recent call last):\n  File \"main.py\", line 2, in <module>\nNameError: name 'x' isn't defined\n",
      ),
    );
    const link = screen.getByRole('link', { name: 'Er gaat iets mis' });
    expect(link.getAttribute('href')).toBe('/robotica/docs/onderdelen/er-gaat-iets-mis');
  });
});

describe('Nieuw na een herlaad', () => {
  it('vraagt eerst of niet-opgeslagen werk weg mag', async () => {
    sessie.zet({ code: 'print(2)\n', loadedCode: 'print(1)\n' });
    render(<WebMicroEditor />);
    fireEvent.click(screen.getByRole('button', { name: 'Nieuw' }));
    expect(await screen.findByText('Wijzigingen overschrijven?')).toBeTruthy();
    expect(sessie.stand.code).toBe('print(2)\n');
  });
});
