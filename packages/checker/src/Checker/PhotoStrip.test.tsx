// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CheckerConfig, ProjectFiles } from '../types';
import { PhotoStrip } from './PhotoStrip';
import { wachtOpBeelden } from './exportPdf';
import { type VideoBeeld, beeldMoment, duurTekst, stilBeeld } from './videoBeeld';

vi.mock('./videoBeeld', async (orig) => ({
  ...(await orig<typeof import('./videoBeeld')>()),
  stilBeeld: vi.fn(async () => ({ beeld: 'data:image/jpeg;base64,c3RpbA==', duur: 32.4 })),
}));
// jsPDF en html2canvas horen niet in deze test; alleen wachtOpBeelden.
vi.mock('jspdf', () => ({ jsPDF: class {} }));

// De review van de upload tool van robotica (november 2026): de docent zet
// een vinkje op grond van een foto, en kon hem alleen als miniatuur zien,
// bijgesneden.

afterEach(cleanup);

const config = { imageKinds: ['image'] } as unknown as CheckerConfig;
const files: ProjectFiles = {
  'robot.jpg': {
    path: 'robot.jpg',
    kind: 'image',
    content: 'data:image/jpeg;base64,eA==',
    sizeBytes: 1,
    tooLarge: false,
  },
};

describe('PhotoStrip', () => {
  it('toont een foto groot na een klik', () => {
    render(<PhotoStrip files={files} config={config} />);
    fireEvent.click(screen.getByRole('button', { name: 'Bekijk robot.jpg groot' }));
    const groot = screen.getAllByAltText('robot.jpg');
    expect(groot).toHaveLength(2);
    expect(groot[1].getAttribute('src')).toBe('data:image/jpeg;base64,eA==');
  });

  it('snijdt een miniatuur niet bij', () => {
    const css = readFileSync(join(__dirname, 'PhotoStrip.module.css'), 'utf8');
    const foto = /\.foto\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    expect(foto).toContain('object-fit: contain');
  });
});

describe('PhotoStrip — video van de game (issue 239)', () => {
  const godot = {
    imageKinds: ['schermafbeelding'],
    videoKinds: ['video'],
    beeldenTitel: 'Beelden van de game',
  } as unknown as CheckerConfig;
  const godotFiles: ProjectFiles = {
    'Schermafbeelding 1.png': {
      path: 'Schermafbeelding 1.png',
      kind: 'schermafbeelding',
      content: 'data:image/png;base64,eA==',
      sizeBytes: 1,
      tooLarge: false,
    },
    'opname.mp4': {
      path: 'opname.mp4',
      kind: 'video',
      content: null,
      blob: new Blob([new Uint8Array([1, 2, 3])], { type: 'video/mp4' }),
      sizeBytes: 3,
      tooLarge: false,
    },
    'speler.png': {
      path: 'speler.png',
      kind: 'image',
      content: 'data:image/png;base64,eA==',
      sizeBytes: 1,
      tooLarge: false,
    },
  };

  it('toont beelden en video onder de eigen kop, zonder sprites', async () => {
    render(<PhotoStrip files={godotFiles} config={godot} />);
    expect(screen.getByRole('heading').textContent).toBe(
      'Beelden van de game 1 afbeelding, 1 video',
    );
    expect(screen.queryByAltText('speler.png')).toBeNull();
    // Het stilstaande beeld komt in de strip, en dus in de PDF, met de lengte.
    const beeld = await screen.findByAltText('Beeld uit opname.mp4');
    expect(beeld.getAttribute('src')).toBe('data:image/jpeg;base64,c3RpbA==');
    expect(screen.getByText('Video, 0:32: opname.mp4')).toBeTruthy();
  });

  it('speelt de video af in het venster na een klik', async () => {
    const { container } = render(<PhotoStrip files={godotFiles} config={godot} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Speel opname.mp4 af' }));
    const video = container.querySelector('dialog video');
    expect(video?.getAttribute('controls')).not.toBeNull();
    // Een blob-URL van de bewaarde Blob, zonder omzetting.
    expect(video?.getAttribute('src')).toMatch(/^blob:/);
  });

  it('zegt het in het venster als de browser de video niet afspeelt', async () => {
    const { container } = render(<PhotoStrip files={godotFiles} config={godot} />);
    fireEvent.click(await screen.findByRole('button', { name: 'Speel opname.mp4 af' }));
    fireEvent.error(container.querySelector('dialog video') as HTMLVideoElement);
    // jsdom kent showModal niet: het venster is er, maar dicht (hidden).
    expect(screen.getByRole('alert', { hidden: true }).textContent).toContain(
      'Deze browser kan opname.mp4 niet afspelen',
    );
    const link = screen.getByRole('link', { name: 'Bewaar de video', hidden: true });
    expect(link.getAttribute('download')).toBe('opname.mp4');
  });

  it('toont bij een andere video onder dezelfde naam niet het beeld van de vorige', async () => {
    let klaar: (b: VideoBeeld) => void = () => {};
    const { rerender, container } = render(<PhotoStrip files={godotFiles} config={godot} />);
    await screen.findByAltText('Beeld uit opname.mp4');
    vi.mocked(stilBeeld).mockImplementationOnce(
      () =>
        new Promise<VideoBeeld>((r) => {
          klaar = r;
        }),
    );
    const volgende = {
      ...godotFiles,
      'opname.mp4': { ...godotFiles['opname.mp4'], blob: new Blob([new Uint8Array([7])]) },
    };
    rerender(<PhotoStrip files={volgende} config={godot} />);
    expect(screen.queryByAltText('Beeld uit opname.mp4')).toBeNull();
    expect(screen.getByText('Video laden…')).toBeTruthy();
    // Een schermlezer hoort dat het voorbeeld er nog niet is.
    expect(
      screen.getByRole('button', { name: 'Speel opname.mp4 af (het voorbeeld wordt nog gemaakt)' }),
    ).toBeTruthy();
    // De PDF wacht tot het nieuwe beeld er is.
    const wachten = wachtOpBeelden(container, 2000);
    let gewacht = false;
    wachten.then(() => {
      gewacht = true;
    });
    await new Promise((r) => setTimeout(r, 150));
    expect(gewacht).toBe(false);
    await act(async () => klaar({ beeld: 'data:image/jpeg;base64,bmlldXc=', duur: 5 }));
    await wachten;
    expect(screen.getByAltText('Beeld uit opname.mp4').getAttribute('src')).toBe(
      'data:image/jpeg;base64,bmlldXc=',
    );
  });

  it('zegt bij een video zonder voorbeeld dat de browser hem niet afspeelt', async () => {
    vi.mocked(stilBeeld).mockResolvedValueOnce({ beeld: null, duur: null });
    render(<PhotoStrip files={godotFiles} config={godot} />);
    expect(
      await screen.findByRole('button', {
        name: 'Open opname.mp4 (deze browser kan hem waarschijnlijk niet afspelen)',
      }),
    ).toBeTruthy();
    expect(screen.getByText('Geen voorbeeld')).toBeTruthy();
  });

  it('rekent het moment en de lengte uit', () => {
    expect(beeldMoment(32)).toBe(1);
    expect(beeldMoment(1.5)).toBe(0.5);
    expect(beeldMoment(Number.NaN)).toBe(0);
    expect(duurTekst(32.4)).toBe('0:32');
    expect(duurTekst(65)).toBe('1:05');
  });
});
