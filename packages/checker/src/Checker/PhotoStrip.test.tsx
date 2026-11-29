// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { CheckerConfig, ProjectFiles } from '../types';
import { PhotoStrip } from './PhotoStrip';
import { beeldMoment, duurTekst, naarBlobUrl } from './videoBeeld';

vi.mock('./videoBeeld', async (orig) => ({
  ...(await orig<typeof import('./videoBeeld')>()),
  stilBeeld: vi.fn(async () => ({ beeld: 'data:image/jpeg;base64,c3RpbA==', duur: 32.4 })),
}));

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
      content: 'data:video/mp4;base64,AQID',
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
    // Een blob-URL: een data-URL van 40 MB in een <video> zoekt traag.
    expect(video?.getAttribute('src')).toMatch(/^blob:/);
  });

  it('rekent het moment, de lengte en de blob-URL uit', () => {
    expect(beeldMoment(32)).toBe(1);
    expect(beeldMoment(1.5)).toBe(0.5);
    expect(beeldMoment(Number.NaN)).toBe(0);
    expect(duurTekst(32.4)).toBe('0:32');
    expect(duurTekst(65)).toBe('1:05');
    const maak = vi.fn(() => 'blob:x');
    const oud = URL.createObjectURL;
    URL.createObjectURL = maak;
    try {
      expect(naarBlobUrl('data:video/mp4;base64,AQID')).toBe('blob:x');
      const blob = (maak.mock.calls[0] as unknown as [Blob])[0];
      expect(blob.type).toBe('video/mp4');
      expect(blob.size).toBe(3);
    } finally {
      URL.createObjectURL = oud;
    }
  });
});
