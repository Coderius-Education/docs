// @vitest-environment jsdom
import { PaneelContext } from '@coderius/shared/components/LesTabs/paneel';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import WokwiSimulator from './index';

// De simulator zoals een leerling hem in een les-tabblad gebruikt: starten,
// het venster sluiten om de opdracht of de tip te lezen, en weer openen.
// Eerst haalde sluiten de iframe weg, en was het circuit dat de leerling in
// Wokwi had gebouwd bij het opnieuw openen een leeg project. Of het venster
// goed op het scherm staat, ziet alleen een browser (in Chromium nagelopen
// in Externe LED op 1280x720 en 390x800).

vi.mock('@docusaurus/BrowserOnly', () => ({
  default: ({ children }: { children: () => ReactNode }) => children(),
}));

beforeEach(() => {
  // jsdom kent showModal en close niet.
  HTMLDialogElement.prototype.showModal = function (this: HTMLDialogElement) {
    this.setAttribute('open', '');
  };
  HTMLDialogElement.prototype.close = function (this: HTMLDialogElement) {
    this.removeAttribute('open');
    this.dispatchEvent(new Event('close'));
  };
});
afterEach(cleanup);

const inTab = (kind: ReactNode) => (
  <PaneelContext.Provider value={() => {}}>{kind}</PaneelContext.Provider>
);

describe('WokwiSimulator in een les-tabblad', () => {
  it('opent de simulator in een venster', () => {
    const { container } = render(inTab(<WokwiSimulator projectUrl="123" title="Externe LED" />));
    expect(container.querySelector('iframe')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Start Simulator' }));
    const venster = container.querySelector('dialog');
    expect(venster?.hasAttribute('open')).toBe(true);
    expect(venster?.querySelector('iframe')?.getAttribute('src')).toBe(
      'https://wokwi.com/projects/123',
    );
  });

  it('sluiten verbergt het venster en houdt dezelfde simulator', () => {
    const { container } = render(inTab(<WokwiSimulator projectUrl="123" title="Externe LED" />));
    fireEvent.click(screen.getByRole('button', { name: 'Start Simulator' }));
    const iframe = container.querySelector('iframe');
    fireEvent.load(iframe as HTMLIFrameElement);

    fireEvent.click(screen.getByRole('button', { name: 'Sluiten' }));
    const venster = container.querySelector('dialog');
    expect(venster?.hasAttribute('open')).toBe(false);
    expect(container.querySelector('iframe')).toBe(iframe);

    fireEvent.click(screen.getByRole('button', { name: 'Start Simulator' }));
    expect(venster?.hasAttribute('open')).toBe(true);
    expect(container.querySelector('iframe')).toBe(iframe);
    // Hij is al geladen: geen melding dat hij laadt, en niet onzichtbaar.
    expect(screen.queryByText('Simulator wordt geladen...')).toBeNull();
    expect((iframe as HTMLIFrameElement).style.opacity).toBe('1');
  });

  it('Esc (het close-event van het venster) houdt de simulator ook', () => {
    const { container } = render(inTab(<WokwiSimulator projectUrl="123" />));
    fireEvent.click(screen.getByRole('button', { name: 'Start Simulator' }));
    const iframe = container.querySelector('iframe');
    act(() => container.querySelector('dialog')?.close());
    expect(container.querySelector('iframe')).toBe(iframe);
  });
});

describe('WokwiSimulator buiten een tabblad', () => {
  it('staat na de klik in de les, met zijn eigen hoogte', () => {
    const { container } = render(<WokwiSimulator projectUrl="123" height={420} />);
    fireEvent.click(screen.getByRole('button', { name: 'Start Simulator' }));
    expect(container.querySelector('dialog')).toBeNull();
    expect(container.querySelector('iframe')?.style.height).toBe('420px');
  });
});
