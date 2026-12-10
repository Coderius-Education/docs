import { useDoc } from '@docusaurus/plugin-content-docs/client';
import clsx from 'clsx';
import type { CSSProperties, ReactElement } from 'react';
import {
  OVER,
  PLEKKEN,
  type Plek,
  type Stap,
  kaartVoor,
  reeks,
  richting,
  verbindingen,
} from './route';
import styles from './styles.module.css';

// "Waar ben je?": de vier plekken van de route Online zetten (Windows en
// Ubuntu op je laptop, GitHub en je server op internet). In een les staat
// bovenaan de plek waar je typt, met de prompt waaraan je hem herkent, waar
// je project staat, en een pijl voor wat deze les van de ene plek naar de
// andere brengt. Op de startpagina (`overzicht`) staan alle verbindingen van
// de route. De gegevens staan in route.ts.

const KOLOM: Record<Plek, number> = { windows: 1, ubuntu: 2, github: 3, server: 4 };

function Commando({ stap }: { stap: Stap }): ReactElement {
  return (
    <>
      {stap.wat}
      {stap.wat && stap.met && ' '}
      {stap.met && <code>{stap.met}</code>}
    </>
  );
}

/** Een pijl onder de vakken, van de kolom van `van` naar die van `naar`. */
function Pijl({ stap }: { stap: Stap }): ReactElement {
  const a = KOLOM[stap.van];
  const b = KOLOM[stap.naar];
  const stijl = {
    gridColumn: `${Math.min(a, b)} / ${Math.max(a, b) + 1}`,
    '--k': Math.abs(a - b) + 1,
  } as CSSProperties;
  return (
    <div
      className={styles.pijl}
      style={stijl}
      aria-hidden="true"
      data-richting={b > a ? 'rechts' : 'links'}
    >
      <span className={styles.pijlTekst}>
        <Commando stap={stap} />
      </span>
    </div>
  );
}

// De groepen staan boven de vakken voor het oog; een schermlezer hoort het
// bij elk vak zelf ("Windows, op je laptop").
function Groepen(): ReactElement {
  return (
    <>
      <span className={clsx(styles.groep, styles.laptop)} aria-hidden="true">
        Je laptop
      </span>
      <span className={clsx(styles.groep, styles.internet)} aria-hidden="true">
        Op internet
      </span>
    </>
  );
}

function Naam({ plek }: { plek: Plek }): ReactElement {
  return (
    <>
      {OVER[plek].naam}
      <span className={styles.srOnly}>
        , {OVER[plek].waar === 'laptop' ? 'op je laptop' : 'op internet'}:
      </span>
    </>
  );
}

function Overzicht(): ReactElement {
  return (
    <section className={clsx(styles.kaart, styles.overzicht)} aria-label="De plekken van de route">
      <div className={styles.raster}>
        <Groepen />
        <ul className={styles.vakken}>
          {PLEKKEN.map((plek) => (
            <li key={plek} className={styles.vak} data-plek={plek}>
              <span className={styles.naam}>
                <Naam plek={plek} />
              </span>
              <span className={styles.zin}>
                {plek === 'github' ? 'in je browser' : <code>{OVER[plek].herken}</code>}
              </span>
            </li>
          ))}
        </ul>
      </div>
      <table className={styles.verbindingen}>
        <thead>
          <tr>
            <th>Wat</th>
            <th>Van, naar</th>
            <th>In les</th>
          </tr>
        </thead>
        <tbody>
          {verbindingen().map(({ stap, lessen }) => (
            <tr key={`${stap.van}-${stap.naar}-${stap.met}-${stap.wat}`}>
              <td>
                <Commando stap={stap} />
              </td>
              <td>{richting(stap)}</td>
              <td>{reeks(lessen)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function InDeLes(): ReactElement | null {
  const { metadata } = useDoc();
  const kaart = kaartVoor(metadata.id);
  if (!kaart) return null;
  const { les, vakken } = kaart;
  const stappen = les.stappen ?? [];
  return (
    <section className={styles.kaart} aria-label="Waar ben je?">
      <div className={styles.raster}>
        <Groepen />
        <ul className={styles.vakken}>
          {vakken.map(({ plek, stand, zin }) => (
            <li
              key={plek}
              className={styles.vak}
              data-plek={plek}
              data-stand={stand}
              title={stand === 'hier' ? 'Hier typ je in deze les' : undefined}
            >
              <span className={styles.naam}>
                <Naam plek={plek} />
                {stand === 'hier' && <span className={styles.srOnly}> hier typ je,</span>}
              </span>
              {zin && (
                <span className={styles.zin}>{stand === 'hier' ? <code>{zin}</code> : zin}</span>
              )}
            </li>
          ))}
        </ul>
        {stappen.map((stap) => (
          <Pijl key={`${stap.van}-${stap.naar}-${stap.met}`} stap={stap} />
        ))}
      </div>
      {stappen.length > 0 && (
        <p className={styles.stappen}>
          Deze les:{' '}
          {stappen.map((stap, i) => (
            <span key={`${stap.van}-${stap.naar}-${stap.met}`}>
              {i > 0 && ', dan '}
              <Commando stap={stap} /> {richting(stap)}
            </span>
          ))}
          .
        </p>
      )}
    </section>
  );
}

export default function WaarBenJe({
  overzicht = false,
}: {
  /** Alle plekken en verbindingen van de route, voor de startpagina. */
  overzicht?: boolean;
}): ReactElement | null {
  return overzicht ? <Overzicht /> : <InDeLes />;
}
