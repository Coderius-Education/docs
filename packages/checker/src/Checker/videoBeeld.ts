// Een video in de strip met beelden (Godot: een opname van de game). De PDF
// kan geen video bevatten, dus de strip toont een stilstaand beeld uit de
// video, met de lengte erbij; een klik speelt hem af.

/**
 * Een blob-URL voor een video die als data-URL is ingelezen (en zo bij de
 * beoordeling bewaard). Een video van 40 MB als data-URL in een `<video>`
 * zoekt traag en houdt de tekst twee keer in het geheugen. Zonder
 * `URL.createObjectURL` (node) blijft het de data-URL.
 */
export function naarBlobUrl(dataUrl: string): string {
  if (typeof URL.createObjectURL !== 'function') return dataUrl;
  const m = /^data:([^;,]*)(;base64)?,/.exec(dataUrl);
  if (!m) return dataUrl;
  const data = dataUrl.slice(m[0].length);
  let bytes: Uint8Array;
  if (m[2]) {
    const tekst = atob(data);
    bytes = new Uint8Array(tekst.length);
    for (let i = 0; i < tekst.length; i++) bytes[i] = tekst.charCodeAt(i);
  } else {
    bytes = new TextEncoder().encode(decodeURIComponent(data));
  }
  return URL.createObjectURL(new Blob([bytes], { type: m[1] || 'video/mp4' }));
}

/** "0:32", "1:05", "12:00". */
export function duurTekst(seconden: number): string {
  const s = Math.max(0, Math.round(seconden));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export interface VideoBeeld {
  /** Een JPEG als data-URL, of null als de browser de video niet kan afspelen. */
  beeld: string | null;
  /** De lengte in seconden, of null. */
  duur: number | null;
}

/** Waar in de video het beeld vandaan komt: na een seconde, of op een derde van een korte video. */
export function beeldMoment(duur: number): number {
  if (!Number.isFinite(duur) || duur <= 0) return 0;
  return Math.min(1, duur / 3);
}

const WACHT_MS = 10_000;

/**
 * Een stilstaand beeld uit de video, met een `<video>` en een canvas. Kan de
 * browser hem niet afspelen (een .mov in HEVC in Chrome), dan geen beeld.
 */
export function stilBeeld(src: string): Promise<VideoBeeld> {
  return new Promise((klaar) => {
    if (typeof document === 'undefined') {
      klaar({ beeld: null, duur: null });
      return;
    }
    const video = document.createElement('video');
    let gedaan = false;
    const stop = (uit: VideoBeeld) => {
      if (gedaan) return;
      gedaan = true;
      clearTimeout(wekker);
      video.removeAttribute('src');
      video.load();
      klaar(uit);
    };
    const wekker = setTimeout(() => stop({ beeld: null, duur: null }), WACHT_MS);
    const duur = () => (Number.isFinite(video.duration) ? video.duration : null);
    video.muted = true;
    video.preload = 'auto';
    video.playsInline = true;
    video.addEventListener('error', () => stop({ beeld: null, duur: null }));
    const pak = () => {
      try {
        const doek = document.createElement('canvas');
        // Hooguit 640 breed: genoeg voor de strip en de PDF.
        const schaal = Math.min(1, 640 / (video.videoWidth || 640));
        doek.width = Math.max(1, Math.round((video.videoWidth || 640) * schaal));
        doek.height = Math.max(1, Math.round((video.videoHeight || 360) * schaal));
        const ctx = doek.getContext('2d');
        // Alleen geluid, of een beeld dat de browser niet kan decoderen.
        if (!ctx || video.videoWidth === 0) {
          stop({ beeld: null, duur: duur() });
          return;
        }
        ctx.drawImage(video, 0, 0, doek.width, doek.height);
        stop({ beeld: doek.toDataURL('image/jpeg', 0.85), duur: duur() });
      } catch {
        stop({ beeld: null, duur: duur() });
      }
    };
    video.addEventListener('seeked', pak);
    video.addEventListener('loadeddata', () => {
      const moment = beeldMoment(video.duration);
      if (moment === 0) pak();
      else video.currentTime = moment;
    });
    video.src = src;
  });
}
