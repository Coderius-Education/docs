// @vitest-environment jsdom
import { Blob as NodeBlob } from 'node:buffer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BEELD_WACHT_MS, leesbaar, stilBeeld } from './videoBeeld';

// Een nagemaakte <video>: jsdom speelt niets af. Zo is te zien wat stilBeeld
// doet bij elk geval dat in Chromium voorkwam (review van PR #244): een video
// met beeld, alleen geluid, een fout (HEVC), en een trage computer.
class NepVideo extends EventTarget {
  muted = false;
  preload = '';
  playsInline = false;
  duration = Number.NaN;
  videoWidth = 0;
  videoHeight = 0;
  private tijd = 0;
  get currentTime() {
    return this.tijd;
  }
  set currentTime(t: number) {
    this.tijd = t;
    queueMicrotask(() => this.dispatchEvent(new Event('seeked')));
  }
  set src(_s: string) {
    queueMicrotask(() => this.opLaden(this));
  }
  removeAttribute() {}
  load() {}
  opLaden: (v: NepVideo) => void = () => {};
}

function metVideo(opLaden: (v: NepVideo) => void) {
  const echt = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation(((naam: string) => {
    if (naam === 'video') {
      const v = new NepVideo();
      v.opLaden = opLaden;
      return v;
    }
    if (naam === 'canvas') {
      const doek = echt('canvas') as HTMLCanvasElement;
      doek.getContext = (() => ({ drawImage: () => {} })) as never;
      doek.toDataURL = () => 'data:image/jpeg;base64,YmVlbGQ=';
      return doek;
    }
    return echt(naam);
  }) as typeof document.createElement);
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('stilBeeld', () => {
  it('pakt een beeld na een seconde, met de lengte', async () => {
    let gezocht = -1;
    metVideo((v) => {
      v.duration = 32.4;
      v.videoWidth = 1280;
      v.videoHeight = 720;
      v.addEventListener('seeked', () => {
        gezocht = v.currentTime;
      });
      v.dispatchEvent(new Event('loadeddata'));
    });
    expect(await stilBeeld('blob:x')).toEqual({
      beeld: 'data:image/jpeg;base64,YmVlbGQ=',
      duur: 32.4,
    });
    expect(gezocht).toBe(1);
  });

  it('zegt geen beeld bij een video die laadt zonder beeld (geluid, of HEVC met geluid)', async () => {
    metVideo((v) => {
      v.duration = 8;
      v.dispatchEvent(new Event('loadeddata'));
    });
    expect(await stilBeeld('blob:x')).toEqual({ beeld: null, duur: 8, reden: 'geen-beeld' });
  });

  it('zegt onspeelbaar bij een fout van de browser (HEVC)', async () => {
    metVideo((v) => v.dispatchEvent(new Event('error')));
    expect(await stilBeeld('blob:x')).toEqual({ beeld: null, duur: null, reden: 'onspeelbaar' });
  });

  it('geeft het op na de wachttijd, met een eigen reden', async () => {
    vi.useFakeTimers();
    metVideo(() => {});
    const uit = stilBeeld('blob:x');
    await vi.advanceTimersByTimeAsync(BEELD_WACHT_MS);
    expect(await uit).toMatchObject({ beeld: null, reden: 'te-traag' });
  });

  it('wacht korter dan de PDF', async () => {
    const { PDF_WACHT_MS } = await import('./exportPdf');
    expect(BEELD_WACHT_MS).toBeLessThan(PDF_WACHT_MS);
  });
});

describe('leesbaar', () => {
  it('ziet een Blob die niet te lezen is (een bestand alleen in de cloud)', async () => {
    // De Blob van node: die van jsdom kent arrayBuffer niet.
    expect(await leesbaar(new NodeBlob([new Uint8Array([1])]) as unknown as Blob)).toBe(true);
    const kapot = { slice: () => ({ arrayBuffer: () => Promise.reject(new Error('weg')) }) };
    expect(await leesbaar(kapot as unknown as Blob)).toBe(false);
  });
});
