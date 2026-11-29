import { useEffect, useRef, useState } from 'react';
import type { CheckerConfig, ProjectFile, ProjectFiles } from '../types';
import styles from './PhotoStrip.module.css';
import { type GeenBeeld, type VideoBeeld, duurTekst, leesbaar, stilBeeld } from './videoBeeld';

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
//
// De leerling ziet dezelfde strip ("Dit ziet je docent"): eerst zag hij
// alleen een telling, en hoorde hij niet dat zijn docent een video in HEVC of
// met alleen geluid niet kon bekijken, of dat een hernoemde schermafbeelding
// als sprite telde.

interface PhotoStripProps {
  files: ProjectFiles;
  config: CheckerConfig;
  /** De leerling krijgt de redenen in zijn eigen woorden. */
  variant?: 'leerling' | 'docent';
}

type Groot = { soort: 'foto' | 'video'; src: string; naam: string };

export function PhotoStrip({ files, config, variant = 'docent' }: PhotoStripProps) {
  const venster = useRef<HTMLDialogElement>(null);
  const [groot, setGroot] = useState<Groot | null>(null);
  const imageKinds = config.beeldKinds ?? config.imageKinds ?? [];
  const videoKinds = config.videoKinds ?? [];
  if (imageKinds.length === 0 && videoKinds.length === 0) return null;
  if (variant === 'leerling' && !config.beeldenVoorLeerling) return null;

  const vanSoort = Object.values(files).filter(
    (f) => imageKinds.includes(f.kind) || videoKinds.includes(f.kind),
  );
  const items = vanSoort
    .filter(
      (f) => (imageKinds.includes(f.kind) && f.content) || (videoKinds.includes(f.kind) && f.blob),
    )
    .sort((a, b) => a.path.localeCompare(b.path));
  // Te groot of te veel: het bestandsoverzicht telt ze wel, de strip niet.
  // Eerst stond er "3 video's" boven en "2 video's" hier, zonder uitleg.
  const nietBekeken = vanSoort.length - items.length;
  const titel = config.beeldenTitel ?? "Foto's";

  if (items.length === 0) {
    if (!config.beeldenLeeg && nietBekeken === 0) return null;
    // Ook in de PDF: zonder deze regel was alleen een 0 in het overzicht het
    // spoor dat er niets was. Is er wel iets ingeleverd maar niets bekeken (te
    // groot), dan zegt hij dat: eerst stond er "Je hebt geen video
    // meegestuurd … 1 niet bekeken".
    const tekst =
      nietBekeken > 0
        ? `${nietBekeken === 1 ? 'Eén bestand is' : `${nietBekeken} bestanden zijn`} niet bekeken: te groot of te veel. Zie de melding${variant === 'leerling' ? ' bovenaan' : ''}.`
        : (config.beeldenLeeg?.[variant] ?? '');
    return (
      <section className={styles.section}>
        <h2>{titel}</h2>
        <p className={styles.leeg}>{tekst}</p>
      </section>
    );
  }
  const [enkel, meer] = config.beeldNamen ?? ['afbeelding', 'afbeeldingen'];
  const aantalVideos = items.filter((f) => videoKinds.includes(f.kind)).length;
  const aantalFotos = items.length - aantalVideos;
  const telling = [
    ...(aantalFotos > 0 ? [`${aantalFotos} ${aantalFotos === 1 ? enkel : meer}`] : []),
    ...(aantalVideos > 0 ? [`${aantalVideos} ${aantalVideos === 1 ? 'video' : "video's"}`] : []),
    ...(nietBekeken > 0 ? [`${nietBekeken} niet bekeken`] : []),
  ].join(', ');

  const open = (g: Groot) => {
    setGroot(g);
    // showModal bestaat niet in jsdom; daar is het venster er alleen in de DOM.
    venster.current?.showModal?.();
  };

  return (
    <section className={styles.section}>
      <h2>
        {titel} <span className={styles.count}>{telling}</span>
      </h2>
      {variant === 'leerling' && (
        <p className={styles.uitleg}>Dit ziet je docent bij de beoordeling.</p>
      )}
      <ul className={styles.strip}>
        {items.map((f) =>
          videoKinds.includes(f.kind) ? (
            <VideoItem
              key={f.path}
              file={f}
              onOpen={open}
              variant={variant}
              advies={config.videoAdvies}
            />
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
        aria-label={groot ? groot.naam : titel}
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

/** Wat de leerling doet met een video die de docent niet kan afspelen. */
export const VIDEO_ADVIES =
  'Komt hij van een iPhone, zet dan Instellingen, Camera, Formaten op Meest compatibel en neem hem opnieuw op, of neem hem op met de computer.';

/** De reden bij een video zonder beeld, met het advies van de cursus erachter. */
export function redenVoor(
  reden: GeenBeeld,
  variant: 'leerling' | 'docent',
  advies = VIDEO_ADVIES,
): string {
  const tekst = REDEN[reden][variant];
  return variant === 'leerling' && (reden === 'onspeelbaar' || reden === 'geen-beeld')
    ? `${tekst} ${advies}`
    : tekst;
}

/** Langer dan anderhalve minuut: dan zegt de strip het tegen de leerling. */
const LANG = 90;

/** Wat de strip zegt als er geen beeld is, voor de docent en voor de leerling. */
export const REDEN: Record<GeenBeeld, { docent: string; leerling: string }> = {
  onleesbaar: {
    docent: 'Het bestand is niet te lezen. Vraag de leerling hem opnieuw te uploaden.',
    leerling:
      'Het bestand is niet te lezen. Staat het in OneDrive of iCloud? Zet het eerst op deze computer en upload opnieuw.',
  },
  // Het advies erachter is per cursus (videoAdvies): een rijdende robot neem
  // je niet op met de computer.
  onspeelbaar: {
    docent: 'Deze browser speelt hem niet af.',
    leerling: 'Je docent kan deze video waarschijnlijk niet afspelen.',
  },
  'geen-beeld': {
    docent: 'Geen beeld: alleen geluid, of een beeld dat deze browser niet afspeelt.',
    leerling: 'Je docent ziet in deze video geen beeld.',
  },
  'te-traag': {
    docent: 'Geen voorbeeld: het maken duurde te lang. Klik om hem af te spelen.',
    leerling: 'Geen voorbeeld: het maken duurde te lang. Klik om hem af te spelen.',
  },
};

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

function VideoItem({
  file,
  onOpen,
  variant,
  advies,
}: {
  file: ProjectFile;
  advies?: string;
  onOpen: (g: Groot) => void;
  variant: 'leerling' | 'docent';
}) {
  const [url, setUrl] = useState<string | null>(null);
  const [beeld, setBeeld] = useState<VideoBeeld | null>(null);

  useEffect(() => {
    const blob = file.blob;
    if (!blob) return;
    const blobUrl = URL.createObjectURL(blob);
    setUrl(blobUrl);
    // Een andere video onder dezelfde naam (de volgende leerling): eerst stond
    // tot het nieuwe beeld klaar was dat van de vorige erbij, ook in de PDF.
    setBeeld(null);
    let weg = false;
    leesbaar(blob)
      .then((ok) =>
        ok ? stilBeeld(blobUrl) : { beeld: null, duur: null, reden: 'onleesbaar' as const },
      )
      .then((b) => {
        if (!weg) setBeeld(b);
      });
    return () => {
      weg = true;
      URL.revokeObjectURL(blobUrl);
    };
  }, [file.blob]);

  const duur = beeld?.duur != null ? `, ${duurTekst(beeld.duur)}` : '';
  // Een halve minuut is genoeg (zo staat het op de pagina); een video van drie
  // minuten ging eerst zonder opmerking mee.
  const telang =
    variant === 'leerling' && beeld?.duur != null && beeld.duur > LANG
      ? `Deze video duurt ${duurTekst(beeld.duur)}. Een halve minuut is genoeg.`
      : null;
  const reden =
    beeld && !beeld.beeld ? redenVoor(beeld.reden ?? 'onspeelbaar', variant, advies) : null;
  const label =
    beeld === null
      ? `Speel ${file.path} af (het voorbeeld wordt nog gemaakt)`
      : reden
        ? `Open ${file.path}. ${reden}`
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
          <>
            <img className={styles.foto} src={beeld.beeld} alt={`Beeld uit ${file.path}`} />
            <span className={styles.speel} aria-hidden="true">
              ▶
            </span>
          </>
        ) : (
          // Zonder beeld geen driehoek erover: daar stond eerst "Geen v▶beeld".
          <span className={`${styles.foto} ${styles.geenBeeld}`}>
            {beeld === null ? 'Video laden…' : 'Geen voorbeeld'}
          </span>
        )}
      </button>
      <span className={styles.naam}>
        {file.path} (video{duur})
      </span>
      {reden && <span className={styles.reden}>{reden}</span>}
      {telang && <span className={styles.reden}>{telang}</span>}
    </li>
  );
}
