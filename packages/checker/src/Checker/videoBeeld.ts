// Een video in de strip met beelden (Godot: een opname van de game). De PDF
// kan geen video bevatten, dus de strip toont een stilstaand beeld uit de
// video, met de lengte erbij; een klik speelt hem af.

/** "0:32", "1:05", "12:00". */
export function duurTekst(seconden: number): string {
  const s = Math.max(0, Math.round(seconden));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/**
 * Waarom er geen beeld is. Eerst stond er bij elk van deze "deze browser kan
 * hem waarschijnlijk niet afspelen", ook bij een video die wel speelde.
 */
export type GeenBeeld =
  /** Het bestand is niet (meer) te lezen: alleen in de cloud, of weg. */
  | 'onleesbaar'
  /** De browser kan de video niet decoderen (HEVC in Chrome, .avi). */
  | 'onspeelbaar'
  /**
   * Hij laadt, maar zonder beeld: alleen geluid, of een beeld dat de browser
   * niet decodeert. Chrome zonder HEVC speelt van een iPhone-video met geluid
   * alleen het geluid, zonder fout; de twee zijn dus niet uit elkaar te houden.
   */
  | 'geen-beeld'
  /** Het beeld was er niet binnen de wachttijd (een trage computer). */
  | 'te-traag';

export interface VideoBeeld {
  /** Een JPEG als data-URL, of null. */
  beeld: string | null;
  /** De lengte in seconden, of null. */
  duur: number | null;
  /** Waarom er geen beeld is; alleen als `beeld` null is. */
  reden?: GeenBeeld;
}

/** Waar in de video het beeld vandaan komt: na een seconde, of op een derde van een korte video. */
export function beeldMoment(duur: number): number {
  if (!Number.isFinite(duur) || duur <= 0) return 0;
  return Math.min(1, duur / 3);
}

/**
 * Hoe lang een stilstaand beeld mag duren. Korter dan de PDF wacht
 * (`wachtOpBeelden`): anders stond er na die wachttijd nog "Video laden…" in.
 */
export const BEELD_WACHT_MS = 8_000;

/** Is de Blob te lezen? Een bestand dat alleen in de cloud staat, niet. */
export async function leesbaar(blob: Blob): Promise<boolean> {
  try {
    await blob.slice(0, 1).arrayBuffer();
    return true;
  } catch {
    return false;
  }
}

/**
 * Een stilstaand beeld uit de video, met een `<video>` en een canvas, en
 * anders de reden waarom niet.
 */
export function stilBeeld(src: string, wachtMs = BEELD_WACHT_MS): Promise<VideoBeeld> {
  return new Promise((klaar) => {
    if (typeof document === 'undefined') {
      klaar({ beeld: null, duur: null, reden: 'onspeelbaar' });
      return;
    }
    const video = document.createElement('video');
    let gedaan = false;
    const duur = () => (Number.isFinite(video.duration) ? video.duration : null);
    const stop = (uit: VideoBeeld) => {
      if (gedaan) return;
      gedaan = true;
      clearTimeout(wekker);
      video.removeAttribute('src');
      video.load();
      klaar(uit);
    };
    const wekker = setTimeout(
      () => stop({ beeld: null, duur: duur(), reden: 'te-traag' }),
      wachtMs,
    );
    video.muted = true;
    video.preload = 'auto';
    video.playsInline = true;
    video.addEventListener('error', () => stop({ beeld: null, duur: null, reden: 'onspeelbaar' }));
    const pak = () => {
      // Geen beeld: de video laadt, met een lengte, maar zonder beeld.
      if (video.videoWidth === 0) {
        stop({ beeld: null, duur: duur(), reden: 'geen-beeld' });
        return;
      }
      try {
        const doek = document.createElement('canvas');
        // Hooguit 640 breed: genoeg voor de strip en de PDF.
        const schaal = Math.min(1, 640 / video.videoWidth);
        doek.width = Math.max(1, Math.round(video.videoWidth * schaal));
        doek.height = Math.max(1, Math.round((video.videoHeight || 360) * schaal));
        const ctx = doek.getContext('2d');
        if (!ctx) {
          stop({ beeld: null, duur: duur(), reden: 'onspeelbaar' });
          return;
        }
        ctx.drawImage(video, 0, 0, doek.width, doek.height);
        stop({ beeld: doek.toDataURL('image/jpeg', 0.85), duur: duur() });
      } catch {
        stop({ beeld: null, duur: duur(), reden: 'onspeelbaar' });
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
