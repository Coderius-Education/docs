// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';

// De PDF wacht tot elke video zijn stilstaande beeld heeft (wachtOpBeelden):
// eerst kon er "Video laden…" in staan, of het beeld van de vorige leerling.
const stand: boolean[] = [];
vi.mock('html2canvas-pro', () => ({
  default: (el: HTMLElement) => {
    stand.push(el.querySelector('[data-video-laden]') !== null);
    throw new Error('genoeg gezien');
  },
}));
vi.mock('jspdf', () => ({ jsPDF: class {} }));

describe('de PDF en de beelden', () => {
  it('maakt het plaatje van het rapport pas als elk beeld er is', async () => {
    const { exportReportToPdf } = await import('./exportPdf');
    const rapport = document.createElement('div');
    const video = document.createElement('li');
    video.setAttribute('data-video-laden', '');
    rapport.append(video);
    setTimeout(() => video.removeAttribute('data-video-laden'), 300);
    await expect(exportReportToPdf(rapport, 'bezig', 'rapport.pdf')).rejects.toThrow(
      'genoeg gezien',
    );
    expect(stand).toEqual([false]);
  });
});
