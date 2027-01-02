import Keuzelijst from '@coderius/shared/components/Keuzelijst';
import clsx from 'clsx';
import { type FormEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import type { OutputEvent } from '../types';
import { type Pot, bewaarCookies, cookieHeader, httpOnlyNamen, metCookies } from './cookies';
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
  isAndereSite,
  kop,
  metBody,
  metQuery,
  methodeBijVerstuur,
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
  /** De code is veranderd sinds de laatste run. */
  verouderd?: boolean;
  /** De databases in het project, en ze weggooien (de bestandenlijst toont ze niet). */
  databases?: {
    lijst(): Promise<string[]>;
    weg(naam: string): Promise<void>;
    /** Zegt wanneer de databases veranderd kunnen zijn buiten het paneel om (een script). */
    luister?(f: () => void): () => void;
  };
}

const METHODES = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'];
/** Zo vaak volgt het paneel een redirect, zoals een browser dat doet. */
const MAX_VOLGEN = 5;

interface Getoond {
  verzoek: Verzoek;
  antwoord: Antwoord;
  /** Het antwoord kwam van een klik of een formulier in de pagina. */
  vanPagina?: boolean;
}

function Methode({ methode }: { methode: string }): ReactNode {
  return <span className={clsx(styles.methode, styles[`m${methode}`])}>{methode}</span>;
}

/**
 * Het paneel API: een adresbalk met de methode, de endpoints van de app, en
 * het antwoord op het laatste verzoek. Een HTML-antwoord is te zien als
 * pagina, waarin links, formulieren en fetch bij de app uitkomen.
 */
export default function Paneel({
  stand,
  stuur,
  meld,
  verouderd,
  databases,
}: PaneelProps): ReactNode {
  const [methode, setMethode] = useState('GET');
  const [dbs, setDbs] = useState<string[]>([]);
  const [adres, setAdres] = useState('/');
  const [body, setBody] = useState('');
  const [getoond, setGetoond] = useState<Getoond | null>(null);
  // Na elke run en elk antwoord: welke databases er nu zijn.
  const versieNu = stand?.versie;
  // Na een script: dat maakte misschien een database.
  const [naScript, setNaScript] = useState(0);
  useEffect(() => databases?.luister?.(() => setNaScript((n) => n + 1)), [databases]);
  // biome-ignore lint/correctness/useExhaustiveDependencies: versie en antwoord zeggen alleen wanneer.
  useEffect(() => {
    let weg = false;
    void databases?.lijst().then((l) => {
      if (!weg) setDbs(l);
    });
    return () => {
      weg = true;
    };
  }, [databases, versieNu, getoond, naScript]);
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
  // Een nieuw antwoord schuift in beeld: met een body en een paar regels
  // uitleg erboven stond het anders onder de rand van het paneel.
  const antwoordRef = useRef<HTMLElement | null>(null);
  // Kwam het verzoek uit de pagina (een klik op een link, een formulier), dan
  // had die pagina de focus. De nieuwe pagina is een nieuw iframe: zonder dit
  // stond de focus na elke klik weer bovenaan het document.
  const uitPagina = useRef(false);
  useEffect(() => {
    if (ronde === 0) return;
    antwoordRef.current?.scrollIntoView?.({ block: 'nearest' });
    if (uitPagina.current) iframe.current?.focus();
    uitPagina.current = false;
  }, [ronde]);
  // De laatste stand voor wat buiten de render om loopt (berichten van de
  // pagina, een nieuwe run).
  const nu = useRef({ methode, adres, body, getoond, stuur, meld });
  nu.current = { methode, adres, body, getoond, stuur, meld };
  // Alleen het laatste verzoek mag het paneel vullen.
  const beurt = useRef(0);

  const api = stand?.api ?? null;
  // De laatste pagina die in beeld was (een GET met HTML): daar staat het
  // formulier waar de leerling na Uitvoeren weer bij wil zijn.
  const laatstePagina = useRef<Verzoek | null>(null);

  // De cookies van de app, zoals een browser ze bewaart: wat een antwoord
  // zet, gaat bij elk volgend verzoek mee (uit het paneel, een klik, een
  // formulier, een fetch). Ze overleven Uitvoeren, zoals in een browser.
  const pot = useRef<Pot>(new Map());
  const zend = useCallback(async (verzoek: Verzoek): Promise<Antwoord | null> => {
    const antwoord = await nu.current.stuur(metCookies(verzoek, pot.current));
    if (antwoord) bewaarCookies(pot.current, antwoord.headers);
    return antwoord;
  }, []);

  /** Stuurt een verzoek en volgt redirects, zoals een browser. */
  const metVolgen = useCallback(
    async (eerste: Verzoek): Promise<Getoond | null> => {
      let verzoek = eerste;
      for (let stap = 0; ; stap++) {
        const antwoord = await zend(verzoek);
        if (!antwoord) return null;
        const verder = stap < MAX_VOLGEN ? volgAdres(antwoord, verzoek.pad) : null;
        if (!verder) return { verzoek, antwoord };
        // 307 en 308 houden de methode en de body, de rest wordt een GET.
        const zelfde = antwoord.status === 307 || antwoord.status === 308;
        verzoek = zelfde ? { ...verzoek, pad: verder } : { methode: 'GET', pad: verder };
      }
    },
    [zend],
  );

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
      const zichtbaar = cookieHeader(pot.current, true) ?? '';
      return {
        doc: bouwPagina(html, g.verzoek.pad, bronnen, nieuw, zichtbaar, httpOnlyNamen(pot.current)),
        token: nieuw,
      };
    },
    [metVolgen],
  );

  /**
   * Eén verzoek vanuit het paneel. `volg`: een redirect volgen (een klik in
   * de pagina) of hem laten zien (de knop Verstuur).
   */
  const verstuur = useCallback(
    async (verzoek: Verzoek, volg: boolean, houdBalk = false, vanPagina = false) => {
      const mijn = ++beurt.current;
      setFout(null);
      setBezig(true);
      try {
        const g = volg
          ? await metVolgen(verzoek)
          : await zend(verzoek).then((a) => (a ? { verzoek, antwoord: a } : null));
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
        setGetoond({ ...g, vanPagina });
        setPagina(gebouwd?.doc ?? null);
        if (gebouwd && g.verzoek.methode === 'GET') laatstePagina.current = g.verzoek;
        setRonde((r) => r + 1);
        // Na opnieuw uitvoeren blijft staan wat de leerling klaarzette (een
        // POST met zijn body), ook als het antwoord dat herhaald werd een
        // GET was.
        if (!houdBalk) {
          // Na een klik of een formulier in de pagina is de balk een
          // adresbalk: het adres waar je bent, en een GET. Met de POST van
          // het formulier erin gaf "ga naar /groet" uit de les 422 of 405,
          // want het adres stond er al en Verstuur stuurde de POST opnieuw.
          setMethode(vanPagina ? 'GET' : g.verzoek.methode);
          setAdres(g.verzoek.pad);
          if (vanPagina) methodeGekozen.current = false;
          klaar.current = vanPagina ? null : { methode: g.verzoek.methode, pad: g.verzoek.pad };
        }
        setTab('body');
      } finally {
        if (mijn === beurt.current) setBezig(false);
      }
    },
    [bouw, metVolgen, zend],
  );

  const kies = (e: Endpoint) => {
    // Een endpoint aanklikken is geen keuze voor de methode: wie daarna een
    // ander adres typt, krijgt een GET, zoals in een adresbalk.
    methodeGekozen.current = false;
    klaar.current = { methode: e.methode, pad: padVan(adresVoor(e)) };
    setMethode(e.methode);
    setAdres(padVan(adresVoor(e)));
    setBody(e.body ?? '');
    setFout(null);
    aangeraakt.current = true;
  };

  const verzend = (e: FormEvent) => {
    e.preventDefault();
    if (!api || bezig) return;
    aangeraakt.current = true;
    if (isAndereSite(adres)) {
      setFout('Dit paneel bereikt alleen je eigen app. Typ een pad, zoals /boeken.');
      return;
    }
    // Een adres dat geen endpoint is (een pagina uit static/), is een GET,
    // zoals in de adresbalk van een browser. In een project waarvan het eerste
    // endpoint een POST is, stond de methode nog op POST, en kreeg de leerling
    // bij "open /static/formulier.html" een melding over JSON. Alleen voor
    // een bestand (een naam met een extensie), en alleen als het paneel de
    // endpoints kent: een POST naar een verborgen route blijft een POST.
    const m = methodeBijVerstuur(api, methode, adres, {
      klaar: klaar.current,
      methodeGekozen: methodeGekozen.current,
    });
    if (m !== methode) setMethode(m);
    const soort = endpointBij(api.endpoints, m, adres)?.bodySoort;
    const gemaakt = metBody(m, padVan(adres), body, soort === 'formulier' ? soort : 'json');
    if ('fout' in gemaakt) setFout(gemaakt.fout);
    else void verstuur(gemaakt.verzoek, false);
  };

  // Een nieuwe run is een server die opnieuw start. Bij de eerste keer staat
  // het eerste endpoint klaar; een GET gaat meteen, zodat Uitvoeren iets laat
  // zien. Daarna herhaalt het paneel een GET (zoals een pagina herladen), en
  // maakt het een ander antwoord leeg: dat is van de vorige server.
  const versie = stand?.versie;
  const gezien = useRef<number | undefined>(undefined);
  // Heeft de leerling zelf iets gekozen of verstuurd? Zo niet (de eerste run
  // gaf een fout, of er was nog geen app), dan staat na een run die lukt het
  // eerste endpoint klaar, zoals bij een eerste run zonder fout.
  const aangeraakt = useRef(false);
  // Koos de leerling de methode zelf in de lijst, en welk verzoek stond er
  // klaar (na Uitvoeren, een klik op een endpoint, een antwoord)? Een adres
  // dat bij dat endpoint hoort, houdt zijn methode; een ander adres is een
  // GET, tenzij de leerling de methode zelf koos (methodeBijVerstuur).
  const methodeGekozen = useRef(false);
  const klaar = useRef<{ methode: string; pad: string } | null>(null);
  // Wat er in beeld stond toen een run mislukte. Na een tikfout en de
  // reparatie staat dezelfde pagina er dan weer, in plaats van "Kies een
  // endpoint en druk op Verstuur".
  const voorDeFout = useRef<Getoond | null>(null);
  // Geen stand meer: een ander project (reset van de sessie). Het paneel
  // blijft gemount als dat ook een FastAPI-project is, en hield dan het
  // adres, de body en het antwoord van het vorige: na Uitvoeren ging de GET
  // van project A naar de app van project B.
  const leeg = stand === undefined;
  useEffect(() => {
    if (!leeg) return;
    beurt.current++;
    gezien.current = undefined;
    aangeraakt.current = false;
    methodeGekozen.current = false;
    klaar.current = null;
    voorDeFout.current = null;
    laatstePagina.current = null;
    token.current = '';
    pot.current = new Map();
    setMethode('GET');
    setAdres('/');
    setBody('');
    setGetoond(null);
    setPagina(null);
    setFout(null);
    setBezig(false);
    setTab('body');
    setAlsBron(false);
  }, [leeg]);
  useEffect(() => {
    if (versie === undefined || versie === gezien.current) return;
    gezien.current = versie;
    beurt.current++;
    setBezig(false);
    setFout(null);
    if (!api) {
      voorDeFout.current = nu.current.getoond ?? voorDeFout.current;
      setGetoond(null);
      setPagina(null);
      return;
    }
    const vorige = nu.current.getoond ?? voorDeFout.current;
    voorDeFout.current = null;
    // Een app met een limiet krijgt niets vanzelf: elk verzoek telt mee.
    const vanzelf = !api.beperkt;
    // Een GET naar een adres dat de nieuwe app niet meer kent (de leerling
    // verving zijn endpoints), herhaalt het paneel niet: het eerste beeld na
    // Uitvoeren was dan een 404 van een app die goed draait.
    const kanHerhalen =
      vorige?.verzoek.methode === 'GET' &&
      (antwoordSoort(vorige.antwoord) === 'html' ||
        endpointBij(api.endpoints, 'GET', vorige.verzoek.pad) !== null);
    if (vorige && kanHerhalen && vanzelf) {
      void verstuur(vorige.verzoek, false, true);
      return;
    }
    // Het antwoord in beeld kwam van een formulier in de pagina (een POST).
    // Na een reparatie in de template en Uitvoeren wil de leerling weer bij
    // dat formulier staan; er stond POST /groet met een lege body, en wie dan
    // op Verstuur drukte, kreeg 422.
    if (vorige?.vanPagina && laatstePagina.current && vanzelf) {
      void verstuur(laatstePagina.current, false);
      return;
    }
    // Met een limiet blijft in de balk staan waar de leerling was: Verstuur
    // haalt het op, als één verzoek dat hij zelf telt.
    const terug =
      vorige?.vanPagina && laatstePagina.current
        ? laatstePagina.current
        : kanHerhalen
          ? vorige?.verzoek
          : undefined;
    if (!vanzelf && terug) {
      setGetoond(null);
      setPagina(null);
      klaar.current = { methode: terug.methode, pad: terug.pad };
      setMethode(terug.methode);
      setAdres(terug.pad);
      setBody(terug.body ?? '');
      return;
    }
    setGetoond(null);
    setPagina(null);
    // Een ander antwoord (een POST) is van de vorige server. Wat de leerling
    // in de balk klaarzette (een methode, een adres, een body), blijft staan
    // zolang de nieuwe app dat endpoint kent: ook als het antwoord in beeld
    // een GET was die er niet meer is, en ook als er nog geen antwoord was.
    const klaargezet =
      aangeraakt.current &&
      endpointBij(api.endpoints, nu.current.methode, nu.current.adres) !== null;
    // Zonder lijst (openapi_url=None) zet het paneel geen endpoint klaar dat
    // de leerling niet zelf kent: alleen de voorpagina, zoals een browser.
    const begin = api.verborgen
      ? api.endpoints.find((e) => e.methode === 'GET' && e.pad === '/')
      : api.endpoints[0];
    if (!begin || klaargezet) return;
    const pad = padVan(adresVoor(begin));
    methodeGekozen.current = false;
    klaar.current = { methode: begin.methode, pad };
    setMethode(begin.methode);
    setAdres(pad);
    setBody(begin.body ?? '');
    if (begin.methode === 'GET' && vanzelf) void verstuur({ methode: 'GET', pad }, false);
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
      if (bericht.type === 'cookie') {
        // document.cookie = "..." in een script van de pagina.
        if (typeof bericht.tekst === 'string') {
          bewaarCookies(pot.current, [['set-cookie', bericht.tekst]], true);
        }
        return;
      }
      if (bericht.type === 'extern') {
        nu.current.meld({
          kind: 'system',
          text: `Een link naar een andere site opent hier niet: ${bericht.href}\n`,
        });
        return;
      }
      const href = typeof bericht.href === 'string' ? bericht.href : '';
      const eigen = eigenPad(href, hier);
      // Een formulier of een fetch naar een andere site gaat niet naar de
      // eigen app: <form action="https://www.google.com/search"> stuurde
      // zijn velden anders als GET /?q=... naar de app van de leerling.
      const elders = eigen === null && /^([a-z][a-z0-9+.-]*:|\/\/)/i.test(href.trim());
      if (elders && bericht.type !== 'fetch') {
        const wat = bericht.type === 'formulier' ? 'Een formulier' : 'Een link';
        nu.current.meld({
          kind: 'system',
          text: `${wat} naar een andere site ${bericht.type === 'formulier' ? 'verstuurt' : 'opent'} hier niet: ${href}\n`,
        });
        return;
      }
      const pad = eigen ?? hier;
      if (bericht.type === 'ga') {
        uitPagina.current = true;
        void verstuur({ methode: 'GET', pad }, true, false, true);
        return;
      }
      if (bericht.type === 'formulier') {
        uitPagina.current = true;
        void verstuur(formulierVerzoek(bericht.methode, pad, bericht.data), true, false, true);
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
  const uitleg = getoond ? statusUitleg(getoond.antwoord) : null;
  // Het antwoord in beeld hoort bij een ander verzoek dan er in de balk staat
  // (de leerling koos een ander endpoint, of typt een nieuw adres).
  const anders =
    getoond !== null &&
    (getoond.verzoek.methode !== methode || getoond.verzoek.pad !== padVan(adres));
  const buitenDeApp =
    getoond !== null && getoond.antwoord.status >= 300 && getoond.antwoord.status < 400 && !verder
      ? kop(getoond.antwoord, 'location')
      : null;
  const isDocs = getoond !== null && /^\/(docs|redoc)\b/.test(getoond.verzoek.pad);
  const zonderStreep = api.endpoints.find((e) => !e.pad.startsWith('/'));

  return (
    <div className={styles.paneel}>
      <form className={styles.balk} onSubmit={verzend}>
        <Keuzelijst
          className={styles.kiesMethode}
          label="Methode"
          waarde={methode}
          opties={METHODES.map((m) => ({ waarde: m, label: m }))}
          onKies={(m) => {
            aangeraakt.current = true;
            methodeGekozen.current = true;
            setMethode(m);
          }}
        />
        <input
          className={styles.adres}
          aria-label="Adres"
          value={adres}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => {
            aangeraakt.current = true;
            setAdres(e.target.value);
          }}
        />
        {/* aria-disabled en niet disabled: een knop die uitgaat terwijl hij de
            focus heeft, raakt in sommige browsers zijn focus kwijt. */}
        <button type="submit" className={styles.verstuur} aria-disabled={bezig}>
          Verstuur
        </button>
      </form>

      {verouderd && (
        <output className={styles.verouderd}>
          Je code is veranderd. Druk op Uitvoeren om de nieuwe versie te starten.
        </output>
      )}
      {/* De balk en de melding erboven blijven staan; de rest schuift. Met alles
          in één schuivend vak stonden de methode en "Je code is veranderd"
          boven de rand zodra het paneel naar het antwoord schoof. */}
      <div className={styles.rol}>
        {zonderStreep && (
          <p className={styles.hint}>
            Een pad begint met een schuine streep: <code>"/{zonderStreep.pad}"</code>, niet{' '}
            <code>"{zonderStreep.pad}"</code>.
          </p>
        )}
        {api.verborgen ? (
          <p className={styles.hint}>
            Je app geeft zijn lijst met endpoints niet meer (<code>openapi_url=None</code>). Typ
            zelf een adres, zoals thuis in de browser, en druk op Verstuur.
          </p>
        ) : api.zonderSchema ? (
          <p className={styles.hint}>
            Je app draait, maar de lijst met endpoints kon niet gemaakt worden; de fout staat in de
            uitvoer. Typ zelf een adres en druk op Verstuur.
          </p>
        ) : api.endpoints.length === 0 ? (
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

        {!api.verborgen && (inPad.length > 0 || query.length > 0) && (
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
                    onClick={() => {
                      aangeraakt.current = true;
                      setAdres(metQuery(adres, p.naam, p.voorbeeld));
                    }}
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
              onChange={(e) => {
                aangeraakt.current = true;
                setBody(e.target.value);
              }}
            />
          </label>
        )}

        {fout && (
          <p className={styles.fout} role="alert">
            {fout}
          </p>
        )}

        {/* Voor een schermlezer: alleen dat er gewacht wordt en welke status
          er kwam. De hele sectie Antwoord als live-regio las bij elk verzoek
          de hele body voor. */}
        <output className="coderius-alleen-lezer">
          {bezig
            ? 'Wachten op je app…'
            : getoond
              ? `Antwoord: ${statusNaam(getoond.antwoord.status)}`
              : ''}
        </output>

        <section ref={antwoordRef} className={styles.antwoord} aria-label="Antwoord">
          {!getoond ? (
            <p className={styles.leeg}>
              {bezig
                ? 'Wachten op je app…'
                : api && (api.verborgen || api.zonderSchema || api.endpoints.length === 0)
                  ? // Zonder lijst valt er niets te kiezen (Handleiding uitzetten).
                    'Typ een adres en druk op Verstuur.'
                  : 'Kies een endpoint en druk op Verstuur.'}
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
              {anders && (
                <p className={styles.hint}>
                  {bezig ? 'Wachten op je app… ' : ''}Dit is het antwoord op{' '}
                  <code>
                    {getoond.verzoek.methode} {getoond.verzoek.pad}
                  </code>
                  .
                </p>
              )}
              {uitleg && <p className={styles.hint}>{uitleg}</p>}
              {buitenDeApp && (
                <p className={styles.hint}>
                  Dit antwoord stuurt je door naar <code>{buitenDeApp}</code>. Dat is een andere
                  site; die opent hier niet.
                </p>
              )}
              {isDocs && (
                <p className={styles.hint}>
                  Deze pagina van FastAPI haalt haar opmaak van een andere site. Lukt dat niet, dan
                  blijft ze leeg. De endpoints van je app staan hierboven.
                </p>
              )}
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
              {/* De pagina blijft gemount achter Headers en Toon de HTML: een
                nieuw iframe was een pagina die opnieuw laadt, en wat de
                leerling erin had gedaan was dan weg. */}
              {soort === 'html' && pagina !== null && (
                <iframe
                  ref={iframe}
                  className={styles.pagina}
                  title="De pagina van je app"
                  // Geen allow-same-origin: de pagina blijft van de editor af.
                  sandbox="allow-scripts allow-modals allow-forms"
                  srcDoc={pagina}
                  hidden={tab === 'headers' || alsBron}
                  key={ronde}
                />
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
              ) : soort === 'html' && !alsBron && pagina !== null ? null : soort === 'beeld' ? (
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
                  Dit antwoord is geen tekst ({kop(getoond.antwoord, 'content-type') ?? 'onbekend'}
                  ).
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
        {dbs.length > 0 && databases && (
          <section className={styles.databases} aria-label="Databases">
            <span>Databases in de browser:</span>
            {dbs.map((naam) => (
              <span key={naam} className={styles.database}>
                <code>{naam}</code>
                <button
                  type="button"
                  onClick={() =>
                    void databases
                      .weg(naam)
                      .then(() => databases.lijst())
                      .then(setDbs)
                  }
                >
                  Gooi weg
                </button>
              </span>
            ))}
          </section>
        )}
      </div>
    </div>
  );
}
