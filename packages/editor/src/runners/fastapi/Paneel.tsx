import Keuzelijst from '@coderius/shared/components/Keuzelijst';
import clsx from 'clsx';
import { type FormEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import type { OutputEvent } from '../types';
import {
  BRON,
  bouwPagina,
  cssVerwijzingen,
  eigenPad,
  formulierVerzoek,
  hulpbronnen,
  leesBericht,
} from './pagina';
import styles from './styles.module.css';
import {
  type Antwoord,
  type Api,
  type Endpoint,
  type Verzoek,
  adresVoor,
  antwoordSoort,
  endpointBij,
  heeftQuery,
  kop,
  metBody,
  metQuery,
  mooieJson,
  padVan,
  statusNaam,
  statusSoort,
  statusUitleg,
  volgAdres,
} from './verzoek';

/** Wat de runner na Uitvoeren aan het paneel doorgeeft (session.data.fastapi). */
export interface Stand {
  /** Telt op bij elke run: het paneel weet zo dat de app opnieuw is gestart. */
  versie: number;
  /** De app en zijn endpoints, of null als hij niet startte. */
  api: Api | null;
  /** Waarom er geen app is, in een zin voor de leerling. */
  melding: string | null;
}

export interface PaneelProps {
  stand: Stand | undefined;
  /** Stuurt een verzoek naar de app; null als er geen app (meer) draait. */
  stuur(verzoek: Verzoek): Promise<Antwoord | null>;
  /** Zet iets in de uitvoer (de console van een pagina). */
  meld(ev: OutputEvent): void;
}

const METHODES = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
/** Zo vaak volgt het paneel een redirect, zoals een browser dat doet. */
const MAX_VOLGEN = 5;

interface Getoond {
  verzoek: Verzoek;
  antwoord: Antwoord;
}

function Methode({ methode }: { methode: string }): ReactNode {
  return <span className={clsx(styles.methode, styles[`m${methode}`])}>{methode}</span>;
}

/**
 * Het paneel API: een adresbalk met de methode, de endpoints van de app, en
 * het antwoord op het laatste verzoek. Een HTML-antwoord is te zien als
 * pagina, waarin links, formulieren en fetch bij de app uitkomen.
 */
export default function Paneel({ stand, stuur, meld }: PaneelProps): ReactNode {
  const [methode, setMethode] = useState('GET');
  const [adres, setAdres] = useState('/');
  const [body, setBody] = useState('');
  const [getoond, setGetoond] = useState<Getoond | null>(null);
  const [pagina, setPagina] = useState<string | null>(null);
  const [fout, setFout] = useState<string | null>(null);
  const [bezig, setBezig] = useState(false);
  const [tab, setTab] = useState<'body' | 'headers'>('body');
  const [alsBron, setAlsBron] = useState(false);

  // Elke pagina heeft een eigen token: een fetch van de vorige pagina (een
  // setInterval die nog liep) krijgt dan geen antwoord meer, in plaats van
  // dat zijn antwoord bij de nieuwe pagina aankomt.
  const token = useRef('');
  // Telt de pagina's: een nieuw iframe per antwoord, ook als de HTML gelijk
  // bleef. Een pagina die haar gegevens met fetch haalt, liet na opnieuw
  // uitvoeren anders de gegevens van de vorige server staan.
  const [ronde, setRonde] = useState(0);
  const iframe = useRef<HTMLIFrameElement | null>(null);
  // De laatste stand voor wat buiten de render om loopt (berichten van de
  // pagina, een nieuwe run).
  const nu = useRef({ methode, adres, body, getoond, stuur, meld });
  nu.current = { methode, adres, body, getoond, stuur, meld };
  // Alleen het laatste verzoek mag het paneel vullen.
  const beurt = useRef(0);

  const api = stand?.api ?? null;

  /** Stuurt een verzoek en volgt redirects, zoals een browser. */
  const metVolgen = useCallback(async (eerste: Verzoek): Promise<Getoond | null> => {
    let verzoek = eerste;
    for (let stap = 0; ; stap++) {
      const antwoord = await nu.current.stuur(verzoek);
      if (!antwoord) return null;
      const verder = stap < MAX_VOLGEN ? volgAdres(antwoord, verzoek.pad) : null;
      if (!verder) return { verzoek, antwoord };
      // 307 en 308 houden de methode en de body, de rest wordt een GET.
      const zelfde = antwoord.status === 307 || antwoord.status === 308;
      verzoek = zelfde ? { ...verzoek, pad: verder } : { methode: 'GET', pad: verder };
    }
  }, []);

  /** Bouwt van een HTML-antwoord de pagina voor het iframe. */
  const bouw = useCallback(
    async (g: Getoond): Promise<{ doc: string; token: string } | null> => {
      if (antwoordSoort(g.antwoord) !== 'html' || g.antwoord.tekst === undefined) return null;
      const html = g.antwoord.tekst;
      const bronnen: Record<string, Antwoord> = {};
      const haal = async (pad: string) => {
        if (pad in bronnen) return;
        const gehaald = await metVolgen({ methode: 'GET', pad });
        if (gehaald) bronnen[pad] = gehaald.antwoord;
      };
      for (const pad of hulpbronnen(html, g.verzoek.pad)) {
        await haal(pad);
        // Wat een stylesheet van de app zelf ophaalt: een achtergrond, een lettertype.
        const css = bronnen[pad];
        const isCss = css?.tekst !== undefined && (kop(css, 'content-type') ?? '').includes('css');
        if (isCss) for (const dieper of cssVerwijzingen(css.tekst ?? '', pad)) await haal(dieper);
      }
      for (const stijl of html.match(/<style[^>]*>[\s\S]*?<\/style>/gi) ?? []) {
        for (const dieper of cssVerwijzingen(stijl, g.verzoek.pad)) await haal(dieper);
      }
      const nieuw = Math.random().toString(36).slice(2);
      return { doc: bouwPagina(html, g.verzoek.pad, bronnen, nieuw), token: nieuw };
    },
    [metVolgen],
  );

  /**
   * Eén verzoek vanuit het paneel. `volg`: een redirect volgen (een klik in
   * de pagina) of hem laten zien (de knop Verstuur).
   */
  const verstuur = useCallback(
    async (verzoek: Verzoek, volg: boolean, houdBalk = false) => {
      const mijn = ++beurt.current;
      setFout(null);
      setBezig(true);
      try {
        const g = volg
          ? await metVolgen(verzoek)
          : await nu.current.stuur(verzoek).then((a) => (a ? { verzoek, antwoord: a } : null));
        if (mijn !== beurt.current) return;
        if (!g) {
          setGetoond(null);
          setPagina(null);
          setFout('Je app draait niet. Druk op Uitvoeren om hem te starten.');
          return;
        }
        const gebouwd = await bouw(g);
        if (mijn !== beurt.current) return;
        token.current = gebouwd?.token ?? '';
        setGetoond(g);
        setPagina(gebouwd?.doc ?? null);
        setRonde((r) => r + 1);
        // Na opnieuw uitvoeren blijft staan wat de leerling klaarzette (een
        // POST met zijn body), ook als het antwoord dat herhaald werd een
        // GET was.
        if (!houdBalk) {
          setMethode(g.verzoek.methode);
          setAdres(g.verzoek.pad);
        }
        setTab('body');
      } finally {
        if (mijn === beurt.current) setBezig(false);
      }
    },
    [bouw, metVolgen],
  );

  const kies = (e: Endpoint) => {
    setMethode(e.methode);
    setAdres(adresVoor(e));
    setBody(e.body ?? '');
    setFout(null);
  };

  const verzend = (e: FormEvent) => {
    e.preventDefault();
    if (!api) return;
    const soort = endpointBij(api.endpoints, methode, adres)?.bodySoort;
    const gemaakt = metBody(methode, padVan(adres), body, soort === 'formulier' ? soort : 'json');
    if ('fout' in gemaakt) setFout(gemaakt.fout);
    else void verstuur(gemaakt.verzoek, false);
  };

  // Een nieuwe run is een server die opnieuw start. Bij de eerste keer staat
  // het eerste endpoint klaar; een GET gaat meteen, zodat Uitvoeren iets laat
  // zien. Daarna herhaalt het paneel een GET (zoals een pagina herladen), en
  // maakt het een ander antwoord leeg: dat is van de vorige server.
  const versie = stand?.versie;
  const gezien = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (versie === undefined || versie === gezien.current) return;
    const eerste = gezien.current === undefined;
    gezien.current = versie;
    beurt.current++;
    setBezig(false);
    setFout(null);
    if (!api) {
      setGetoond(null);
      setPagina(null);
      return;
    }
    const vorige = nu.current.getoond;
    if (eerste || !vorige) {
      const begin = api.endpoints[0];
      setGetoond(null);
      setPagina(null);
      if (!begin || !eerste) return;
      setMethode(begin.methode);
      setAdres(adresVoor(begin));
      setBody(begin.body ?? '');
      if (begin.methode === 'GET') void verstuur({ methode: 'GET', pad: adresVoor(begin) }, false);
      return;
    }
    if (vorige.verzoek.methode === 'GET') void verstuur(vorige.verzoek, false, true);
    else {
      setGetoond(null);
      setPagina(null);
    }
  }, [versie, api, verstuur]);

  // Berichten van de pagina in het iframe: een klik op een link, een
  // formulier, een fetch, de console.
  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (!iframe.current || e.source !== iframe.current.contentWindow) return;
      const bericht = leesBericht(e.data, token.current);
      if (!bericht) return;
      const hier = nu.current.getoond?.verzoek.pad ?? '/';
      if (bericht.type === 'console') {
        const erg = bericht.level === 'error' || bericht.level === 'warn';
        nu.current.meld({ kind: erg ? 'stderr' : 'stdout', text: `${bericht.text}\n` });
        return;
      }
      if (bericht.type === 'extern') {
        nu.current.meld({
          kind: 'system',
          text: `Een link naar een andere site opent hier niet: ${bericht.href}\n`,
        });
        return;
      }
      const pad = eigenPad(bericht.href, hier) ?? hier;
      if (bericht.type === 'ga') {
        void verstuur({ methode: 'GET', pad }, true);
        return;
      }
      if (bericht.type === 'formulier') {
        void verstuur(formulierVerzoek(bericht.methode, pad, bericht.data), true);
        return;
      }
      const bron = e.source as Window;
      const mijnToken = token.current;
      void metVolgen({
        methode: bericht.methode,
        pad,
        headers: bericht.headers,
        body: bericht.body ?? undefined,
      }).then((g) => {
        bron.postMessage(
          {
            source: BRON,
            token: mijnToken,
            type: 'antwoord',
            id: bericht.id,
            status: g?.antwoord.status ?? 503,
            headers: g?.antwoord.headers ?? [],
            tekst: g?.antwoord.tekst ?? '',
            base64: g?.antwoord.base64,
          },
          '*',
        );
      });
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [metVolgen, verstuur]);

  if (!stand) {
    return (
      <div className={styles.paneel}>
        <p className={styles.leeg}>
          Druk op Uitvoeren om je app te starten. Daarna stuur je hier verzoeken naar je endpoints.
        </p>
      </div>
    );
  }
  if (!api) {
    return (
      <div className={styles.paneel}>
        <p className={styles.leeg}>{stand.melding ?? 'Je app is niet gestart.'}</p>
      </div>
    );
  }

  const gekozen = endpointBij(api.endpoints, methode, adres);
  const query = gekozen?.parameters.filter((p) => p.plek === 'query') ?? [];
  const inPad = gekozen?.parameters.filter((p) => p.plek === 'path') ?? [];
  const soort = getoond ? antwoordSoort(getoond.antwoord) : null;
  const verder = getoond ? volgAdres(getoond.antwoord, getoond.verzoek.pad) : null;
  const uitleg = getoond ? statusUitleg(getoond.antwoord.status) : null;

  return (
    <div className={styles.paneel}>
      <form className={styles.balk} onSubmit={verzend}>
        <Keuzelijst
          className={styles.kiesMethode}
          label="Methode"
          waarde={methode}
          opties={METHODES.map((m) => ({ waarde: m, label: m }))}
          onKies={setMethode}
        />
        <input
          className={styles.adres}
          aria-label="Adres"
          value={adres}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => setAdres(e.target.value)}
        />
        <button type="submit" className={styles.verstuur} disabled={bezig}>
          Verstuur
        </button>
      </form>

      {api.endpoints.length === 0 ? (
        <p className={styles.hint}>
          Je app heeft nog geen endpoints. Maak er een met <code>@{api.naam}.get("/")</code> boven
          een functie.
        </p>
      ) : (
        <ul className={styles.endpoints} aria-label="Endpoints">
          {api.endpoints.map((e) => (
            <li key={`${e.methode} ${e.pad}`}>
              <button
                type="button"
                className={styles.endpoint}
                aria-pressed={e === gekozen}
                title={e.titel || undefined}
                onClick={() => kies(e)}
              >
                <Methode methode={e.methode} />
                <span className={styles.pad}>{e.pad}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      {(inPad.length > 0 || query.length > 0) && (
        <ul className={styles.parameters} aria-label="Parameters van dit endpoint">
          {inPad.map((p) => (
            <li key={p.naam}>
              <code>{p.naam}</code>: {p.soort}, in het pad
            </li>
          ))}
          {query.map((p) => (
            <li key={p.naam}>
              <code>{p.naam}</code>: {p.soort}, {p.verplicht ? 'verplicht' : 'mag erbij'} na het
              vraagteken
              {!heeftQuery(adres, p.naam) && (
                <button
                  type="button"
                  className={styles.erbij}
                  onClick={() => setAdres(metQuery(adres, p.naam, p.voorbeeld))}
                >
                  Zet erbij
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {methode !== 'GET' && gekozen?.bodySoort === 'bestand' && (
        <p className={styles.hint}>
          Dit endpoint verwacht een bestand. Een bestand uploaden kan vanuit dit paneel niet.
        </p>
      )}
      {methode !== 'GET' && gekozen?.bodySoort !== 'bestand' && (
        <label className={styles.body}>
          <span>
            {gekozen?.bodySoort === 'formulier'
              ? 'Body (formulier, een veld per regel)'
              : 'Body (JSON)'}
          </span>
          <textarea
            value={body}
            rows={Math.min(8, Math.max(3, body.split('\n').length))}
            spellCheck={false}
            onChange={(e) => setBody(e.target.value)}
          />
        </label>
      )}

      {fout && (
        <p className={styles.fout} role="alert">
          {fout}
        </p>
      )}

      <section className={styles.antwoord} aria-label="Antwoord" aria-live="polite">
        {!getoond ? (
          <p className={styles.leeg}>
            {bezig ? 'Wachten op je app…' : 'Kies een endpoint en druk op Verstuur.'}
          </p>
        ) : (
          <>
            <div className={styles.kop}>
              <span className={clsx(styles.status, styles[statusSoort(getoond.antwoord.status)])}>
                {statusNaam(getoond.antwoord.status)}
              </span>
              <span className={styles.maat}>
                {getoond.antwoord.ms} ms, {getoond.antwoord.bytes} bytes
              </span>
              <span className={styles.tabs}>
                {soort === 'html' && tab === 'body' && (
                  <button
                    type="button"
                    className={styles.tab}
                    aria-pressed={alsBron}
                    onClick={() => setAlsBron(!alsBron)}
                  >
                    Toon de HTML
                  </button>
                )}
                <button
                  type="button"
                  className={styles.tab}
                  aria-pressed={tab === 'headers'}
                  onClick={() => setTab(tab === 'headers' ? 'body' : 'headers')}
                >
                  Headers
                </button>
              </span>
            </div>
            {uitleg && <p className={styles.hint}>{uitleg}</p>}
            {verder && (
              <p className={styles.hint}>
                Dit antwoord stuurt je door naar <code>{verder}</code>.{' '}
                <button
                  type="button"
                  className={styles.erbij}
                  onClick={() => void verstuur({ methode: 'GET', pad: verder }, true)}
                >
                  Ga erheen
                </button>
              </p>
            )}
            {tab === 'headers' ? (
              <dl className={styles.headers}>
                {getoond.antwoord.headers.map(([naam, waarde], i) => (
                  // Een header kan twee keer voorkomen (set-cookie).
                  // biome-ignore lint/suspicious/noArrayIndexKey: de lijst verandert niet.
                  <div key={i}>
                    <dt>{naam}</dt>
                    <dd>{waarde}</dd>
                  </div>
                ))}
              </dl>
            ) : soort === 'html' && !alsBron && pagina !== null ? (
              <iframe
                ref={iframe}
                className={styles.pagina}
                title="De pagina van je app"
                // Geen allow-same-origin: de pagina blijft van de editor af.
                sandbox="allow-scripts allow-modals allow-forms"
                srcDoc={pagina}
                key={ronde}
              />
            ) : soort === 'beeld' ? (
              <div className={styles.beeld}>
                <img
                  alt={`Het plaatje op ${getoond.verzoek.pad}`}
                  src={
                    getoond.antwoord.base64 !== undefined
                      ? `data:${kop(getoond.antwoord, 'content-type')};base64,${getoond.antwoord.base64}`
                      : `data:${kop(getoond.antwoord, 'content-type')},${encodeURIComponent(getoond.antwoord.tekst ?? '')}`
                  }
                />
              </div>
            ) : soort === 'leeg' ? (
              <p className={styles.leeg}>Dit antwoord heeft geen body.</p>
            ) : soort === 'anders' ? (
              <p className={styles.leeg}>
                Dit antwoord is geen tekst ({kop(getoond.antwoord, 'content-type') ?? 'onbekend'}).
              </p>
            ) : (
              <pre className={styles.tekst}>
                {soort === 'json'
                  ? mooieJson(getoond.antwoord.tekst ?? '')
                  : (getoond.antwoord.tekst ?? '')}
              </pre>
            )}
          </>
        )}
      </section>
    </div>
  );
}
