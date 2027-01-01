import { zipSync } from 'fflate';
import { describe, expect, it, vi } from 'vitest';
import { type ReadOptions, readUploadedFiles } from './readFiles';

// Wat een zip uitpakt, telt hier mee: de uitkomst van readUploadedFiles is
// met en zonder grens dezelfde (een video boven het totaal valt toch af),
// alleen het geheugen niet. Eerst pakte het filter elke video tot het
// totaal uit, in de volgorde van de zip (review van PR #244).
const uitgepakt: string[] = [];
vi.mock('fflate', async (orig) => {
  const echt = await orig<typeof import('fflate')>();
  return {
    ...echt,
    unzipSync: (...args: Parameters<typeof echt.unzipSync>) => {
      const uit = echt.unzipSync(...args);
      uitgepakt.push(...Object.keys(uit));
      return uit;
    },
  };
});

const metVideo: ReadOptions = {
  classify: (path) => (path.endsWith('.gd') ? 'gd' : path.endsWith('.mp4') ? 'video' : 'other'),
  textKinds: ['gd'],
  videoKinds: ['video'],
};
// Kleine grenzen: met de echte (60 en 120 MB) bouwde deze test een zip van
// 180 MB, en dat was op een drukke runner te traag.
const klein: ReadOptions = { ...metVideo, grenzen: { videoBestand: 600, videoTotaal: 1200 } };

function zipFile(inhoud: Record<string, Uint8Array>): File {
  return new File([zipSync(inhoud, { level: 0 }) as BlobPart], 'p.zip');
}

describe('readUploadedFiles — een video uit een zip pakt hij pas uit als hij hem neemt', () => {
  it('pakt een video boven het totaal en in een reservekopie niet uit', async () => {
    uitgepakt.length = 0;
    const helft = 590;
    const { files } = await readUploadedFiles(
      [
        zipFile({
          'game/speler.gd': new TextEncoder().encode('extends Node'),
          'game/a.mp4': new Uint8Array(helft),
          'game/b.mp4': new Uint8Array(helft),
          'game/c.mp4': new Uint8Array(helft),
          'game - kopie/d.mp4': new Uint8Array(1),
        }),
      ],
      klein,
    );
    expect(files['game/c.mp4'].blob).toBeUndefined();
    expect(uitgepakt).toContain('game/a.mp4');
    expect(uitgepakt).toContain('game/b.mp4');
    expect(uitgepakt).not.toContain('game/c.mp4');
    expect(uitgepakt).not.toContain('game - kopie/d.mp4');
  });
});
