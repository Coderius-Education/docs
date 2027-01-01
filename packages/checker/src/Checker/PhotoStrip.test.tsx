// @vitest-environment jsdom
import { Blob as NodeBlob } from 'node:buffer';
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
    beeldenVoorLeerling: true,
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
      // De Blob van node: die van jsdom kent arrayBuffer niet, en dan was elke
      // video "niet te lezen".
      blob: new NodeBlob([new Uint8Array([1, 2, 3])], { type: 'video/mp4' }) as unknown as Blob,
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
    expect(screen.getByText('opname.mp4 (video, 0:32)')).toBeTruthy();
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
      'opname.mp4': {
        ...godotFiles['opname.mp4'],
        blob: new NodeBlob([new Uint8Array([7])]) as unknown as Blob,
      },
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

  it('zegt bij een video zonder voorbeeld waarom, zonder driehoek over de tekst', async () => {
    vi.mocked(stilBeeld).mockResolvedValueOnce({ beeld: null, duur: null, reden: 'onspeelbaar' });
    const { container } = render(<PhotoStrip files={godotFiles} config={godot} />);
    expect(
      await screen.findByRole('button', {
        name: 'Open opname.mp4. Deze browser speelt hem niet af.',
      }),
    ).toBeTruthy();
    expect(screen.getByText('Geen voorbeeld')).toBeTruthy();
    expect(screen.getByText('Deze browser speelt hem niet af.')).toBeTruthy();
    // Eerst stond er "Geen v▶beeld", ook in de PDF.
    expect(container.textContent).not.toContain('▶');
  });

  it('zegt geen beeld bij een video die zonder beeld laadt, zonder te raden waarom', async () => {
    vi.mocked(stilBeeld).mockResolvedValueOnce({ beeld: null, duur: 8, reden: 'geen-beeld' });
    render(<PhotoStrip files={godotFiles} config={godot} />);
    // Alleen geluid en een HEVC-video met geluid zijn in Chrome niet te onderscheiden.
    expect(
      await screen.findByText(
        'Geen beeld: alleen geluid, of een beeld dat deze browser niet afspeelt.',
      ),
    ).toBeTruthy();
    expect(screen.getByText('opname.mp4 (video, 0:08)')).toBeTruthy();
  });

  it('zegt de leerling dat een lange video korter kan, de docent niet', async () => {
    vi.mocked(stilBeeld).mockResolvedValue({ beeld: 'data:image/jpeg;base64,eA==', duur: 180 });
    const { rerender } = render(
      <PhotoStrip files={godotFiles} config={godot} variant="leerling" />,
    );
    expect(
      await screen.findByText('Deze video duurt 3:00. Een halve minuut is genoeg.'),
    ).toBeTruthy();
    rerender(<PhotoStrip files={godotFiles} config={godot} />);
    expect(screen.queryByText(/Een halve minuut is genoeg/)).toBeNull();
    vi.mocked(stilBeeld).mockResolvedValue({
      beeld: 'data:image/jpeg;base64,c3RpbA==',
      duur: 32.4,
    });
  });

  it('toont de leerling niets in een cursus die dat niet aanzet (web, play)', () => {
    const web = { imageKinds: ['image'] } as unknown as CheckerConfig;
    const plaatje = { 'logo.png': { ...godotFiles['speler.png'], path: 'logo.png' } };
    const { container, rerender } = render(
      <PhotoStrip files={plaatje} config={web} variant="leerling" />,
    );
    // Eerst zag de leerling van web elk plaatje van zijn site onder "Foto's".
    expect(container.innerHTML).toBe('');
    rerender(<PhotoStrip files={plaatje} config={web} />);
    expect(screen.getByRole('heading').textContent).toContain("Foto's");
  });

  it('noemt een beeld zoals de cursus het noemt', () => {
    render(
      <PhotoStrip
        files={{ 'Schermafbeelding 1.png': godotFiles['Schermafbeelding 1.png'] }}
        config={{ ...godot, beeldNamen: ['schermafbeelding', 'schermafbeeldingen'] }}
      />,
    );
    expect(screen.getByRole('heading').textContent).toBe('Beelden van de game 1 schermafbeelding');
  });

  it('zegt dat een te grote video niet bekeken is, en niet dat er niets is', () => {
    const leeg = {
      ...godot,
      beeldenLeeg: { docent: 'Geen beelden.', leerling: 'Je hebt geen beelden meegestuurd.' },
    };
    const alleenTeGroot: ProjectFiles = {
      'lang.mp4': { path: 'lang.mp4', kind: 'video', content: null, sizeBytes: 9, tooLarge: true },
    };
    render(<PhotoStrip files={alleenTeGroot} config={leeg} variant="leerling" />);
    expect(
      screen.getByText(
        'Eén bestand is niet bekeken: te groot of te veel. Zie de melding bovenaan.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText('Je hebt geen beelden meegestuurd.')).toBeNull();
  });

  it('staat bij de leerling in de nakijker, na het bestandsoverzicht', () => {
    // Een render van de hele nakijker met een upload kan jsdom niet (geen
    // arrayBuffer op een Blob); de plek staat in de bron.
    const bron = readFileSync(join(__dirname, 'CheckerInner.tsx'), 'utf8');
    const leerling = bron.slice(bron.indexOf('{report && !isDocent && ('));
    expect(leerling.slice(0, leerling.indexOf('</>'))).toMatch(
      /<FileStats[\s\S]*<PhotoStrip files=\{files\} config=\{config\} variant="leerling" \/>/,
    );
  });

  it('zegt dat een video niet te lezen is, zonder hem af te spelen', async () => {
    const kapot = {
      ...godotFiles,
      'opname.mp4': {
        ...godotFiles['opname.mp4'],
        blob: Object.assign(new NodeBlob([new Uint8Array([1])]), {
          slice: () => ({ arrayBuffer: () => Promise.reject(new Error('weg')) }),
        }) as unknown as Blob,
      },
    };
    vi.mocked(stilBeeld).mockClear();
    render(<PhotoStrip files={kapot} config={godot} />);
    expect(
      await screen.findByText(
        'Het bestand is niet te lezen. Vraag de leerling hem opnieuw te uploaden.',
      ),
    ).toBeTruthy();
    expect(stilBeeld).not.toHaveBeenCalled();
  });

  it('laat de leerling zien wat zijn docent ziet, met de reden in zijn woorden', async () => {
    vi.mocked(stilBeeld).mockResolvedValueOnce({ beeld: null, duur: null, reden: 'onspeelbaar' });
    render(<PhotoStrip files={godotFiles} config={godot} variant="leerling" />);
    expect(screen.getByText('Dit ziet je docent bij de beoordeling.')).toBeTruthy();
    expect(
      await screen.findByText(
        'Je docent kan deze video waarschijnlijk niet afspelen. Komt hij van een iPhone, zet dan Instellingen, Camera, Formaten op Meest compatibel en neem hem opnieuw op, of neem hem op met de computer.',
      ),
    ).toBeTruthy();
  });

  it('geeft het advies van de cursus: een robot neem je op met een telefoon', async () => {
    vi.mocked(stilBeeld).mockResolvedValueOnce({ beeld: null, duur: 8, reden: 'geen-beeld' });
    render(
      <PhotoStrip
        files={godotFiles}
        config={{ ...godot, videoAdvies: 'Neem hem opnieuw op met je telefoon.' }}
        variant="leerling"
      />,
    );
    expect(
      await screen.findByText(
        'Je docent ziet in deze video geen beeld. Neem hem opnieuw op met je telefoon.',
      ),
    ).toBeTruthy();
    expect(screen.queryByText(/met de computer/)).toBeNull();
  });

  it('toont alleen beeldKinds, ook als de cursus meer plaatjes inleest (web)', () => {
    // Web leest de plaatjes van de site in voor de online editor; eerst stond
    // elk plaatje van de site in de strip, ook bij de leerling.
    const web = {
      imageKinds: ['image', 'schermafbeelding'],
      beeldKinds: ['schermafbeelding'],
      videoKinds: ['opname'],
      beeldenTitel: 'Beelden van de website',
      beeldenVoorLeerling: true,
    } as unknown as CheckerConfig;
    const site: ProjectFiles = {
      'img/logo.png': {
        path: 'img/logo.png',
        kind: 'image',
        content: 'data:image/png;base64,eA==',
        sizeBytes: 1,
        tooLarge: false,
      },
      'screenshots/home.png': {
        path: 'screenshots/home.png',
        kind: 'schermafbeelding',
        content: 'data:image/png;base64,eQ==',
        sizeBytes: 1,
        tooLarge: false,
      },
    };
    render(<PhotoStrip files={site} config={web} variant="leerling" />);
    expect(screen.getByAltText('screenshots/home.png')).toBeTruthy();
    expect(screen.queryByAltText('img/logo.png')).toBeNull();
  });

  it('zegt het als er geen beelden zijn, en telt wat niet bekeken is', async () => {
    const leeg = {
      ...godot,
      beeldenLeeg: {
        docent: 'Geen schermafbeeldingen of video in de upload.',
        leerling: 'Je hebt geen beelden meegestuurd. Dat hoeft niet.',
      },
    };
    const { rerender } = render(
      <PhotoStrip files={{ 'speler.png': godotFiles['speler.png'] }} config={leeg} />,
    );
    expect(screen.getByRole('heading').textContent).toBe('Beelden van de game');
    expect(screen.getByText('Geen schermafbeeldingen of video in de upload.')).toBeTruthy();
    // De leerling krijgt zijn eigen zin: bij hem las de zin van de docent als een fout.
    rerender(
      <PhotoStrip
        files={{ 'speler.png': godotFiles['speler.png'] }}
        config={leeg}
        variant="leerling"
      />,
    );
    expect(screen.getByText('Je hebt geen beelden meegestuurd. Dat hoeft niet.')).toBeTruthy();
    // Een video die te groot was: het overzicht telt hem, de strip zegt het.
    const teGroot = {
      ...godotFiles,
      'lang.mp4': { path: 'lang.mp4', kind: 'video', content: null, sizeBytes: 9, tooLarge: true },
    };
    rerender(<PhotoStrip files={teGroot} config={leeg} />);
    expect(screen.getByRole('heading').textContent).toBe(
      'Beelden van de game 1 afbeelding, 1 video, 1 niet bekeken',
    );
    await screen.findByAltText('Beeld uit opname.mp4');
  });

  it('toont niets zonder beelden als de cursus geen tekst voor leeg heeft (robotica)', () => {
    const { container } = render(
      <PhotoStrip files={{}} config={{ imageKinds: ['image'] } as unknown as CheckerConfig} />,
    );
    expect(container.innerHTML).toBe('');
  });

  it('rekent het moment en de lengte uit', () => {
    expect(beeldMoment(32)).toBe(1);
    expect(beeldMoment(1.5)).toBe(0.5);
    expect(beeldMoment(Number.NaN)).toBe(0);
    expect(duurTekst(32.4)).toBe('0:32');
    expect(duurTekst(65)).toBe('1:05');
  });
});
