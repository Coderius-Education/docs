import type { Fout } from '@coderius/shared/components/FoutMelding';
import { type Plek, foutVan } from '@coderius/shared/components/FoutMelding/web';
import { Monitor, Smartphone, Tablet } from 'lucide-react';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { RunContext, Runner, RunnerHostProps } from '../types';
import { UITLEG_WEB } from '../uitleg';
import { APPARATEN, type Apparaat, schaal } from './apparaten';
import { MESSAGE_SOURCE, bouwDoc } from './buildDoc';
import { Bezoek, linkDoel } from './navigatie';
import styles from './styles.module.css';

/** Wat de preview over de bezochte pagina weet (session.data.bezoek). */
interface BezoekData {
  pagina: string;
  terugNaar: string | null;
}

/** Waar het token van een document komt; in het sjabloon zonder token. */
const TOKEN_PLEK = '\u0000token\u0000';

export function createWebRunner(): Runner {
  // Iedere runner-instantie filtert berichten op een eigen token, zodat
  // meerdere web-editors op één pagina elkaars console niet vervuilen.
  const token = Math.random().toString(36).slice(2);
  // En elk document dat het voorbeeld toont, een eigen nummer erbij: een
  // timer van de vorige pagina die nog afgaat terwijl de nieuwe laadt, gaf
  // anders zijn fout als de eerste van de nieuwe pagina, met een regel uit
  // de kaart van de nieuwe (en de echte eerste fout kwam dan niet meer).
  let documentNr = 0;
  let docToken = '';
  let huidig: Pick<RunContext, 'files' | 'emit' | 'setData' | 'meldFout'> | null = null;
  // Waar elke regel van het getoonde document vandaan komt (bouwDoc): de
  // browser noemt bij een fout de regel in het document.
  let plek: (docRegel: number) => Plek | null = () => null;
  // De melding boven de editor toont de eerste fout van deze pagina: een
  // fout daarna is vaak een gevolg van de eerste.
  let gemeld = false;
  // Het document dat er staat, en zijn eerste fout.
  let laatsteDoc = '';
  // Het document zonder token, om te zien of het hetzelfde is.
  let laatsteSjabloon = '';
  let laatsteFout: Fout | null = null;
  // Op welke pagina het voorbeeld staat: het startbestand, of een pagina
  // waar de leerling via een link naartoe klikte (zie navigatie.ts).
  const bezoek = new Bezoek();

  /** Toont de pagina; true als het een nieuw document is. */
  const toon = (pad: string): boolean => {
    if (!huidig) return false;
    // Is het document hetzelfde als dat er staat (de leerling typte in een
    // ander bestand), dan houdt het zijn nummer: met een nieuw nummer was de
    // tekst anders, laadde het voorbeeld opnieuw en was wat de leerling in
    // zijn pagina had ingevuld weg. De run begon zonder melding; de fout van
    // de pagina die blijft staan, geldt nog.
    // Eén keer bouwen, met een plek voor het token: het document kan groot
    // zijn (plaatjes als data-URL), en een run komt na elke pauze in het typen.
    const gebouwd = bouwDoc(huidig.files, pad, TOKEN_PLEK);
    plek = gebouwd.plek;
    const nieuw = !docToken || gebouwd.doc !== laatsteSjabloon;
    if (nieuw) {
      documentNr += 1;
      docToken = `${token}-${documentNr}`;
      laatsteSjabloon = gebouwd.doc;
      laatsteDoc = gebouwd.doc.split(TOKEN_PLEK).join(docToken);
      gemeld = false;
      laatsteFout = null;
    }
    huidig.meldFout?.(laatsteFout);
    huidig.setData('srcdoc', laatsteDoc);
    const data: BezoekData = { pagina: pad, terugNaar: bezoek.terugNaar };
    huidig.setData('bezoek', data);
    return nieuw;
  };

  const terug = () => {
    if (!huidig) return;
    huidig.emit({ kind: 'clear' });
    toon(bezoek.terug());
  };

  const onMessage = (event: MessageEvent) => {
    const data = event.data;
    // Alleen het document dat er nu staat: wat de vorige pagina nog stuurt
    // (een console-regel, een fout uit een timer), hoort daar.
    if (!data || data.source !== MESSAGE_SOURCE || data.token !== docToken) return;
    if (data.type === 'navigate' && typeof data.href === 'string') {
      if (!huidig) return;
      const doel = linkDoel(bezoek.pagina, data.href, huidig.files);
      if ('fout' in doel) {
        huidig.emit({ kind: 'stderr', text: `${doel.fout}\n` });
        return;
      }
      // Net als een browser: een nieuwe pagina begint met een lege console.
      huidig.emit({ kind: 'clear' });
      toon(bezoek.ga(doel.pad));
      return;
    }
    if (data.type === 'fout') {
      if (!huidig || gemeld) return;
      gemeld = true;
      laatsteFout = foutVan(data, plek);
      huidig.meldFout?.(laatsteFout);
      return;
    }
    if (data.type !== 'console') return;
    const text = `${data.text}\n`;
    huidig?.emit({
      kind: data.level === 'error' || data.level === 'warn' ? 'stderr' : 'stdout',
      text,
    });
  };

  const ICONEN = { desktop: Monitor, tablet: Tablet, telefoon: Smartphone } as const;

  function PreviewComponent({ session, apparaten }: RunnerHostProps): ReactNode {
    const srcdoc = (session.data.srcdoc as string) ?? '';
    const stand = session.data.bezoek as BezoekData | undefined;
    const [apparaat, setApparaat] = useState<Apparaat>(APPARATEN[0]);
    const ruimteRef = useRef<HTMLDivElement>(null);
    const [ruimte, setRuimte] = useState({ breedte: 0, hoogte: 0 });

    // Meet het paneel, zodat een tablet of telefoon er verkleind in past.
    useEffect(() => {
      const el = ruimteRef.current;
      if (!el || typeof ResizeObserver === 'undefined') return;
      const meet = () => setRuimte({ breedte: el.clientWidth, hoogte: el.clientHeight });
      meet();
      const waarnemer = new ResizeObserver(meet);
      waarnemer.observe(el);
      return () => waarnemer.disconnect();
    }, []);

    const maat = apparaten ? apparaat.maat : null;
    // Het paneel heeft rondom een halve rem marge om het apparaat heen.
    const MARGE = 16;
    const factor = maat
      ? schaal(maat, { breedte: ruimte.breedte - MARGE, hoogte: ruimte.hoogte - MARGE })
      : 1;

    const iframe = (
      <iframe
        className={maat ? styles.apparaatFrame : styles.preview}
        style={
          maat
            ? { width: maat.breedte, height: maat.hoogte, transform: `scale(${factor})` }
            : undefined
        }
        title="Voorbeeld van je website"
        // allow-modals zodat alert() en prompt() uit de les gewoon werken.
        // allow-popups zodat target="_blank" een tabblad opent, en
        // allow-popups-to-escape-sandbox zodat dat tabblad niet de sandbox
        // erft (opaque origin, SecurityError op localStorage: de meeste sites
        // doen het dan niet). Géén allow-same-origin: de code van de leerling
        // blijft van de editor af.
        sandbox="allow-scripts allow-modals allow-popups allow-popups-to-escape-sandbox"
        srcDoc={srcdoc}
      />
    );

    return (
      <div className={styles.kolom}>
        {apparaten && (
          <fieldset className={styles.apparaatBalk} aria-label="Voorbeeld tonen als">
            {APPARATEN.map((a) => {
              const Icoon = ICONEN[a.id];
              return (
                <button
                  key={a.id}
                  type="button"
                  className={styles.apparaatKnop}
                  aria-pressed={a.id === apparaat.id}
                  title={
                    a.maat ? `${a.label}: ${a.maat.breedte} × ${a.maat.hoogte}` : 'Volle breedte'
                  }
                  onClick={() => setApparaat(a)}
                >
                  <Icoon aria-hidden="true" size={14} />
                  {a.label}
                </button>
              );
            })}
            {maat && (
              <span className={styles.apparaatMaat}>
                {maat.breedte} × {maat.hoogte}
                {factor < 1 && `, ${Math.round(factor * 100)}%`}
              </span>
            )}
          </fieldset>
        )}
        {stand?.terugNaar !== null && stand?.terugNaar !== undefined && (
          // De leerling volgde een link naar een ander bestand; de Terug-knop
          // van de browser werkt niet in een srcdoc-iframe, dus hier een eigen.
          <div className={styles.balk}>
            <span>
              Je bekijkt <code>{stand.pagina}</code>
            </span>
            <button type="button" className={styles.balkKnop} onClick={terug}>
              ← Terug naar {stand.terugNaar}
            </button>
          </div>
        )}
        {/* Eén gemeten paneel, of er nu een apparaat gekozen is of niet. */}
        <div ref={ruimteRef} className={maat ? styles.apparaatRuimte : styles.volleRuimte}>
          {maat ? (
            // Het iframe krijgt de echte maat van het apparaat, zodat @media
            // aanslaat, en wordt verkleind; de doos eromheen neemt de
            // verkleinde maat aan, zodat hij netjes in het midden staat.
            <div
              className={styles.apparaatDoos}
              style={{ width: maat.breedte * factor, height: maat.hoogte * factor }}
            >
              {iframe}
            </div>
          ) : (
            iframe
          )}
        </div>
      </div>
    );
  }

  return {
    id: 'web',
    label: 'Website',
    languages: { html: 'html', css: 'css', js: 'javascript', json: 'json', svg: 'xml' },
    capabilities: { stop: false, preview: true, connect: false, autoRun: true },
    foutUitleg: UITLEG_WEB,

    async init(onState) {
      window.addEventListener('message', onMessage);
      onState('ready');
    },

    async run(ctx: RunContext) {
      huidig = ctx;
      // Verse console bij een nieuw document: oude logs horen bij het oude.
      // Blijft het document hetzelfde (de leerling typte in een bestand dat
      // deze pagina niet gebruikt), dan laadt het voorbeeld niet opnieuw, en
      // blijft wat de pagina bij het laden in de console zette staan.
      const vorige = laatsteDoc;
      const nieuw = toon(bezoek.bijRun(ctx.entry, ctx.files));
      if (nieuw || !vorige) ctx.emit({ kind: 'clear' });
    },

    // Een ander project: niets van de pagina van het vorige telt nog. Twee
    // projecten die hetzelfde document bouwen (het startproject), kregen
    // anders de fout van het vorige.
    reset() {
      docToken = '';
      laatsteDoc = '';
      laatsteSjabloon = '';
      laatsteFout = null;
      gemeld = false;
    },

    dispose() {
      huidig = null;
      window.removeEventListener('message', onMessage);
    },

    PreviewComponent,
  };
}
