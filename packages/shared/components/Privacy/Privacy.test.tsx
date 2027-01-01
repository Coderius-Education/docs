// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PRIVACY_CONTENT } from '../../privacy-content';
import PrivacyPage from './PrivacyPage';

type Venster = { _paq?: unknown[]; Matomo?: unknown };
const venster = window as unknown as Venster;
let uit = false;

beforeEach(() => {
  vi.useFakeTimers();
  uit = false;
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  venster._paq = undefined;
  venster.Matomo = undefined;
});

function laadMatomo() {
  venster._paq = [];
  venster.Matomo = { getAsyncTracker: () => ({ isUserOptedOut: () => uit }) };
  act(() => void vi.advanceTimersByTime(300));
}

describe('de privacypagina', () => {
  it('heeft één titel, en elk onderdeel van de verklaring een kop', () => {
    render(<PrivacyPage />);
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(
      PRIVACY_CONTENT.sections.map((s) => s.heading),
    );
    expect(screen.getByRole('link').getAttribute('href')).toBe(
      `mailto:${PRIVACY_CONTENT.controller.contactEmail}`,
    );
  });

  it('zegt niet dat er niets te bezwaren valt zolang Matomo nog laadt', () => {
    render(<PrivacyPage />);
    act(() => void vi.advanceTimersByTime(1000));
    expect(screen.queryByText(/niet actief in je browser/)).toBeNull();
    laadMatomo();
    expect(screen.getByRole('button', { name: 'Bezwaar maken tegen statistieken' })).toBeTruthy();
  });

  it('maakt bezwaar en neemt het terug', () => {
    render(<PrivacyPage />);
    laadMatomo();
    fireEvent.click(screen.getByRole('button'));
    expect(screen.getByText(/We tellen jouw bezoek niet meer mee/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Statistieken weer toestaan' }));
    expect(screen.getByText(/cookieloos meegeteld/)).toBeTruthy();
    expect(venster._paq).toEqual([['optUserOut'], ['forgetUserOptOut']]);
  });

  it('zegt het als de statistieken echt niet laden (een adblocker)', () => {
    render(<PrivacyPage />);
    act(() => void vi.advanceTimersByTime(5000));
    expect(screen.getByText(/niet actief in je browser/)).toBeTruthy();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
