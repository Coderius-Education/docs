import { bevestig } from '@coderius/shared/dialoog';
import type { MoeilijkheidId } from '@coderius/shared/leerdoelen';
import clsx from 'clsx';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  type Beoordeling,
  Bewaarder,
  type Wijziging,
  databaseNaam,
  geheugenOpslag,
  gekozenMoeilijkheid,
  herindeel,
  nieuwId,
  pdfNaamMetLeerling,
} from '../beoordelingen';
import { bloomUitOudeVinkjes, geldigeTrack, leerrouteVan } from '../leerdoelen';
import { analyze } from '../matchConcepts';
import type { CheckReport, CheckerConfig, Level, Plek, ProjectFiles } from '../types';
import { vakHoogte } from '../vakHoogte';
import { type Vraag, nieuweVraag } from '../vragen';
import { Beoordelingen } from './Beoordelingen';
import { Cijfer } from './Cijfer';
import { type CodeOpen, CodeWeergave } from './CodeWeergave';
import { FileStats } from './FileStats';
import { LevelSummary } from './LevelSummary';
import { Overzicht } from './Overzicht';
import { PhotoStrip } from './PhotoStrip';
import { ReportView, Waarschuwingen } from './ReportView';
import { Samenhang } from './Samenhang';
import { TeacherGate } from './TeacherGate';
import { UploadZone } from './UploadZone';
import { Vragen } from './Vragen';
import { type Bewaard, exportReportToPdf, meldingNaBewaren, meldingVan } from './exportPdf';
import { idbOpslag } from './idbOpslag';
import { type OpenInIdeResult, openInIde, pickEntry } from './openInIde';
import styles from './styles.module.css';

export type CheckerVariant = 'leerling' | 'docent';

type DocentTab = 'beoordelingen' | 'project' | 'vragen' | 'opmerkingen';

/** De onderdelen van de docentpagina op één scherm (config.compact). */
const DOCENT_TABS: readonly { id: DocentTab; label: string }[] = [
  { id: 'beoordelingen', label: 'Beoordelingen' },
  { id: 'project', label: 'Project' },
  { id: 'vragen', label: 'Vragen' },
  { id: 'opmerkingen', label: 'Opmerkingen en PDF' },
];

interface CheckerInnerProps {
  config: CheckerConfig;
  variant: CheckerVariant;
  /** De uitleg onder het uploadvak, tot de leerling iets uploadt. */
  voorUpload?: ReactNode;
}

const OPSLAG_FOUT =
  'Deze browser bewaart je beoordelingen niet (een privévenster of geblokkeerde sitegegevens). Ze blijven staan tot je de pagina sluit; maak de PDF voor je weggaat.';

const IDE_ERROR_MESSAGES: Record<Exclude<OpenInIdeResult, 'opened'>, string> = {
  blocked: 'De pop-up werd geblokkeerd. Sta pop-ups toe voor deze pagina en probeer opnieuw.',
  timeout: 'Kon geen verbinding maken met de editor. Probeer het opnieuw.',
};

export function CheckerInner({ config, variant, voorUpload }: CheckerInnerProps) {
  const isDocent = variant === 'docent';
  // De leerlingpagina op één scherm (config.compact).
  const compact = !!config.compact && !isDocent;
  // De docentpagina op één scherm: vier onderdelen, één tegelijk in beeld.
  const compactDocent = !!config.compact && isDocent;
  const [tab, setTab] = useState<DocentTab>('beoordelingen');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<CheckReport | null>(null);
  const [files, setFiles] = useState<ProjectFiles | null>(null);
  const [ideError, setIdeError] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const [activeLevel, setActiveLevel] = useState<Level | null>(null);
  const reportRef = useRef<HTMLDivElement>(null);

  // Bewaarde beoordelingen (alleen in de docentweergave). De Bewaarder is de
  // enige die de opslag aanraakt; de pagina werkt met zijn lijst, en de open
  // beoordeling is alleen een id in die lijst.
  const bewaarderRef = useRef<Bewaarder | null>(null);
  // Twee soorten melding: de browser bewaart helemaal niet (blijft staan),
  // of een lees- of schrijfactie mislukte (de Bewaarder haalt die weg als
  // het weer lukt).
  const [geenOpslag, setGeenOpslag] = useState(false);
  const [opslagFout, setOpslagFout] = useState<string | null>(null);
  const [beoordelingen, setBeoordelingen] = useState<Beoordeling[]>([]);
  const [actiefId, setActiefId] = useState<string | null>(null);
  const actiefIdRef = useRef<string | null>(null);
  const actief = beoordelingen.find((b) => b.id === actiefId) ?? null;
  const [nieuweNaam, setNieuweNaam] = useState('');
  // Het naamveld van de open beoordeling mag even leeg zijn terwijl de docent
  // een nieuwe naam typt; bewaard wordt alleen een naam die niet leeg is. Het
  // veld volgt daarom alleen bij openen en uploaden de bewaarde naam, niet
  // bij elke wijziging.
  const [naamVeld, setNaamVeld] = useState('');
  // Voor welke beoordeling de laatste PDF is gemaakt; alleen daar hoort de
  // knop "Verwijder deze beoordeling" bij.
  // Waar de laatste PDF staat, en van welke beoordeling (alleen als die sinds
  // de export niet veranderde: dan mag hij weg).
  const [pdfKlaarVoor, setPdfKlaarVoor] = useState<{ id: string | null; bewaard: Bewaard } | null>(
    null,
  );

  // Vinkjes, opmerkingen en leerroute staan in de beoordeling zelf (de
  // Bewaarder), niet in een eigen kopie hier: één bron, dus wat je ziet is
  // wat er bewaard en geprint wordt.
  const notes = actief?.notes ?? '';
  const handmatigAan = useMemo(() => new Set(actief?.handmatig ?? []), [actief?.handmatig]);
  // De leerroute van een nieuwe upload: de laatst gekozen, of de eerste.
  const laatsteTrackRef = useRef<string | null>(config.tracks?.[0]?.id ?? null);
  const track = leerrouteVan(config, actief, laatsteTrackRef.current);

  // UploadZone roept onLoaded aan nadat het inlezen klaar is, met de
  // callback van het moment waarop het bestand werd losgelaten. De naam en
  // de leerroute lezen we daarom uit een ref: wat de docent tijdens het
  // inlezen typt, telt mee.
  const nieuweNaamRef = useRef('');
  // Elke upload en elke klik op een beoordeling krijgt een nummer; een
  // openactie die klaar is nadat er al iets nieuwers gebeurde, doet niets.
  const verzoekRef = useRef(0);
  // Bezig met een PDF: dan wacht alles wat een andere leerling zou openen.
  const exporterendRef = useRef(false);

  useEffect(() => {
    if (!isDocent) return;
    const opslag = idbOpslag(databaseNaam(config)).catch(() => {
      setGeenOpslag(true);
      return geheugenOpslag();
    });
    const bewaarder = new Bewaarder(opslag, {
      onLijst: setBeoordelingen,
      onFout: setOpslagFout,
    });
    bewaarderRef.current = bewaarder;
    return () => {
      bewaarderRef.current = null;
      bewaarder.sluit();
    };
  }, [config, isDocent]);

  const zetActief = useCallback((id: string | null) => {
    actiefIdRef.current = id;
    setActiefId(id);
  }, []);

  const bewaar = useCallback((wijziging: Wijziging) => {
    const id = actiefIdRef.current;
    if (!id) return;
    bewaarderRef.current?.wijzig(id, wijziging);
    setPdfKlaarVoor(null);
  }, []);

  // De vakken op een pagina die op één scherm past: zo hoog als er op het
  // scherm over is (vakHoogte). Opnieuw na een upload, bij een ander
  // onderdeel van de docentpagina (een vak dat niet te zien is, heeft geen
  // plek) en als het venster een andere maat krijgt.
  // Als state en niet als ref: achter het docentwachtwoord bestaat het
  // element pas na het ontgrendelen, en dan moet het effect opnieuw meten.
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const actiefIdNu = actief?.id ?? null;
  // biome-ignore lint/correctness/useExhaustiveDependencies: een nieuw rapport of een ander onderdeel verschuift de vakken, het effect leest ze niet
  useEffect(() => {
    if (!compact && !compactDocent) return;
    const meet = () => {
      const vakken = Array.from(container?.querySelectorAll<HTMLElement>('[data-vakken]') ?? []);
      for (const el of vakken) {
        if (el.offsetParent === null) continue;
        const hoogte = vakHoogte({
          venster: window.innerHeight,
          boven: el.getBoundingClientRect().top + window.scrollY,
          footer: document.querySelector('footer')?.offsetHeight ?? 0,
        });
        el.style.setProperty('--vak-hoogte', `${hoogte}px`);
      }
    };
    meet();
    window.addEventListener('resize', meet);
    return () => window.removeEventListener('resize', meet);
  }, [compact, compactDocent, container, report, tab, actiefIdNu]);

  // Een beoordeling die opengaat, toont het project; zonder beoordeling is
  // er alleen de lijst.
  useEffect(() => {
    setTab(actiefIdNu ? 'project' : 'beoordelingen');
  }, [actiefIdNu]);

  // De codeweergave: welke plekken open staan, of null als hij dicht is.
  const [codeOpen, setCodeOpen] = useState<CodeOpen | null>(null);

  const toonPlekken = useCallback((titel: string, plekken: Plek[]) => {
    setCodeOpen({ titel, plekken });
  }, []);

  const toonVraag = useCallback((v: Vraag) => {
    // Eén plek om naartoe te gaan, met de hele reeks oplichtend.
    setCodeOpen({
      titel: v.vraag.trim() || 'Vraag',
      plekken: [{ bestand: v.bestand, regel: v.van }],
      bereik: { bestand: v.bestand, van: v.van, tot: v.tot },
    });
  }, []);

  // De vragen komen uit de Bewaarder, niet uit de render: zo bouwt een vraag
  // die je markeert vlak na een wijziging voort op die wijziging.
  const huidigeVragen = useCallback(() => {
    const id = actiefIdRef.current;
    return (id && bewaarderRef.current?.get(id)?.vragen) || [];
  }, []);

  const markeer = useCallback(
    (bestand: string, van: number, tot: number, vraag: string) => {
      bewaar({ vragen: [...huidigeVragen(), nieuweVraag(nieuwId(), bestand, van, tot, vraag)] });
    },
    [bewaar, huidigeVragen],
  );

  const wijzigVragen = useCallback((vragen: Vraag[]) => bewaar({ vragen }), [bewaar]);

  const toggleLevel = useCallback((level: Level) => {
    setActiveLevel((prev) => (prev === level ? null : level));
  }, []);

  const toggleHandmatig = useCallback(
    (id: string) => {
      // Uit de Bewaarder, zodat twee snelle klikken op elkaar voortbouwen.
      const huidig = actiefIdRef.current && bewaarderRef.current?.get(actiefIdRef.current);
      const volgende = new Set(huidig ? huidig.handmatig : []);
      if (volgende.has(id)) volgende.delete(id);
      else volgende.add(id);
      bewaar({ handmatig: Array.from(volgende) });
    },
    [bewaar],
  );

  const kiesTrack = useCallback(
    (id: string) => {
      laatsteTrackRef.current = id;
      // Het filter op een moeilijkheid hoort bij de tegels van deze route;
      // op een route zonder expert bleef het aan en verdwenen hele secties.
      setActiveLevel(null);
      bewaar({ track: id });
    },
    [bewaar],
  );

  const wijzigNotes = useCallback((tekst: string) => bewaar({ notes: tekst }), [bewaar]);
  const kiesBloom = useCallback((id: string) => bewaar({ bloom: id }), [bewaar]);
  const kiesMoeilijkheid = useCallback(
    (id: MoeilijkheidId | null) => bewaar({ moeilijkheid: id, moeilijkheidRoute: track }),
    [bewaar, track],
  );

  // Eén afgeleid rapport waarin de aangevinkte handmatige concepten als
  // "toegepast" gelden. Zo hoeven computeLevelSummary en ReportView niets van
  // vinkjes te weten: die zien gewoon een rapport.
  const effectiefRapport = useMemo<CheckReport | null>(() => {
    if (!report) return null;
    if (handmatigAan.size === 0) return report;
    return {
      ...report,
      concepts: report.concepts.map((m) =>
        handmatigAan.has(m.id) ? { ...m, count: 1, used: true } : m,
      ),
    };
  }, [report, handmatigAan]);

  // Alles wat de docent zelf heeft ingevuld hoort bij één ingeleverd project.
  // Een docent kijkt de hele klas achter elkaar na zonder de pagina te
  // herladen; zonder deze reset dragen de vinkjes en de opmerkingen van de
  // vorige leerling over naar de volgende — en de vinkjes tellen mee in de
  // niveausamenvatting, dus dat verandert stilletjes een score.
  const wisBeoordeling = useCallback(() => {
    setCodeOpen(null);
    setPdfKlaarVoor(null);
    zetActief(null);
  }, [zetActief]);

  const toonProject = useCallback(
    (loadedFiles: ProjectFiles, warnings: string[], losseBestanden?: boolean) => {
      setError(null);
      setFiles(loadedFiles);
      setIdeError(null);
      // Een PDF-fout hoort bij de vorige leerling.
      setPdfError(null);
      setActiveLevel(null);
      // Buiten de lesstof ziet alleen de docent; de leerling hoeft er niet
      // op te wachten.
      // De leerling ziet alleen het bestandsoverzicht; de concepten zoeken
      // kost bij een groot project ruim een seconde.
      const result = analyze(loadedFiles, config, {
        buitenLesstof: isDocent,
        plekken: isDocent,
        concepten: isDocent,
        losseBestanden,
      });
      result.warnings = [...warnings, ...result.warnings];
      setReport(result);
    },
    [config, isDocent],
  );

  const handleLoaded = useCallback(
    (loadedFiles: ProjectFiles, warnings: string[], losseBestanden?: boolean) => {
      // Een upload die klaar is terwijl de PDF wordt gemaakt, zou het rapport
      // halverwege de opname vervangen.
      if (exporterendRef.current) {
        setError('Wacht tot de PDF klaar is, en upload het project dan opnieuw.');
        return;
      }
      verzoekRef.current++;
      wisBeoordeling();
      toonProject(loadedFiles, warnings, losseBestanden);
      const bewaarder = bewaarderRef.current;
      if (!isDocent || !bewaarder) return;
      // Elke upload in de docentweergave wordt meteen een beoordeling; de
      // Bewaarder schrijft hem weg, de volgende upload laat hem staan.
      const b = bewaarder.nieuw(
        nieuweNaamRef.current,
        { files: loadedFiles, warnings, losseBestanden },
        laatsteTrackRef.current,
      );
      zetActief(b.id);
      setNaamVeld(b.naam);
      nieuweNaamRef.current = '';
      setNieuweNaam('');
    },
    [isDocent, toonProject, wisBeoordeling, zetActief],
  );

  const handleError = useCallback(
    (message: string) => {
      // Ook een openactie die nog loopt hoort hierna niets meer te tonen.
      verzoekRef.current++;
      setError(message);
      setReport(null);
      setFiles(null);
      wisBeoordeling();
    },
    [wisBeoordeling],
  );

  const openBeoordeling = useCallback(
    async (id: string) => {
      const bewaarder = bewaarderRef.current;
      if (!bewaarder || id === actiefIdRef.current || exporterendRef.current) return;
      const verzoek = ++verzoekRef.current;
      let gevonden: Awaited<ReturnType<Bewaarder['open']>>;
      try {
        gevonden = await bewaarder.open(id);
      } catch {
        if (verzoek === verzoekRef.current) {
          setError(
            'Deze beoordeling kon niet worden geopend. Probeer het opnieuw, of herlaad de pagina.',
          );
        }
        return;
      }
      if (verzoek !== verzoekRef.current) return;
      if (!gevonden) {
        setError('Deze beoordeling is niet meer compleet en kan niet open.');
        return;
      }
      const { beoordeling, project } = gevonden;
      toonProject(herindeel(project.files, config), project.warnings, project.losseBestanden);
      setPdfKlaarVoor(null);
      zetActief(beoordeling.id);
      setNaamVeld(beoordeling.naam);
    },
    [config, toonProject, zetActief],
  );

  const sluitRapport = useCallback(() => {
    verzoekRef.current++;
    wisBeoordeling();
    setReport(null);
    setFiles(null);
  }, [wisBeoordeling]);

  const verwijderBeoordeling = useCallback(
    async (b: Beoordeling) => {
      const bewaarder = bewaarderRef.current;
      if (!bewaarder) return;
      const ja = await bevestig(
        `De beoordeling van ${b.naam} verwijderen? Dat kan niet ongedaan.`,
        { bevestigLabel: 'Verwijderen', gevaarlijk: true },
      );
      if (!ja) return;
      if (actiefIdRef.current === b.id) sluitRapport();
      // Mislukt het, dan meldt de Bewaarder dat en toont hij wat er nog staat.
      await bewaarder.verwijder(b.id);
    },
    [sluitRapport],
  );

  const verwijderAlles = useCallback(async () => {
    const bewaarder = bewaarderRef.current;
    if (!bewaarder) return;
    const aantal = bewaarder.lijst().length;
    // Alleen wat er nu is: een upload die klaar is terwijl de vraag openstaat,
    // telde de docent niet mee.
    const nu = new Date();
    const ja = await bevestig(`Alle ${aantal} beoordelingen verwijderen?`, {
      bevestigLabel: 'Alles verwijderen',
      gevaarlijk: true,
    });
    if (!ja) return;
    // Het open rapport hoort er alleen bij als het al bestond.
    const open = actiefIdRef.current ? bewaarder.get(actiefIdRef.current) : undefined;
    if (!open || open.aangemaakt <= nu.getTime()) sluitRapport();
    await bewaarder.verwijderAlles(nu);
  }, [sluitRapport]);

  const ideUrl = config.ide?.url;
  const entry = files && ideUrl ? pickEntry(files) : null;
  const handleOpenInIde = useCallback(() => {
    if (!files || !ideUrl) return;
    setIdeError(null);
    openInIde(files, 'Vanuit de nakijker', ideUrl, (result) => {
      if (result !== 'opened') setIdeError(IDE_ERROR_MESSAGES[result]);
    });
  }, [files, ideUrl]);

  const ideButton = ideUrl ? (
    <button
      type="button"
      className={`${styles.ideButton} ${styles.noPrint}`}
      onClick={handleOpenInIde}
      disabled={!entry}
      title={entry ? 'Open dit project in de Online Editor' : 'Geen HTML-bestand gevonden'}
    >
      Bekijk in Online Editor
    </button>
  ) : null;

  const handleExportPdf = useCallback(async () => {
    const el = reportRef.current;
    if (!el || exporterendRef.current) return;
    // Zolang de PDF wordt gemaakt, kan er geen andere leerling open of bij
    // komen: anders kwam het rapport van de een met de knop "Verwijder deze
    // beoordeling" van de ander in beeld.
    exporterendRef.current = true;
    setExporting(true);
    const id = actiefIdRef.current;
    setPdfError(null);
    try {
      // De PDF bevat altijd het volledige rapport: zet een actief filter uit en
      // wacht één frame zodat de DOM alle punten toont vóór de capture. Niet
      // langer wachten dan dat: het venster Opslaan als moet open binnen een
      // paar seconden na de klik (zie bewaarPdf).
      setActiveLevel(null);
      await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
      const naam = (id && bewaarderRef.current?.get(id)?.naam) || '';
      const bestand = pdfNaamMetLeerling(config.pdfFilename(new Date()), naam);
      // De versie die in de PDF komt. Typt de docent tijdens de export nog
      // iets, dan staat dat niet in de PDF; dan geen "Verwijder deze
      // beoordeling", want daarmee zou die wijziging verdwijnen.
      const versie = id ? bewaarderRef.current?.get(id)?.bijgewerkt : undefined;
      const bewaard = await exportReportToPdf(el, styles.exporting, bestand);
      const ongewijzigd = id && bewaarderRef.current?.get(id)?.bijgewerkt === versie;
      const magWeg = id && id === actiefIdRef.current && ongewijzigd ? id : null;
      if (bewaard) setPdfKlaarVoor({ id: magWeg, bewaard });
    } catch (err) {
      // De reden staat erbij, en in de console de hele fout, voor wie hem meldt.
      console.error('PDF maken mislukt:', err);
      setPdfError(`Het opslaan als PDF is mislukt (${meldingVan(err)}). Probeer het opnieuw.`);
    } finally {
      exporterendRef.current = false;
      setExporting(false);
    }
  }, [config]);

  // De naam van de leerling bij het rapport: erboven, of op de docentpagina
  // op één scherm in de rij met onderdelen.
  const naamveld = (
    <>
      <label className={`${styles.naamLabel} ${styles.noPrint}`} htmlFor="leerling-naam">
        Leerling
      </label>
      <input
        id="leerling-naam"
        className={`${styles.naamInput} ${styles.noPrint}`}
        value={naamVeld}
        onChange={(e) => {
          const naam = e.target.value;
          setNaamVeld(naam);
          if (naam.trim() !== '') bewaar({ naam });
        }}
        autoComplete="off"
      />
    </>
  );

  /** Op een pagina die op één scherm past, staat dit in een vak dat zelf schuift. */
  const inVak = (kind: ReactNode) =>
    compactDocent ? <div className={styles.vak}>{kind}</div> : kind;
  /**
   * Een onderdeel van de docentpagina op één scherm: alleen te zien als het
   * aan de beurt is. Het blijft in de DOM, en in de PDF staat elk onderdeel
   * (.exporting in de opmaak). `meet`: de vakken erin krijgen hun hoogte.
   */
  const paneel = (naam: DocentTab, kind: ReactNode, meet = false) =>
    compactDocent ? (
      <div
        className={clsx(tab !== naam && styles.paneelDicht)}
        data-onderdeel={naam}
        data-dicht={tab !== naam ? '' : undefined}
        data-vakken={meet ? '' : undefined}
      >
        {kind}
      </div>
    ) : (
      kind
    );

  // Het rapport van een docentpagina die schuift: knoppen, beelden en rapport
  // onder elkaar.
  const rapportOnderElkaar = effectiefRapport && (
    <>
      <div className={styles.reportHeader}>
        {/* Zonder conceptenlijst (de algemene nakijker) valt er niets te
                tellen: drie tegels met 0/0 lazen als iets wat nog moest. */}
        {config.concepts.length > 0 && (
          <LevelSummary
            report={effectiefRapport}
            config={config}
            activeLevel={activeLevel}
            onToggleLevel={toggleLevel}
            track={track}
          />
        )}
        <div className={styles.kopKnoppen}>
          <button
            type="button"
            className={`${styles.ideButton} ${styles.noPrint}`}
            onClick={() => setCodeOpen({ titel: 'Code bekijken', plekken: [] })}
          >
            Code bekijken
          </button>
          {ideButton}
        </div>
      </div>
      {ideError && (
        <p className={`${styles.error} ${styles.noPrint}`} role="alert">
          {ideError}
        </p>
      )}
      {files && <PhotoStrip files={files} config={config} />}
      <ReportView
        report={effectiefRapport}
        config={config}
        activeLevel={activeLevel}
        track={track}
        onToggleHandmatig={toggleHandmatig}
        onToonPlekken={toonPlekken}
      />
    </>
  );

  const content = (
    <div
      ref={setContainer}
      className={clsx(styles.container, (compact || compactDocent) && styles.compact)}
    >
      {compactDocent && (
        <fieldset className={`${styles.docentTabs} ${styles.noPrint}`}>
          <legend className="coderius-alleen-lezer">Onderdelen van de beoordeling</legend>
          {DOCENT_TABS.map((d) => (
            <button
              key={d.id}
              type="button"
              className={clsx(styles.docentTab, tab === d.id && styles.docentTabActief)}
              aria-pressed={tab === d.id}
              disabled={d.id !== 'beoordelingen' && !effectiefRapport}
              onClick={() => setTab(d.id)}
            >
              {d.label}
              {d.id === 'vragen' && actief && actief.vragen.length > 0 && (
                <span className={styles.docentTabAantal}> {actief.vragen.length}</span>
              )}
            </button>
          ))}
          {/* De naam en de code horen bij elk onderdeel van de beoordeling:
              in deze rij kosten ze het rapport geen regel. */}
          {actief && effectiefRapport && tab !== 'beoordelingen' && (
            <span className={styles.docentTabRechts}>
              <button
                type="button"
                className={styles.ideButton}
                onClick={() => setCodeOpen({ titel: 'Code bekijken', plekken: [] })}
              >
                Code bekijken
              </button>
              {ideButton}
              {naamveld}
            </span>
          )}
        </fieldset>
      )}
      <div
        className={clsx(
          styles.noPrint,
          compactDocent && styles.tweeVakken,
          compactDocent && tab !== 'beoordelingen' && styles.paneelDicht,
        )}
        data-vakken={compactDocent ? '' : undefined}
        data-onderdeel={compactDocent ? 'beoordelingen' : undefined}
        data-dicht={compactDocent && tab !== 'beoordelingen' ? '' : undefined}
      >
        {isDocent &&
          inVak(
            <Beoordelingen
              lijst={beoordelingen}
              actiefId={actief?.id ?? null}
              onOpen={(id) => {
                // De beoordeling die al open is, verandert niet: dan is er
                // geen effect dat het project laat zien.
                if (id === actief?.id) setTab('project');
                openBeoordeling(id);
              }}
              onVerwijder={verwijderBeoordeling}
              onVerwijderAlles={verwijderAlles}
              opslagFout={opslagFout ?? (geenOpslag ? OPSLAG_FOUT : null)}
              bezig={exporting}
            />,
          )}
        {inVak(
          <>
            {isDocent && (
              <>
                <h2 className={styles.nieuwKop}>Nieuwe beoordeling</h2>
                <label className={styles.naamLabel} htmlFor="nieuwe-leerling">
                  Naam van de leerling
                </label>
                <input
                  id="nieuwe-leerling"
                  className={styles.naamInput}
                  value={nieuweNaam}
                  onChange={(e) => {
                    nieuweNaamRef.current = e.target.value;
                    setNieuweNaam(e.target.value);
                  }}
                  placeholder="Bijvoorbeeld Sam, 5V2"
                  autoComplete="off"
                />
              </>
            )}
            <UploadZone
              config={config}
              onLoaded={handleLoaded}
              onError={handleError}
              busy={busy || exporting}
              setBusy={setBusy}
              docent={isDocent}
              klein={compact && !!report}
            />
            {!isDocent && !report && voorUpload}
            {/* De leerlingpagina zegt dit zelf, in zijn lestekst; de docentpagina
                heeft geen lestekst, en daar uploadt iemand het werk van anderen. */}
            {isDocent && (
              <p className={styles.privacy}>
                De bestanden gaan nooit naar een server: alles gebeurt in deze browser, en de
                beoordelingen blijven op deze computer.
              </p>
            )}
            {busy && <output className={styles.status}>Bezig met analyseren...</output>}
            {error && (
              <p className={styles.error} role="alert">
                {error}
              </p>
            )}
          </>,
        )}
      </div>

      {report && !isDocent && (
        <>
          <Waarschuwingen warnings={report.warnings} />
          {compact ? (
            <div className={styles.naastElkaar} data-vakken="">
              <div className={styles.vak}>
                {report.overzicht ? (
                  <Overzicht overzicht={report.overzicht} config={config} />
                ) : (
                  <FileStats report={report} config={config} />
                )}
                {ideButton}
              </div>
              <div className={styles.vak}>
                {files && <PhotoStrip files={files} config={config} variant="leerling" />}
              </div>
            </div>
          ) : (
            <>
              <div className={styles.reportHeader}>
                {report.overzicht ? (
                  <Overzicht overzicht={report.overzicht} config={config} />
                ) : (
                  <FileStats report={report} config={config} />
                )}
                {ideButton}
              </div>
              {files && <PhotoStrip files={files} config={config} variant="leerling" />}
            </>
          )}
          <Samenhang fouten={report.samenhang ?? []} onToonPlekken={toonPlekken} />
          {ideError && (
            <p className={`${styles.error} ${styles.noPrint}`} role="alert">
              {ideError}
            </p>
          )}
        </>
      )}

      {effectiefRapport && isDocent && (
        <div
          ref={reportRef}
          className={clsx(
            styles.rapport,
            compactDocent && tab === 'beoordelingen' && styles.paneelDicht,
          )}
        >
          {actief && (
            <div className={styles.leerlingRij}>
              {!compactDocent && naamveld}
              <h2 className={styles.naamPrint}>{actief.naam}</h2>
            </div>
          )}
          {config.tracks && config.tracks.length > 1 && (
            <div className={styles.trackRow}>
              <span className={styles.trackLabel}>Leerroute:</span>
              {config.tracks.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className={`${styles.trackButton} ${track === t.id ? styles.trackButtonActief : ''}`}
                  aria-pressed={track === t.id}
                  onClick={() => kiesTrack(t.id)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}
          {compactDocent
            ? paneel(
                'project',
                <div className={styles.naastElkaar} data-vakken="">
                  <div className={styles.vak}>
                    {ideError && (
                      <p className={`${styles.error} ${styles.noPrint}`} role="alert">
                        {ideError}
                      </p>
                    )}
                    <ReportView
                      report={effectiefRapport}
                      config={config}
                      activeLevel={activeLevel}
                      track={track}
                      onToggleHandmatig={toggleHandmatig}
                      onToonPlekken={toonPlekken}
                    />
                  </div>
                  <div className={styles.vak}>
                    {files && <PhotoStrip files={files} config={config} />}
                  </div>
                </div>,
              )
            : rapportOnderElkaar}

          {isDocent && config.leerdoelen && actief && (
            <Cijfer
              report={effectiefRapport}
              config={config}
              track={track}
              bloom={actief.bloom ?? bloomUitOudeVinkjes(config.oudeVinkjes, actief.handmatig)}
              moeilijkheid={gekozenMoeilijkheid(
                actief,
                track,
                (a, b) => geldigeTrack(config, a) === geldigeTrack(config, b),
              )}
              onBloom={kiesBloom}
              onMoeilijkheid={kiesMoeilijkheid}
            />
          )}

          {actief &&
            files &&
            paneel(
              'vragen',
              inVak(
                <Vragen
                  vragen={actief.vragen}
                  files={files}
                  onWijzig={wijzigVragen}
                  onOpen={toonVraag}
                  viaOverzicht={config.concepts.length === 0 && !!config.overzicht}
                />,
              ),
              true,
            )}

          {paneel(
            'opmerkingen',
            <section className={styles.teacherPanel}>
              <label className={styles.notesLabel} htmlFor="docent-opmerkingen">
                Opmerkingen voor de leerling
              </label>
              <textarea
                id="docent-opmerkingen"
                className={`${styles.notesInput} ${styles.noPrint}`}
                value={notes}
                onChange={(e) => wijzigNotes(e.target.value)}
                rows={5}
                placeholder="Typ hier je feedback. Deze verschijnt in de opgeslagen PDF."
              />
              {notes.trim() !== '' && <div className={styles.notesPrint}>{notes}</div>}
              <button
                type="button"
                className={`${styles.printButton} ${styles.noPrint}`}
                onClick={handleExportPdf}
                disabled={exporting || busy}
              >
                {exporting ? 'PDF maken...' : 'Opslaan als PDF'}
              </button>
              {pdfError && (
                <p className={`${styles.error} ${styles.noPrint}`} role="alert">
                  {pdfError}
                </p>
              )}
              {pdfKlaarVoor && (
                <output className={`${styles.pdfKlaar} ${styles.noPrint}`}>
                  {meldingNaBewaren(pdfKlaarVoor.bewaard).melding}
                  {actief && pdfKlaarVoor.id === actief.id && (
                    <>
                      {' '}
                      {meldingNaBewaren(pdfKlaarVoor.bewaard).klaar} {actief.naam}?{' '}
                      <button
                        type="button"
                        className={styles.linkKnop}
                        onClick={() => verwijderBeoordeling(actief)}
                      >
                        Verwijder deze beoordeling
                      </button>
                    </>
                  )}
                </output>
              )}
            </section>,
          )}
        </div>
      )}

      {files && (
        <CodeWeergave
          files={files}
          textKinds={config.textKinds}
          bibliotheek={config.bibliotheek}
          open={codeOpen}
          onSluit={() => setCodeOpen(null)}
          onMarkeer={actief ? markeer : undefined}
        />
      )}
    </div>
  );

  if (isDocent) {
    return (
      <TeacherGate password={config.teacher.password} storageKey={config.teacher.storageKey}>
        {content}
      </TeacherGate>
    );
  }
  return content;
}
