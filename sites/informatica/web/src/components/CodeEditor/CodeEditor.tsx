import EditorHulp, { sneltoetsenCodeMirror } from '@coderius/shared/components/EditorHulp';
import FoutMelding, { type Fout } from '@coderius/shared/components/FoutMelding';
import type { Plek } from '@coderius/shared/components/FoutMelding/web';
import { useInLesTab } from '@coderius/shared/components/LesTabs';
import { HulpKeuze, HulpVak, type Weergave } from '@coderius/shared/components/LesTabs/Hulp';
import { hulpBreedte, useLesHulp } from '@coderius/shared/components/LesTabs/paneel';
import { bevestig } from '@coderius/shared/dialoog';
import { type OpslagStand, useOpslag } from '@coderius/shared/oefenveld/useOpslag';
import BrowserOnly from '@docusaurus/BrowserOnly';
import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { FOUT_UITLEG } from '../../data/foutuitleg';
import styles from './CodeEditor.module.css';
import { PreviewPane } from './PreviewPane';
import { bouwDoc, buildDoc } from './buildDoc';
import { foutVan } from './fout';
import { type Tab, regelInTab } from './foutregel';
import { heeftJavaScript } from './heeftJs';
import { VoorbeeldNavigatie } from './navigatie';
import { type OnderzoekVraag, stukken } from './onderzoek';
import { type Opdracht, opdrachtBoven } from './opdracht';
import { type Code, opslag as veldOpslag } from './opslag';
import { MIN_HOOGTE, meetRuimte, pasHoogte } from './pasHoogte';
import { useDebounce } from './useDebounce';
import { kanVolledigScherm, schermStand } from './volledigScherm';

const EditorPane = lazy(() => import('./EditorPane').then((mod) => ({ default: mod.EditorPane })));

// Het scrollslot telt hoe vaak het gezet is. Er staan vier oefenvelden op een
// js-basics-pagina; zou elk exemplaar zijn eigen vorige waarde bewaren en
// terugzetten, dan kan een tweede veld `hidden` opslaan als "de vorige stand"
// en dat bij het sluiten terugzetten. De pagina blijft dan onscrollbaar tot je
// ververst.
let scrollSloten = 0;
let overflowVoorSlot = '';

function zetScrollSlot(aan: boolean): void {
  if (aan) {
    if (scrollSloten === 0) {
      overflowVoorSlot = document.body.style.overflow;
      document.body.style.overflow = 'hidden';
    }
    scrollSloten += 1;
    return;
  }
  scrollSloten = Math.max(0, scrollSloten - 1);
  if (scrollSloten === 0) document.body.style.overflow = overflowVoorSlot;
}

/**
 * Lager wordt een veld met een melding erboven niet: de balk met de
 * bestanden en een regel of vijf code. Zonder melding is de ondergrens
 * MIN_HOOGTE; met de melding erbij stond een veld op die ondergrens onder de
 * rand van het scherm.
 */
export const MIN_MET_MELDING = 170;

// Vanaf deze breedte staan code en voorbeeld naast elkaar; smaller staan ze
// onder elkaar (zie de media query in CodeEditor.module.css).
const BREED = '(min-width: 769px)';

/** Of het scherm breed genoeg is voor code en voorbeeld naast elkaar. */
function useBreed(): boolean {
  const [breed, setBreed] = useState(() => window.matchMedia(BREED).matches);
  useEffect(() => {
    const mq = window.matchMedia(BREED);
    const bij = () => setBreed(mq.matches);
    bij();
    mq.addEventListener('change', bij);
    return () => mq.removeEventListener('change', bij);
  }, []);
  return breed;
}

const TAB_LABELS: Record<Tab, string> = {
  html: 'index.html',
  css: 'style.css',
  javascript: 'script.js',
};

interface CodeEditorProps {
  initialHtml?: string;
  initialCss?: string;
  initialJs?: string;
  height?: string;
  livePreview?: boolean;
  debounceMs?: number;
  /** Gestapeld: code bovenaan, uitvoer en console eronder over de volle
   *  breedte (js-basics); zonder deze prop staan editor en preview naast
   *  elkaar (html-css). Gestapeld groeit de editor mee met de code, met
   *  `height` als maximum. */
  stacked?: boolean;
  /** Maximumhoogte van het voorbeeld in gestapelde vorm; het voorbeeld
   *  groeit tot dit maximum mee met zijn inhoud. */
  previewHeight?: string;
  /** De onderzoeksvragen van de les (Investigate). Ze staan in het veld,
   *  boven de code, zodat de leerling niet tussen vraag en code hoeft te
   *  scrollen; elk antwoord klapt uit. Tekst tussen backticks wordt code. */
  onderzoek?: OnderzoekVraag[];
}

function CodeEditorInner({
  initialHtml = '',
  initialCss = '',
  initialJs = '',
  height = '420px',
  livePreview = true,
  debounceMs = 600,
  stacked = false,
  previewHeight = '340px',
  onderzoek,
}: CodeEditorProps) {
  const [activeTab, setActiveTab] = useState<Tab>('html');
  // De tabbladen die al open zijn geweest: alleen die hebben een editor. Een
  // pagina met vier velden had anders twaalf editors bij het laden.
  const [geopend, setGeopend] = useState<ReadonlySet<Tab>>(() => new Set<Tab>(['html']));
  useEffect(() => {
    setGeopend((oud) => (oud.has(activeTab) ? oud : new Set([...oud, activeTab])));
  }, [activeTab]);
  const [html, setHtml] = useState(initialHtml);
  const [css, setCss] = useState(initialCss);
  const [js, setJs] = useState(initialJs);
  // De id waaraan dit veld de berichten van zijn eigen voorbeeld herkent; zie
  // buildDoc waarom dat niet met e.source kan.
  const [veldId] = useState(() => Math.random().toString(36).slice(2));
  const [srcDoc, setSrcDoc] = useState(() =>
    livePreview ? buildDoc(initialHtml, initialCss, initialJs, veldId) : '',
  );
  const [consoleLogs, setConsoleLogs] = useState<{ level: string; text: string }[]>([]);
  // De eerste fout sinds de pagina in het voorbeeld laadde, voor de melding
  // boven het veld (FoutMelding): de soort, de regel in het bestand van de
  // leerling en links naar de uitleg. Alleen in een veld met een Run-knop:
  // daar draait de code als de leerling dat vraagt. In een veld dat meeloopt
  // met het typen is halve code telkens een fout, en sprong de melding (en de
  // editor eronder) op en neer; daar staat de fout alleen in de console.
  const [fout, setFout] = useState<Fout | null>(null);
  const meldingRef = useRef<HTMLDivElement | null>(null);
  // Bij een regel van het document in het voorbeeld de regel in een bestand
  // van de leerling (bouwDoc); hoort bij de srcDoc die Run zette.
  const plekRef = useRef<(docRegel: number) => Plek | null>(() => null);
  const [previewInhoud, setPreviewInhoud] = useState<number | null>(null);
  // Het oefenveld staat in de contentkolom van Docusaurus, en die is
  // begrensd: op een laptop van 1440px is de editor ~490px en het voorbeeld
  // 327px, smaller dan een telefoon. Voor een Make-opdracht is dat te krap.
  const [uitgeklapt, setUitgeklapt] = useState(false);
  // Echt volledig scherm naast Groter: ook de adresbalk en de tabs weg. De
  // stand volgt alleen `fullscreenchange`, want de browser beslist zelf
  // wanneer hij eindigt (Esc, F11, de melding bovenin).
  const [volledig, setVolledig] = useState(false);
  const [kanVolledig] = useState(() => kanVolledigScherm(document, document.documentElement));
  const groot = uitgeklapt || volledig;
  const stand = schermStand(uitgeklapt, volledig);
  const containerRef = useRef<HTMLDivElement>(null);
  const werkvlakRef = useRef<HTMLDivElement>(null);

  // In een les-tabblad moet het paneel op het scherm passen. Daar
  // staan code en voorbeeld op een breed scherm altijd naast elkaar, ook in
  // een veld dat anders gestapeld is, en krijgt het veld de hoogte die op het
  // scherm overblijft (pasHoogte.ts). Buiten een tabblad verandert er niets.
  const inTab = useInLesTab();
  // De tip en het antwoord van de opdracht staan op de plek van het voorbeeld
  // (Hulp.tsx, <LesVeld> zet ze om het veld): de code van de leerling blijft
  // ernaast staan. Als uitklapblok onder het veld kreeg een open antwoord
  // alleen de ruimte die het veld overliet. Een antwoord is hier vaak een
  // fragment, dus het veld voert het niet uit.
  const hulp = useLesHulp();
  const [weergave, setWeergave] = useState<Weergave>('uitvoer');
  const breed = useBreed();
  const naastElkaar = inTab && breed;
  const gestapeld = stacked && !naastElkaar;
  const [passend, setPassend] = useState<number | null>(null);
  const [veldBreedte, setVeldBreedte] = useState<number | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: bij een andere fout opnieuw meten; het effect leest de melding uit zijn ref
  useLayoutEffect(() => {
    const werkvlak = werkvlakRef.current;
    const paneel = werkvlak?.closest<HTMLElement>('[data-les-tab]');
    // Op Groter vult het veld het scherm; de maat van de les geldt dan niet,
    // en hij blijft staan voor als het veld weer sluit.
    if (!naastElkaar || groot || !werkvlak || !paneel) return;
    const meet = () => {
      if (werkvlak.clientWidth > 0) setVeldBreedte(werkvlak.clientWidth);
      const ruimte = meetRuimte(werkvlak, paneel, Number.parseInt(height, 10));
      // De melding bij een fout staat boven het werkvlak en gaat zo vanzelf
      // van de ruimte af. Een veld op zijn ondergrens geeft dan verder mee.
      const melding = meldingRef.current?.offsetHeight ?? 0;
      if (ruimte) {
        setPassend(pasHoogte(ruimte, Math.max(MIN_MET_MELDING, MIN_HOOGTE - melding)));
      }
    };
    meet();
    // Het paneel verandert van maat als het tabblad opengaat, als een ander
    // veld klaar is met laden en als de onderzoeksvragen inklappen.
    const kijker = new ResizeObserver(meet);
    kijker.observe(paneel);
    window.addEventListener('resize', meet);
    return () => {
      kijker.disconnect();
      window.removeEventListener('resize', meet);
    };
    // Ook bij een andere fout: de melding kan een regel hoger of lager zijn,
    // en het veld meet dan voordat de browser tekent.
  }, [naastElkaar, groot, height, fout]);
  const hoogte = naastElkaar && passend !== null ? `${passend}px` : height;
  // Met de tip of het antwoord open krijgt die kolom de breedte die zijn
  // langste regel code nodig heeft, minstens de veertig procent van het
  // voorbeeld: de code van de leerling levert in. Bij de helft van de
  // antwoorden was het eind van een regel anders afgesneden. Op Groter en
  // gestapeld heeft de kolom de ruimte al.
  const hulpKolom =
    weergave !== 'uitvoer' && naastElkaar && !groot && veldBreedte !== null
      ? hulpBreedte(weergave === 'tip' ? hulp?.tipTekens : hulp?.tekens, veldBreedte, {
          minDeel: 0.4,
        })
      : null;

  // Op Groter en volledig scherm is de les niet meer te zien, en dus ook de
  // opdracht niet die boven het veld staat. Het veld leest hem dan uit de
  // pagina en toont hem zelf (opdracht.ts).
  const [opdracht, setOpdracht] = useState<Opdracht | null>(null);
  useLayoutEffect(() => {
    setOpdracht(groot && containerRef.current ? opdrachtBoven(containerRef.current) : null);
  }, [groot]);

  const knopRef = useRef<HTMLButtonElement>(null);
  const volledigKnopRef = useRef<HTMLButtonElement>(null);
  const consoleBodyRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);

  // Volgt de leerling een link in zijn voorbeeld, dan is zijn pagina weg en
  // werkt de Terug-knop van de browser niet in een srcdoc-iframe. De eigen
  // pagina meldt zich en meldt het als hij verlaten wordt (buildDoc);
  // navigatie.ts maakt daar "weg" of niet van. De knop, en Reset, laden de
  // eigen pagina opnieuw door de iframe te vervangen (`versie` is zijn key).
  const [navigatie] = useState(() => new VoorbeeldNavigatie());
  const [weg, setWeg] = useState(false);
  const [versie, setVersie] = useState(0);
  // De berichten komen als losse taken binnen; de handler leest dan de srcDoc
  // die op dat moment in de iframe staat, niet die van zijn eigen render.
  const srcDocRef = useRef(srcDoc);
  useLayoutEffect(() => {
    srcDocRef.current = srcDoc;
  }, [srcDoc]);
  const herlaadEigenPagina = useCallback(() => {
    setWeg(false);
    // De pagina begint opnieuw: een fout van de vorige keer geldt niet meer.
    setFout(null);
    setVersie((n) => n + 1);
  }, []);

  // Het werk van de leerling blijft bewaard in deze browser (opslag.ts).
  const huidig = useMemo<Code>(() => ({ html, css, js }), [html, css, js]);
  const opslag = useOpslag({
    opslag: veldOpslag,
    start: { html: initialHtml, css: initialCss, js: initialJs },
    huidig,
    containerRef,
    onHerstel: (code) => {
      setHtml(code.html);
      setCss(code.css);
      setJs(code.js);
      if (livePreview) setSrcDoc(buildDoc(code.html, code.css, code.js, veldId));
    },
  });

  // De drie bestanden samen: met een wachttijd per bestand kwam er na Reset
  // een pagina met de nieuwe HTML en de oude CSS tussendoor.
  const naTypen = useDebounce(huidig, debounceMs);

  useEffect(() => {
    if (!livePreview) return;
    const doc = buildDoc(naTypen.html, naTypen.css, naTypen.js, veldId);
    // Reset en werk uit de opslag zetten de goede pagina er zelf al neer. Die
    // draait dan niet opnieuw, en wat hij in de console schreef, blijft staan.
    if (doc === srcDocRef.current) return;
    setConsoleLogs([]);
    setSrcDoc(doc);
  }, [naTypen, livePreview, veldId]);

  const handleRun = useCallback(() => {
    setWeergave('uitvoer');
    setConsoleLogs([]);
    const gebouwd = bouwDoc(html, css, js, veldId);
    plekRef.current = gebouwd.plek;
    setSrcDoc(gebouwd.doc);
    // Ongewijzigde code geeft dezelfde srcDoc, en dan laadde het voorbeeld
    // niet opnieuw: na drie klikken bleef de teller van variabelen na Run op
    // 3 staan, terwijl de les "weer op 0" belooft. Run begint altijd opnieuw.
    herlaadEigenPagina();
  }, [html, css, js, veldId, herlaadEigenPagina]);

  const handleReset = useCallback(async () => {
    const zeker = await bevestig(
      'Je huidige wijzigingen gaan verloren, ook de versie die in deze browser bewaard is.',
      { titel: 'Terug naar de startcode?', bevestigLabel: 'Reset', gevaarlijk: true },
    );
    if (zeker) {
      opslag.wis();
      setHtml(initialHtml);
      setCss(initialCss);
      setJs(initialJs);
      setConsoleLogs([]);
      setPreviewInhoud(null);
      setSrcDoc(livePreview ? buildDoc(initialHtml, initialCss, initialJs, veldId) : '');
      // Ongewijzigde code geeft dezelfde srcDoc en dus geen herlaad; na een
      // gevolgde link bleef het voorbeeld dan op de vreemde pagina staan.
      herlaadEigenPagina();
    }
  }, [initialHtml, initialCss, initialJs, livePreview, herlaadEigenPagina, veldId, opslag.wis]);

  // Escape sluit, en de pagina eronder mag niet meescrollen zolang het veld
  // het scherm vult.
  useEffect(() => {
    if (!uitgeklapt) return;
    const opToets = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // CodeMirror gebruikt Escape zelf: het sluit de suggestielijst
      // (completionKeymap) en het schrapt een meervoudige of niet-lege
      // selectie (simplifySelection). Beide roepen preventDefault aan maar
      // geen stopPropagation, dus het event komt hier ook langs. Zonder deze
      // regel klapte het hele veld dicht zodra je een lijst wegdrukte of een
      // selectie ophief, midden in het typen. Een tweede druk sluit wel.
      if (e.defaultPrevented) return;
      setUitgeklapt(false);
    };
    zetScrollSlot(true);
    window.addEventListener('keydown', opToets);
    return () => {
      window.removeEventListener('keydown', opToets);
      zetScrollSlot(false);
    };
  }, [uitgeklapt]);

  // De focus terug naar de knop waarmee je uitklapte, anders staat hij na het
  // sluiten bovenaan de pagina en moet je met Tab terugzoeken. Alleen ná een
  // keer uitklappen: bij het laden van de pagina mag een oefenveld de focus
  // niet naar zich toe trekken.
  const isUitgeklaptGeweest = useRef(false);
  useEffect(() => {
    if (uitgeklapt) {
      isUitgeklaptGeweest.current = true;
    } else if (isUitgeklaptGeweest.current) {
      knopRef.current?.focus({ preventScroll: true });
    }
  }, [uitgeklapt]);

  // Volledig scherm zet dezelfde container in de bovenste laag van de
  // browser. Niets verhuist in de React-boom, dus ook hier blijft de
  // undo-geschiedenis staan. Escape hoeven we niet af te vangen: die pakt de
  // browser zelf, en hij meldt het einde met fullscreenchange.
  const uitgeklaptRef = useRef(uitgeklapt);
  uitgeklaptRef.current = uitgeklapt;
  const isVolledigGeweest = useRef(false);
  useEffect(() => {
    const bijWissel = () => {
      const aan = document.fullscreenElement === containerRef.current;
      setVolledig(aan);
      if (aan) {
        isVolledigGeweest.current = true;
      } else if (isVolledigGeweest.current) {
        isVolledigGeweest.current = false;
        // Kwam je uit Groter, dan sta je daar weer en is de Groter-knop
        // ("Sluiten") de logische volgende; anders de knop waarmee je begon.
        (uitgeklaptRef.current ? knopRef : volledigKnopRef).current?.focus({
          preventScroll: true,
        });
      }
    };
    document.addEventListener('fullscreenchange', bijWissel);
    return () => {
      document.removeEventListener('fullscreenchange', bijWissel);
      // Verdwijnt het veld terwijl het het scherm vult (de leerling navigeert
      // weg), dan zou de browser op een leeg volledig scherm blijven staan.
      if (document.fullscreenElement && document.fullscreenElement === containerRef.current) {
        void document.exitFullscreen();
      }
    };
  }, []);

  const wisselVolledig = useCallback(() => {
    const container = containerRef.current;
    if (!container) return;
    if (document.fullscreenElement === container) {
      void document.exitFullscreen();
      return;
    }
    // Weigert de browser toch (geen klik meer als gebruikersactie, een
    // beleid op een beheerd apparaat), dan is Groter het beste wat er is.
    container.requestFullscreen().catch(() => setUitgeklapt(true));
  }, []);

  useEffect(() => {
    function handler(e: MessageEvent) {
      // Alleen berichten van het eigen voorbeeld: er staan meerdere velden
      // op een lespagina, en die mogen elkaars console en hoogte niet zien.
      // Aan de id, niet aan e.source: na een navigatie naar een andere site
      // komt het bericht van pagehide al van een ander window.
      if (e.data?.source !== 'code-editor' || e.data.veld !== veldId) return;
      // Run vervangt de iframe. Wat de vorige pagina nog net verstuurde (een
      // timer die elke tik iets logt of vastloopt), kwam anders ná Run in de
      // lege console, of boven de nieuwe code met een regel uit het oude
      // document.
      const vanNu = e.source === iframeRef.current?.contentWindow;
      if (e.data.type === 'console') {
        if (!vanNu) return;
        // Uitvoer klapt de console open, ook in een html-css-veld: wie daar
        // een console.log typt, moet het resultaat niet hoeven zoeken.
        setConsoleOpen(true);
        setConsoleLogs((prev) => [...prev, { level: e.data.level, text: e.data.text }]);
      } else if (e.data.type === 'fout') {
        if (!vanNu) return;
        // De eerste fout blijft staan: een fout bij het laden (een haakje
        // vergeten) geeft daarna bij elke klik een volgende, en die eerste is
        // de oorzaak. De console eronder toont ze allemaal.
        if (!livePreview) setFout((eerste) => eerste ?? foutVan(e.data, plekRef.current));
      } else if (e.data.type === 'height' && typeof e.data.height === 'number') {
        setPreviewInhoud(e.data.height);
      } else if (e.data.type === 'escape') {
        setUitgeklapt(false);
      } else if (e.data.type === 'eigen' || e.data.type === 'verlaten') {
        const stand = navigatie.bericht(e.data.type, srcDocRef.current);
        if (stand !== 'ongewijzigd') setWeg(stand === 'weg');
      }
    }
    window.addEventListener('message', handler);
    return () => window.removeEventListener('message', handler);
  }, [navigatie, veldId, livePreview]);

  // biome-ignore lint/correctness/useExhaustiveDependencies: consoleLogs triggert bewust een her-scroll bij nieuwe regels; de body zelf leest alleen de ref.
  useEffect(() => {
    if (consoleBodyRef.current) {
      consoleBodyRef.current.scrollTop = consoleBodyRef.current.scrollHeight;
    }
  }, [consoleLogs]);

  const handlers: Record<Tab, (v: string) => void> = {
    html: setHtml,
    css: setCss,
    javascript: setJs,
  };

  // De code van elk bestand toen de fout kwam: de regel van de fout licht op
  // zolang zijn bestand niet veranderde (foutregel.ts).
  const [codeBijFout, setCodeBijFout] = useState<Record<Tab, string> | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: alleen een nieuwe fout legt de code vast
  useEffect(() => {
    setCodeBijFout(fout ? { html, css, javascript: js } : null);
  }, [fout]);
  const values: Record<Tab, string> = {
    html,
    css,
    javascript: js,
  };

  const visibleTabs: Tab[] = ['html', 'css', ...(initialJs !== '' ? ['javascript' as Tab] : [])];

  // De console staat er altijd, als balk onder het voorbeeld. In een veld
  // zonder JavaScript (de html-css-lessen) is hij dicht, zodat het voorbeeld
  // zijn ruimte houdt; een klik of uitvoer klapt hem open. Komt er JavaScript
  // in het veld, ook alleen in een onclick, dan gaat hij één keer vanzelf
  // open en blijft dan open: wegtypen en terugtypen van een handler liet het
  // voorbeeld eronder anders op en neer springen.
  const [consoleOpen, setConsoleOpen] = useState(() => heeftJavaScript(initialHtml, initialJs));
  const [jsGezien, setJsGezien] = useState(consoleOpen);
  if (!jsGezien && heeftJavaScript(html, js)) {
    setJsGezien(true);
    setConsoleOpen(true);
  }

  const veld = (
    <div
      ref={containerRef}
      data-zaad={opslag.zaad}
      // Voor de opmaak van een les-tabblad: de marge om een veld geldt niet
      // als het veld het scherm vult.
      data-groot={groot ? '' : undefined}
      className={[
        styles.container,
        gestapeld ? styles.containerStacked : '',
        groot ? styles.containerUitgeklapt : '',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {opdracht && <OpdrachtBalk opdracht={opdracht} />}
      {onderzoek && onderzoek.length > 0 && <Onderzoek vragen={onderzoek} />}
      <FoutMelding fout={fout} uitleg={FOUT_UITLEG} vakRef={meldingRef} className={styles.fout} />
      <div className={styles.werkvlak} ref={werkvlakRef}>
        <div className={styles.editorSide} style={{ height: gestapeld ? 'auto' : hoogte }}>
          <div className={styles.tabBar}>
            {visibleTabs.map((tab) => (
              <button
                type="button"
                key={tab}
                className={`${styles.tab} ${activeTab === tab ? styles.tabActive : ''}`}
                onClick={() => setActiveTab(tab)}
              >
                {TAB_LABELS[tab]}
              </button>
            ))}
            <span className={styles.tabBarKnoppen}>
              <OpslagMelding stand={opslag.stand} />
              {!livePreview && (
                <button type="button" className={styles.runButton} onClick={handleRun}>
                  ▶ Run
                </button>
              )}
              {stand !== 'volledig' && (
                <button
                  type="button"
                  ref={knopRef}
                  className={styles.groterButton}
                  onClick={() => setUitgeklapt((aan) => !aan)}
                  title={
                    uitgeklapt
                      ? 'Terug naar de les (of druk op Escape)'
                      : 'Gebruik het hele scherm voor dit oefenveld'
                  }
                  aria-pressed={uitgeklapt}
                >
                  <span className={styles.groterIcoon} aria-hidden="true">
                    {uitgeklapt ? '\u2715' : '\u21F1\u21F2'}
                  </span>
                  {uitgeklapt ? 'Sluiten (Esc)' : 'Groter'}
                </button>
              )}
              {kanVolledig && (
                <button
                  type="button"
                  ref={volledigKnopRef}
                  className={stand === 'volledig' ? styles.groterButton : styles.volledigButton}
                  onClick={wisselVolledig}
                  title={
                    stand === 'volledig'
                      ? 'Terug (of druk op Escape)'
                      : 'Ook de balken van de browser weg: het oefenveld op het hele beeldscherm'
                  }
                  aria-pressed={stand === 'volledig'}
                >
                  {stand === 'volledig' ? 'Sluiten (Esc)' : 'Volledig scherm'}
                </button>
              )}
              <EditorHulp
                sneltoetsen={sneltoetsenCodeMirror({
                  uitvoeren: livePreview ? undefined : 'Run: het voorbeeld bijwerken',
                })}
                className={styles.resetButton}
              />
              <button
                type="button"
                className={styles.resetButton}
                onClick={() => void handleReset()}
                title="Terug naar startcode"
              >
                ↺ Reset
              </button>
            </span>
          </div>
          <div className={styles.paneWrapper}>
            {!opslag.geladen ? (
              <div className={styles.loading}>Editor laden...</div>
            ) : (
              <Suspense fallback={<div className={styles.loading}>Editor laden...</div>}>
                {/* Elk tabblad houdt zijn eigen editor: met één editor die bij
                    elke wissel opnieuw begon (een key op het tabblad), was Ongedaan
                    maken na het wisselen van tabblad leeg. */}
                {visibleTabs
                  .filter((tab) => tab === activeTab || geopend.has(tab))
                  .map((tab) => (
                    <div key={tab} hidden={tab !== activeTab} className={styles.paneTab}>
                      <EditorPane
                        language={tab}
                        value={values[tab]}
                        onChange={handlers[tab]}
                        foutRegel={regelInTab(fout, tab, values[tab], codeBijFout?.[tab])}
                        // Ctrl+Enter is Run, in een veld met een Run-knop.
                        onRun={livePreview ? undefined : handleRun}
                        // Uitgeklapt vult de editor zijn helft van het scherm. In de
                        // gestapelde vorm meet hij zich normaal naar de code, met de
                        // height-prop als maximum; dat maximum is de lespagina-hoogte en
                        // liet uitgeklapt 150px van de editorkant leeg staan.
                        height={groot ? '100%' : hoogte}
                        autoHeight={gestapeld && !groot}
                      />
                    </div>
                  ))}
              </Suspense>
            )}
          </div>
        </div>
        <div
          className={styles.previewColumn}
          style={
            gestapeld
              ? undefined
              : hulpKolom === null
                ? { height: hoogte }
                : { height: hoogte, flex: `0 0 ${hulpKolom}px` }
          }
        >
          {hulp && (
            <>
              <HulpKeuze hulp={hulp} weergave={weergave} kies={setWeergave} eerste="Voorbeeld" />
              <div className={styles.hulpKolom} hidden={weergave === 'uitvoer'}>
                {hulp.tip && (
                  <HulpVak soort="tip" open={weergave === 'tip'}>
                    {hulp.tip}
                  </HulpVak>
                )}
                {hulp.antwoord && (
                  <HulpVak soort="antwoord" open={weergave === 'antwoord'}>
                    {hulp.antwoord}
                  </HulpVak>
                )}
              </div>
            </>
          )}
          {/* Het voorbeeld en de console blijven staan als de tip of het
              antwoord open is: het voorbeeld laadt dan niet opnieuw. */}
          <div className={styles.voorbeeldVak} hidden={hulp !== null && weergave !== 'uitvoer'}>
            <PreviewPane
              srcDoc={srcDoc}
              // Een veld met een Run-knop begint met een leeg voorbeeld.
              wachtOpRun={!livePreview && srcDoc === ''}
              innerRef={iframeRef}
              weg={weg}
              onTerug={herlaadEigenPagina}
              versie={versie}
              // Gestapeld eindigt het voorbeeld waar zijn inhoud eindigt, zodat een
              // veld met twee regels uitvoer geen half scherm beslaat. Uitgeklapt
              // is dat juist verkeerd: dan bleef het voorbeeld 160px hoog terwijl
              // er 450px voor hem klaarstond.
              hoogte={
                gestapeld && !groot
                  ? `${Math.min(Math.max(previewInhoud ?? 160, 100), Number.parseInt(previewHeight, 10))}px`
                  : undefined
              }
            />
            <div
              className={`${styles.consolePanel} ${consoleOpen ? '' : styles.consolePanelDicht}`}
            >
              <div className={styles.consolePanelHeader}>
                <button
                  type="button"
                  className={styles.consoleToggle}
                  onClick={() => setConsoleOpen((open) => !open)}
                  aria-expanded={consoleOpen}
                  title={consoleOpen ? 'Console inklappen' : 'Console openklappen'}
                >
                  <span aria-hidden="true">{consoleOpen ? '\u25BE' : '\u25B8'}</span> Console
                  {!consoleOpen && consoleLogs.length > 0 && ` (${consoleLogs.length})`}
                </button>
                {consoleOpen && consoleLogs.length > 0 && (
                  <button
                    type="button"
                    className={styles.consoleClear}
                    onClick={() => setConsoleLogs([])}
                  >
                    wissen
                  </button>
                )}
              </div>
              {consoleOpen && (
                <div className={styles.consolePanelBody} ref={consoleBodyRef}>
                  {consoleLogs.length === 0 ? (
                    <span className={styles.consolePlaceholder}>
                      {jsGezien
                        ? 'Nog geen uitvoer. Gebruik console.log() om hier iets te tonen.'
                        : 'Nog geen JavaScript in deze pagina. Gebruik je console.log(), dan verschijnt de uitvoer hier.'}
                    </span>
                  ) : (
                    consoleLogs.map((log, i) => (
                      <div
                        key={`${i}-${log.text}`}
                        className={`${styles.consoleLine} ${styles[`consoleLevel_${log.level}`]}`}
                      >
                        {log.text}
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  // Bewust geen portal en geen remount: het veld blijft op dezelfde plek in de
  // React-boom staan en wordt alleen anders gepositioneerd. Zou het verhuizen,
  // dan koppelt de editor opnieuw aan en is de leerling zijn undo-geschiedenis
  // kwijt op het moment dat hij juist meer ruimte vroeg.
  return veld;
}

// De vragen staan open, zodat de leerling ze ziet zonder te klikken; wie de
// ruimte voor de code nodig heeft, klapt ze in. Elk antwoord klapt apart uit.
function Onderzoek({ vragen }: { vragen: OnderzoekVraag[] }) {
  const [open, setOpen] = useState(true);
  return (
    <div className={styles.onderzoek}>
      <button
        type="button"
        className={styles.onderzoekKop}
        onClick={() => setOpen((aan) => !aan)}
        aria-expanded={open}
      >
        <span aria-hidden="true">{open ? '\u25BE' : '\u25B8'}</span> Onderzoek
        {!open && ` (${vragen.length} vragen)`}
      </button>
      {/* De aanwijzing staat hier en niet als zin in elke les: daar stond hij
          33 keer, en na de derde las niemand hem meer. */}
      {open && (
        <span className={styles.onderzoekHint}>Probeer eerst zelf, klap dan het antwoord uit.</span>
      )}
      {open && (
        <ol className={styles.onderzoekLijst}>
          {vragen.map(({ vraag, antwoord }) => (
            <li key={vraag}>
              <MetCode tekst={vraag} />
              <details className={styles.onderzoekAntwoord}>
                <summary>Antwoord</summary>
                <MetCode tekst={antwoord} />
              </details>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

// De opdracht uit de les, zolang het veld het scherm vult. Open, zodat de
// leerling hem ziet zonder te klikken; wie de ruimte nodig heeft, klapt hem in.
function OpdrachtBalk({ opdracht }: { opdracht: Opdracht }) {
  const [open, setOpen] = useState(true);
  const tekstRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    // Kopieën van de alinea's uit de les; een kopie per keer, want een node
    // kan maar op één plek staan.
    if (open) tekstRef.current?.replaceChildren(...opdracht.inhoud.map((n) => n.cloneNode(true)));
  }, [open, opdracht]);
  return (
    <div className={styles.onderzoek} data-opdracht="">
      <button
        type="button"
        className={styles.onderzoekKop}
        onClick={() => setOpen((aan) => !aan)}
        aria-expanded={open}
      >
        <span aria-hidden="true">{open ? '\u25BE' : '\u25B8'}</span> {opdracht.titel || 'Opdracht'}
      </button>
      {open && <div className={styles.opdrachtTekst} ref={tekstRef} />}
    </div>
  );
}

function MetCode({ tekst }: { tekst: string }) {
  return (
    <>
      {stukken(tekst).map((stuk, i) =>
        // biome-ignore lint/suspicious/noArrayIndexKey: de stukken staan vast en veranderen niet van volgorde.
        stuk.code ? <code key={i}>{stuk.tekst}</code> : <span key={i}>{stuk.tekst}</span>,
      )}
    </>
  );
}

// Alleen iets te zeggen als er iets bewaard is, of juist niet kan worden.
// Een veld dat de leerling nog niet aanraakte, blijft stil.
function OpslagMelding({ stand }: { stand: OpslagStand }) {
  if (stand === 'leeg') return null;
  if (stand === 'bewaard') {
    return (
      <output
        className={styles.opslagMelding}
        title="Je code staat in deze browser op dit apparaat. Op een andere computer, in een privévenster of na het wissen van je browsergegevens is hij er niet."
      >
        Bewaard in deze browser
      </output>
    );
  }
  return (
    <output className={`${styles.opslagMelding} ${styles.opslagFout}`}>
      {stand === 'vol'
        ? 'Niet bewaard: de opslag van je browser is vol. Kopieer je code als je hem wilt houden.'
        : 'Niet bewaard: deze browser slaat hier niets op (privévenster?). Kopieer je code als je hem wilt houden.'}
    </output>
  );
}

export function CodeEditor(props: CodeEditorProps) {
  // De editor bestaat alleen in de browser, maar de vragen staan ook in de
  // gebouwde HTML: zonder JavaScript, en voordat de editor geladen is.
  const { onderzoek } = props;
  // Ook de tip en het antwoord van de opdracht: dicht, tot het veld er is.
  const hulp = useLesHulp();
  const dicht = hulp && (
    <div hidden>
      {hulp.tip}
      {hulp.antwoord}
    </div>
  );
  const fallback =
    onderzoek && onderzoek.length > 0 ? (
      <div className={styles.container}>
        <Onderzoek vragen={onderzoek} />
        <div className={styles.loading}>Editor laden...</div>
        {dicht}
      </div>
    ) : (
      <div className={styles.loading}>
        Editor laden...
        {dicht}
      </div>
    );
  return <BrowserOnly fallback={fallback}>{() => <CodeEditorInner {...props} />}</BrowserOnly>;
}

export default CodeEditor;
