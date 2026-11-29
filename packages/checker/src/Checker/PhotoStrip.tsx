import { useEffect, useRef, useState } from 'react';
import type { CheckerConfig, ProjectFile, ProjectFiles } from '../types';
import styles from './PhotoStrip.module.css';
import { type VideoBeeld, duurTekst, stilBeeld } from './videoBeeld';

// Afbeeldingen worden al als data-URL ingelezen door readFiles.ts, maar tot nu
// toe alleen om ze naar de online editor te kunnen sturen — ze werden nergens
// getoond. Voor een cursus waar het eindproduct fysiek is (robotica) zijn die
// foto's juist het bewijs: de code zegt niets over of het frame er staat.
//
// Staat binnen reportRef in CheckerInner, dus de foto's komen automatisch mee
// in de PDF-export.
//
// Een klik op een foto toont hem groot, heel en niet bijgesneden: in de strip
// zag de docent het frame of de sensoren te klein om een vinkje op te zetten,
// en een schermafbeelding van het scherm van de robot werd bijgesneden tot
// een zwart vlak.
//
// Een video (Godot, issue 239: een opname van de game) staat in dezelfde
// strip, met een stilstaand beeld en zijn lengte: zo staat hij ook in de PDF.
// Een klik speelt hem af in hetzelfde venster.

interface PhotoStripProps {
  files: ProjectFiles;
  config: CheckerConfig;
}

type Groot = { soort: 'foto' | 'video'; src: string; naam: string };

export function PhotoStrip({ files, config }: PhotoStripProps) {
  const venster = useRef<HTMLDialogElement>(null);
  const [groot, setGroot] = useState<Groot | null>(null);
  const imageKinds = config.imageKinds ?? [];
  const videoKinds = config.videoKinds ?? [];
  if (imageKinds.length === 0 && videoKinds.length === 0) return null;

  const items = Object.values(files)
    .filter(
      (f) => (imageKinds.includes(f.kind) && f.content) || (videoKinds.includes(f.kind) && f.blob),
    )
    .sort((a, b) => a.path.localeCompare(b.path));

  if (items.length === 0) return null;
  const aantalVideos = items.filter((f) => videoKinds.includes(f.kind)).length;
  const aantalFotos = items.length - aantalVideos;
  const telling = [
    ...(aantalFotos > 0
      ? [`${aantalFotos} ${aantalFotos === 1 ? 'afbeelding' : 'afbeeldingen'}`]
      : []),
    ...(aantalVideos > 0 ? [`${aantalVideos} ${aantalVideos === 1 ? 'video' : "video's"}`] : []),
  ].join(', ');

  const open = (g: Groot) => {
    setGroot(g);
    // showModal bestaat niet in jsdom; daar is het venster er alleen in de DOM.
    venster.current?.showModal?.();
  };

  return (
    <section className={styles.section}>
      <h2>
        {config.beeldenTitel ?? "Foto's"} <span className={styles.count}>{telling}</span>
      </h2>
      <ul className={styles.strip}>
        {items.map((f) =>
          videoKinds.includes(f.kind) ? (
            <VideoItem key={f.path} file={f} onOpen={open} />
          ) : (
            <li className={styles.item} key={f.path}>
              <button
                type="button"
                className={styles.knop}
                onClick={() => open({ soort: 'foto', src: f.content ?? '', naam: f.path })}
                aria-label={`Bekijk ${f.path} groot`}
              >
                <img className={styles.foto} src={f.content ?? ''} alt={f.path} loading="lazy" />
              </button>
              <span className={styles.naam}>{f.path}</span>
            </li>
          ),
        )}
      </ul>
      <dialog
        ref={venster}
        className={styles.venster}
        aria-label={groot ? groot.naam : (config.beeldenTitel ?? "Foto's")}
        onClose={() => setGroot(null)}
        data-html2canvas-ignore
      >
        {groot && (
          <>
            <div className={styles.vensterKop}>
              <span>{groot.naam}</span>
              <button
                type="button"
                className={styles.sluit}
                onClick={() => venster.current?.close()}
              >
                Sluiten
              </button>
            </div>
            {groot.soort === 'video' ? (
              <GrootVideo key={groot.src} src={groot.src} naam={groot.naam} />
            ) : (
              <img className={styles.grootBeeld} src={groot.src} alt={groot.naam} />
            )}
          </>
        )}
      </dialog>
    </section>
  );
}

/**
 * De video in het venster. Speelt de browser hem niet af (een .mov in HEVC
 * in Chrome), dan zegt het venster dat, met een link om hem te bewaren:
 * eerst bleef het venster dan leeg.
 */
function GrootVideo({ src, naam }: { src: string; naam: string }) {
  const [fout, setFout] = useState(false);
  if (fout) {
    return (
      <p className={styles.videoFout} role="alert">
        Deze browser kan {naam} niet afspelen.{' '}
        <a href={src} download={naam.split('/').pop()}>
          Bewaar de video
        </a>{' '}
        en open hem met een videospeler.
      </p>
    );
  }
  return (
    // biome-ignore lint/a11y/useMediaCaption: een opname van een game, zonder gesproken tekst
    <video
      className={styles.grootBeeld}
      src={src}
      controls
      autoPlay
      onError={() => setFout(true)}
    />
  );
}

function VideoItem({ file, onOpen }: { file: ProjectFile; onOpen: (g: Groot) => void }) {
  const [url, setUrl] = useState<string | null>(null);
  const [beeld, setBeeld] = useState<VideoBeeld | null>(null);

  useEffect(() => {
    if (!file.blob) return;
    const blobUrl = URL.createObjectURL(file.blob);
    setUrl(blobUrl);
    // Een andere video onder dezelfde naam (de volgende leerling): eerst stond
    // tot het nieuwe beeld klaar was dat van de vorige erbij, ook in de PDF.
    setBeeld(null);
    let weg = false;
    stilBeeld(blobUrl).then((b) => {
      if (!weg) setBeeld(b);
    });
    return () => {
      weg = true;
      URL.revokeObjectURL(blobUrl);
    };
  }, [file.blob]);

  const duur = beeld?.duur != null ? `, ${duurTekst(beeld.duur)}` : '';
  // Kan de browser hem niet afspelen, dan zegt de strip dat; in de PDF staat
  // dan alleen de naam.
  const onspeelbaar = beeld !== null && beeld.beeld === null;
  const label =
    beeld === null
      ? `Speel ${file.path} af (het voorbeeld wordt nog gemaakt)`
      : onspeelbaar
        ? `Open ${file.path} (deze browser kan hem waarschijnlijk niet afspelen)`
        : `Speel ${file.path} af`;

  return (
    // De PDF wacht tot elk beeld er is (wachtOpBeelden in exportPdf.ts).
    <li className={styles.item} data-video-laden={beeld === null ? '' : undefined}>
      <button
        type="button"
        className={`${styles.knop} ${styles.videoKnop}`}
        onClick={() => url && onOpen({ soort: 'video', src: url, naam: file.path })}
        aria-label={label}
        disabled={url === null}
      >
        {beeld?.beeld ? (
          <img className={styles.foto} src={beeld.beeld} alt={`Beeld uit ${file.path}`} />
        ) : (
          <span className={`${styles.foto} ${styles.geenBeeld}`}>
            {beeld === null ? 'Video laden…' : 'Geen voorbeeld'}
          </span>
        )}
        <span className={styles.speel} aria-hidden="true">
          ▶
        </span>
      </button>
      <span className={styles.naam}>
        Video{duur}: {file.path}
        {onspeelbaar && ' (deze browser kan hem waarschijnlijk niet afspelen)'}
      </span>
    </li>
  );
}
