import Link from '@docusaurus/Link';
import { useDoc, useDocsSidebar } from '@docusaurus/plugin-content-docs/client';
import clsx from 'clsx';
import type { CSSProperties, ReactElement } from 'react';
import { useEffect, useState } from 'react';
import { isGelukt } from '../Gelukt/opslag';
import {
  OVER,
  PLEKKEN,
  type Plek,
  type Stap,
  kaartVoor,
  nummerVan,
  reeks,
  richting,
  verbindingen,
} from './route';
import styles from './styles.module.css';
import { START, VOORTGANG } from './voortgang';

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

type Item = { type: string; href?: string; docId?: string; items?: Item[] };

/** Het adres van elke les in de sidebar, op doc-id. */
function adressen(items: Item[], uit = new Map<string, string>()): Map<string, string> {
  for (const item of items) {
    if (item.docId && item.href) uit.set(item.docId, item.href);
    if (item.items) adressen(item.items, uit);
  }
  return uit;
}

/**
 * Wat er al werkt en wat deze stap erbij legt (voortgang.ts). Een stap waar
 * deze op bouwt, krijgt een vinkje als de leerling hem bij Gelukt afvinkte;
 * pas na het laden, zodat de HTML van de build en de eerste render gelijk zijn.
 */
function Voortgang({ id }: { id: string }): ReactElement | null {
  const sidebar = useDocsSidebar();
  const [, ververs] = useState(0);
  const [geladen, zetGeladen] = useState(false);
  useEffect(() => {
    zetGeladen(true);
    const opnieuw = () => ververs((n) => n + 1);
    window.addEventListener('coderius-gelukt', opnieuw);
    window.addEventListener('storage', opnieuw);
    return () => {
      window.removeEventListener('coderius-gelukt', opnieuw);
      window.removeEventListener('storage', opnieuw);
    };
  }, []);
  const v = VOORTGANG[id];
  if (!v) return null;
  const adres = adressen((sidebar?.items ?? []) as unknown as Item[]);
  return (
    <dl className={styles.voortgang}>
      <div className={styles.regel}>
        <dt className={styles.label}>Al gelukt</dt>
        <dd className={styles.waarde}>
          {v.bouwtOp.length === 0 ? (
            START
          ) : (
            <ul className={styles.gelukt}>
              {v.bouwtOp.map((eerder) => {
                const href = adres.get(eerder);
                const af = geladen && href !== undefined && isGelukt(href);
                return (
                  <li key={eerder} data-af={af ? 'ja' : 'nee'}>
                    <span
                      className={styles.teken}
                      aria-hidden="true"
                      title={
                        geladen
                          ? af
                            ? 'Afgevinkt bij Gelukt'
                            : 'Nog niet afgevinkt bij Gelukt'
                          : undefined
                      }
                    >
                      {af ? '✓' : '○'}
                    </span>
                    {VOORTGANG[eerder].werkt}{' '}
                    {href && <Link to={href}>les {nummerVan(eerder)}</Link>}
                    {/* Pas na het laden: de HTML van de build weet niet wat
                        de leerling afvinkte, en zei anders bij iedereen
                        "nog niet afgevinkt". */}
                    {geladen && (
                      <span className={styles.srOnly}>
                        {af ? ', afgevinkt' : ', nog niet afgevinkt'}
                      </span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </dd>
      </div>
      <div className={clsx(styles.regel, styles.nu)}>
        <dt className={styles.label}>Nu erbij</dt>
        <dd className={styles.waarde}>
          <span className={styles.plus} aria-hidden="true">
            +
          </span>{' '}
          {v.erbij}
        </dd>
      </div>
    </dl>
  );
}

function InDeLes(): ReactElement | null {
  const { metadata } = useDoc();
  const kaart = kaartVoor(metadata.id);
  if (!kaart) return null;
  const { les, vakken } = kaart;
  const stappen = les.stappen ?? [];
  return (
    <section
      className={styles.kaart}
      aria-label="Deze stap: wat al werkt, wat erbij komt, waar je typt"
    >
      <Voortgang id={metadata.id} />
      <div className={styles.raster}>
        <Groepen />
        <ul className={styles.vakken}>
          {vakken.map(({ plek, stand, zin }) => (
            <li key={plek} className={styles.vak} data-plek={plek} data-stand={stand}>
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
