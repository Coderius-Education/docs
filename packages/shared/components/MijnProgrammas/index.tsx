import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { bevestig, meld, vraag } from '../../dialoog';
import {
  type Programma,
  type Programmas,
  type Werk,
  downloadCode,
  leesBestand,
  schoneNaam,
  tekstVan,
} from '../../programmas/programmas';
import styles from './styles.module.css';

// Mijn programma's (issue 269): een knop in de balk van een speeltuin die een
// venster opent met de programma's die de leerling onder een naam bewaarde,
// en twee knoppen voor een .py-bestand op de computer. De code in de editor
// bewaart de speeltuin zelf al; dit is voor wie er meer dan één heeft.

export interface MijnProgrammasProps<W extends Werk> {
  programmas: Programmas<W>;
  /** Wat er nu in de editor staat. */
  huidig: W;
  /** De code van een werk (voor downloaden en vergelijken). */
  codeVan: (werk: W) => string;
  /** Een werk van een geopend .py-bestand. */
  werkVanCode: (code: string) => W;
  /** Staat er nog de startcode? Dan gaat er bij openen niets verloren. */
  isStart: boolean;
  onOpen: (werk: W) => void;
  /** Klasse voor de knop, om hem in de balk van de speeltuin te laten passen. */
  className?: string;
}

const DATUM = new Intl.DateTimeFormat('nl-NL', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
});

export default function MijnProgrammas<W extends Werk>({
  programmas,
  huidig,
  codeVan,
  werkVanCode,
  isStart,
  onOpen,
  className,
}: MijnProgrammasProps<W>) {
  const venster = useRef<HTMLDialogElement>(null);
  const kiezer = useRef<HTMLInputElement>(null);
  const titelId = useId();
  const [lijst, setLijst] = useState<Programma<W>[] | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  // De naam van het programma dat nu open staat: Bewaar stelt die voor.
  const [naam, setNaam] = useState('');

  const laad = useCallback(async () => {
    try {
      setLijst(await programmas.lijst());
      setFout(null);
    } catch {
      setLijst([]);
      setFout('Deze browser laat hier niets bewaren (een privévenster?). Download je programma.');
    }
  }, [programmas]);

  useEffect(() => {
    const el = venster.current;
    if (!el) return;
    // Esc of de knop Sluiten: de focus terug naar de knop in de balk.
    const dicht = () => setFout(null);
    el.addEventListener('close', dicht);
    return () => el.removeEventListener('close', dicht);
  }, []);

  const open = () => {
    void laad();
    venster.current?.showModal();
  };

  // Gaat er iets verloren als dit programma de plaats inneemt van wat er staat?
  const magVervangen = async (): Promise<boolean> => {
    const code = codeVan(huidig);
    if (isStart || (lijst ?? []).some((p) => codeVan(p.werk) === code)) return true;
    return bevestig(
      'Wat er nu in de editor staat, is niet als programma bewaard. Het gaat weg als je dit opent.',
      { titel: 'Dit programma openen?', bevestigLabel: 'Open', gevaarlijk: true },
    );
  };

  const bewaar = async () => {
    const gekozen = await vraag('Onder welke naam wil je dit programma bewaren?', {
      titel: 'Programma bewaren',
      bevestigLabel: 'Bewaar',
      standaard: naam,
      placeholder: 'Mijn spel',
      valideer: (w) => (schoneNaam(w) ? null : 'Geef het programma een naam.'),
    });
    if (gekozen === null) return;
    const bestaat = (lijst ?? []).some(
      (p) => p.naam.toLowerCase() === schoneNaam(gekozen).toLowerCase(),
    );
    if (
      bestaat &&
      gekozen.toLowerCase() !== naam.toLowerCase() &&
      !(await bevestig(
        `Er is al een programma ${schoneNaam(gekozen)}. Dit komt ervoor in de plaats.`,
        {
          titel: 'Vervangen?',
          bevestigLabel: 'Vervang',
          gevaarlijk: true,
        },
      ))
    )
      return;
    try {
      const p = await programmas.bewaar(gekozen, huidig);
      setNaam(p.naam);
      await laad();
    } catch {
      setFout('Bewaren lukte niet: deze browser laat hier niets bewaren, of de opslag is vol.');
    }
  };

  const openProgramma = async (p: Programma<W>) => {
    if (!(await magVervangen())) return;
    onOpen(p.werk);
    setNaam(p.naam);
    venster.current?.close();
  };

  const verwijder = async (p: Programma<W>) => {
    const zeker = await bevestig(`${p.naam} verdwijnt uit deze browser. Dat kan niet terug.`, {
      titel: 'Programma verwijderen?',
      bevestigLabel: 'Verwijder',
      gevaarlijk: true,
    });
    if (!zeker) return;
    let gelukt = true;
    try {
      await programmas.verwijder(p.id);
    } catch {
      gelukt = false;
    }
    // Eerst laden: dat haalt een oude melding weg, en deze ook.
    await laad();
    if (!gelukt) setFout('Verwijderen lukte niet.');
  };

  const openBestand = async (bestand: File) => {
    const gelezen = await leesBestand({
      name: bestand.name,
      size: bestand.size,
      text: () => tekstVan(bestand),
    });
    if ('fout' in gelezen) {
      await meld(gelezen.fout, { titel: 'Niet geopend' });
      return;
    }
    if (!(await magVervangen())) return;
    onOpen(werkVanCode(gelezen.code));
    setNaam(gelezen.naam);
    venster.current?.close();
  };

  return (
    <>
      <button type="button" className={className} onClick={open}>
        Mijn programma's
      </button>
      <dialog
        ref={venster}
        className={`coderius-dialoog ${styles.venster}`}
        aria-labelledby={titelId}
      >
        <div className={styles.kop}>
          <h2 id={titelId} className="coderius-dialoog__titel">
            Mijn programma's
          </h2>
          <button
            type="button"
            className="coderius-dialoog__knop"
            onClick={() => venster.current?.close()}
          >
            Sluiten
          </button>
        </div>
        <p className="coderius-dialoog__tekst">
          Ze staan in deze browser, op deze computer. Wil je een programma ergens anders gebruiken
          of inleveren, download het dan als .py-bestand.
        </p>
        <button
          type="button"
          className="coderius-dialoog__knop coderius-dialoog__knop--hoofd"
          onClick={() => void bewaar()}
        >
          Bewaar wat er nu staat
        </button>
        {fout && (
          <p className={styles.fout} role="alert">
            {fout}
          </p>
        )}
        {lijst === null ? (
          <p className={styles.leeg}>Laden…</p>
        ) : lijst.length === 0 ? (
          <p className={styles.leeg}>Je hebt nog geen programma's bewaard.</p>
        ) : (
          <ul className={styles.lijst}>
            {lijst.map((p) => (
              <li key={p.id} className={styles.rij}>
                <span className={styles.naam}>{p.naam}</span>
                <span className={styles.datum}>{DATUM.format(p.bewaardOp)}</span>
                <button
                  type="button"
                  className="coderius-dialoog__knop"
                  onClick={() => void openProgramma(p)}
                  aria-label={`Open ${p.naam}`}
                >
                  Open
                </button>
                <button
                  type="button"
                  className={`coderius-dialoog__knop ${styles.gevaar}`}
                  onClick={() => void verwijder(p)}
                  aria-label={`Verwijder ${p.naam}`}
                >
                  Verwijder
                </button>
              </li>
            ))}
          </ul>
        )}
        <div className={styles.voet}>
          <button
            type="button"
            className="coderius-dialoog__knop"
            onClick={() => downloadCode(naam || 'programma', codeVan(huidig))}
          >
            Download als .py
          </button>
          <button
            type="button"
            className="coderius-dialoog__knop"
            onClick={() => kiezer.current?.click()}
          >
            Open een .py-bestand
          </button>
          <input
            ref={kiezer}
            type="file"
            accept=".py,.pyw,.txt,text/x-python,text/plain"
            hidden
            onChange={(e) => {
              const bestand = e.target.files?.[0];
              // Leeg, zodat hetzelfde bestand nog eens kiezen ook werkt.
              e.target.value = '';
              if (bestand) void openBestand(bestand);
            }}
          />
        </div>
      </dialog>
    </>
  );
}
