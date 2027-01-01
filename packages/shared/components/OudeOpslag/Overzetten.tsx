import Link from '@docusaurus/Link';
import useDocusaurusContext from '@docusaurus/useDocusaurusContext';
import { type ChangeEvent, type ReactNode, useEffect, useState } from 'react';
import {
  BRON_NIEUW,
  type OudeOpslagRegels,
  leesBericht,
  oudeOrigin,
  schrijfplan,
} from '../../oude-opslag';
import { tekstVan } from '../../programmas/programmas';
import { type Telling, bewaar } from './bewaar';
import styles from './styles.module.css';

// Ontvangt het werk van het oude subdomein (oude-opslag/pagina/) en bewaart
// het onder de sleutels die de site nu gebruikt. Wat hier al staat, blijft:
// een leerling die op het nieuwe adres verder werkte, raakt niets kwijt.

const NIET_BEWAARD =
  'Opslaan in deze browser lukte niet. Sluit andere tabbladen van deze cursus en probeer het opnieuw. Je werk staat nog op het oude adres.';

type Stand =
  | { soort: 'wachten' }
  | { soort: 'bezig' }
  | ({ soort: 'klaar' } & Telling)
  | { soort: 'fout'; tekst: string };

/** Wat er gebeurde, in een zin. */
function uitkomst({ nieuw, bestond }: Telling): string {
  if (nieuw === 0 && bestond === 0) return 'Er stond geen werk om over te zetten.';
  if (nieuw === 0) return 'Alles stond hier al.';
  const erbij = bestond === 0 ? '' : `, ${bestond} ${bestond === 1 ? 'stond' : 'stonden'} hier al`;
  return `Overgezet: ${nieuw} ${nieuw === 1 ? 'item' : 'items'}${erbij}.`;
}

export default function Overzetten(): ReactNode {
  const { siteConfig } = useDocusaurusContext();
  const siteId = siteConfig.customFields?.siteId as string;
  const regels = siteConfig.customFields?.oudeOpslag as OudeOpslagRegels;
  const verwacht = oudeOrigin(siteId, window.location);
  const [stand, setStand] = useState<Stand>({ soort: 'wachten' });

  useEffect(() => {
    const opener = window.opener as Window | null;
    if (!opener) return;
    let afgehandeld = false;

    function onMessage(event: MessageEvent) {
      // Alleen de oude pagina die ons opende, op precies de oude origin.
      if (afgehandeld || event.origin !== verwacht || event.source !== opener) return;
      const gelezen = leesBericht(event.data, siteId, regels);
      if (!gelezen) return;
      afgehandeld = true;
      setStand({ soort: 'bezig' });
      bewaar(schrijfplan(gelezen, siteId, regels))
        .then((telling) => {
          setStand({ soort: 'klaar', ...telling });
          opener?.postMessage({ source: BRON_NIEUW, type: 'ontvangen', aantal: 1 }, verwacht);
        })
        .catch(() => setStand({ soort: 'fout', tekst: NIET_BEWAARD }));
    }

    window.addEventListener('message', onMessage);
    // targetOrigin: alleen een opener op de oude origin krijgt dit te zien.
    opener.postMessage({ source: BRON_NIEUW, type: 'klaar' }, verwacht);
    return () => window.removeEventListener('message', onMessage);
  }, [regels, siteId, verwacht]);

  async function kiesBestand(event: ChangeEvent<HTMLInputElement>) {
    const bestand = event.target.files?.[0];
    // Leeg, zodat hetzelfde bestand nog eens kiezen ook werkt.
    event.target.value = '';
    if (!bestand) return;
    setStand({ soort: 'bezig' });
    let gelezen: ReturnType<typeof leesBericht>;
    try {
      gelezen = leesBericht(JSON.parse(await tekstVan(bestand)), siteId, regels);
    } catch {
      setStand({ soort: 'fout', tekst: 'Dit bestand kon niet gelezen worden.' });
      return;
    }
    if (!gelezen) {
      setStand({
        soort: 'fout',
        tekst: `Dit bestand komt niet van het oude adres van deze cursus. Kies ${siteId}-werk.json.`,
      });
      return;
    }
    try {
      setStand({ soort: 'klaar', ...(await bewaar(schrijfplan(gelezen, siteId, regels))) });
    } catch {
      setStand({ soort: 'fout', tekst: NIET_BEWAARD });
    }
  }

  const oudeHost = new URL(verwacht).host;
  const labels = [...(regels.localStorage ?? []), ...(regels.indexedDB ?? [])].map((r) => r.label);

  return (
    <main className={styles.wrap}>
      <h1>Werk van het oude adres</h1>
      <p>
        Deze cursus stond eerst op <code>{oudeHost}</code>. Wat je daar bewaarde (
        {Array.from(new Set(labels)).join(', ').toLowerCase()}) staat nog in je browser, maar deze
        pagina kan er niet bij. Zo neem je het mee:
      </p>
      <ol className={styles.stappen}>
        <li>
          Open <a href={`${verwacht}/oud/overzetten/`}>de overzetpagina op het oude adres</a>, in
          dezelfde browser waarin je werkte.
        </li>
        <li>
          Klik daar op <strong>Zet over naar het nieuwe adres</strong>. Dit tabblad gaat dan open en
          neemt je werk over.
        </li>
      </ol>

      {/* Altijd in de DOM: een live-regio die pas verschijnt, wordt niet altijd voorgelezen. */}
      <output className={styles.status} aria-live="polite" hidden={stand.soort === 'wachten'}>
        {stand.soort === 'bezig' && 'Werk overzetten…'}
        {stand.soort === 'fout' && stand.tekst}
        {stand.soort === 'klaar' && (
          <>
            {uitkomst(stand)} <Link to="/">Terug naar de cursus</Link>
          </>
        )}
      </output>

      <div className={styles.bestand}>
        <label htmlFor="werkbestand">
          Heb je je werk gedownload als <code>{siteId}-werk.json</code>? Kies dat bestand:
        </label>
        <br />
        <input
          id="werkbestand"
          type="file"
          accept=".json,application/json"
          onChange={kiesBestand}
        />
      </div>
    </main>
  );
}
