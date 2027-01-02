import EditorHulp, { SNELTOETSEN_MONACO } from '@coderius/shared/components/EditorHulp';
import FoutMelding from '@coderius/shared/components/FoutMelding';
import Keuzelijst from '@coderius/shared/components/Keuzelijst';
import { bevestig, meld, vraag } from '@coderius/shared/dialoog';
import { PREFIX } from '@coderius/shared/projectlink';
import useBaseUrl from '@docusaurus/useBaseUrl';
import clsx from 'clsx';
import {
  Check,
  Download,
  FilePlus,
  FolderOpen,
  FolderPlus,
  LoaderCircle,
  Maximize2,
  Minimize2,
  Pencil,
  Plus,
  Trash2,
  TriangleAlert,
  Upload,
  X,
} from 'lucide-react';
import {
  type CSSProperties,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { downloadBestand } from '../../lib/download';
import { languageForPath } from '../../lib/languages';
import { useSiteId } from '../../lib/siteId';
import { leesBestand } from '../../lib/upload';
import { useVolledigScherm } from '../../lib/volledigScherm';
import MonacoPane from '../../monaco/MonacoPane';
import { RUNNER_META } from '../../runners/registry';
import type { RunnerId } from '../../runners/types';
import {
  MAX_UPLOAD_BYTES,
  isDataUrl,
  leesbareGrootte,
  uploadPad,
  veiligeBestandsnaam,
} from '../../vfs/bestanden';
import { bestandenVan } from '../../vfs/bron';
import { listProjects, loadProject, newProjectId, projectOpslag } from '../../vfs/store';
import { BUILTIN_TEMPLATES } from '../../vfs/templates';
import type { Project, ProjectSummary, ProjectTemplate } from '../../vfs/types';
import Console from '../shared/Console';
import RunControls from '../shared/RunControls';
import { useRunSession } from '../shared/useRunSession';
import BalkKnop from './BalkKnop';
import BestandVoorbeeld from './BestandVoorbeeld';
import FileTree from './FileTree';
import { maakBewaarder } from './bewaarder';
import { foutInBestand } from './foutInBestand';
import { useFoutNaPauze } from './foutNaPauze';
import type { ProjectEditorProps } from './index';
import { useLaadVooraf } from './laadVooraf';
import { naastBestand } from './naast';
import {
  deleteFromProject,
  isDeletedPath,
  isValidPath,
  plekBezet,
  renameInProject,
  renamedPath,
} from './paths';
import { vrijeNaam } from './projectnaam';
import styles from './styles.module.css';
import { luisterNaarLinks, projectUitLink } from './uitLink';
import type { UitZip } from './uitZip';
import { isVerouderd } from './verouderd';

const AUTOSAVE_DEBOUNCE_MS = 500;
const AUTO_RUN_DEBOUNCE_MS = 600;
// Zo lang wacht Uitvoeren hoogstens op het opslaan.
const OPSLAAN_VOOR_RUN_MS = 1500;

const DEFAULT_RUNNERS: RunnerId[] = ['python', 'web', 'micropython'];

export default function ProjectEditorImpl({
  runners = DEFAULT_RUNNERS,
  storagePrefix: eigenPrefix,
  templates,
  height = '100%',
}: ProjectEditorProps): ReactNode {
  // Standaard de database van deze site (projectOpslag), niet één voor het hele vak.
  const siteId = useSiteId();
  const basisUrl = useBaseUrl('/');
  const storagePrefix = eigenPrefix ?? projectOpslag(siteId);
  const allTemplates = useMemo(
    () => [...BUILTIN_TEMPLATES, ...(templates ?? [])].filter((t) => runners.includes(t.runnerId)),
    [templates, runners],
  );

  const [summaries, setSummaries] = useState<ProjectSummary[] | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [activePath, setActivePath] = useState<string | null>(null);
  const actiefRef = useRef(activePath);
  actiefRef.current = activePath;
  const [showTemplates, setShowTemplates] = useState(false);
  // De naam van het startproject waarvan de bestanden nu worden opgehaald.
  const [ophalen, setOphalen] = useState<string | null>(null);
  // Telt de keren dat er iets werd opgehaald of afgebroken: Annuleren tijdens
  // het ophalen maakt daarna geen project meer.
  const ophaalVersieRef = useRef(0);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'mislukt'>('idle');

  const sessionResetRef = useRef<() => void>(() => {});
  const session = useRunSession(project?.runnerId ?? 'python');
  sessionResetRef.current = session.reset;

  // Het hele project (bestanden, editor, uitvoer) op volledig scherm; zonder
  // navbar en browserbalken is er op een schoollaptop van 1366x768 merkbaar
  // meer regels code te zien.
  const rootRef = useRef<HTMLDivElement>(null);
  const volledig = useVolledigScherm(rootRef);
  // Of alleen één paneel: de code om rustig te lezen, of het voorbeeld van
  // een website op de volle breedte van het scherm.
  const editorRef = useRef<HTMLElement>(null);
  const editorVol = useVolledigScherm(editorRef);
  const uitvoerRef = useRef<HTMLElement>(null);
  const uitvoerVol = useVolledigScherm(uitvoerRef);
  // De bestanden van de laatste run: is het project sindsdien veranderd, dan
  // zegt een paneel zonder live voorbeeld dat de wijziging nog niet draait.
  const [gedraaid, setGedraaid] = useState<Record<string, string> | null>(null);
  const projectRef = useRef(project);
  projectRef.current = project;

  // Wat er in de opslag gaat, en wanneer: ook als een ander tabblad hetzelfde
  // project open heeft (bewaarder.ts).
  const bewaarder = useMemo(() => maakBewaarder(storagePrefix), [storagePrefix]);

  // De code staat in beeld: pas dan laadt een runner alvast (useLaadVooraf).
  const [codeInBeeld, setCodeInBeeld] = useState(false);
  useLaadVooraf(session.runner, codeInBeeld);

  // `open`: het bestand dat de leerling ziet; een link naar een script uit
  // Veiligheid opent dat script naast het startbestand.
  const switchToProject = useCallback((next: Project, open = next.entry) => {
    setProject(next);
    setOpenTabs(open === next.entry ? [next.entry] : [next.entry, open]);
    setActivePath(open);
    setShowTemplates(false);
    setSaveState('idle');
    // Console-output hoort bij het vorige project.
    sessionResetRef.current();
    setGedraaid(null);
  }, []);

  // Een project dat al in de opslag staat.
  const openOpgeslagen = useCallback(
    (next: Project, open?: string) => {
      bewaarder.geladen(next);
      switchToProject(next, open);
    },
    [bewaarder, switchToProject],
  );

  // Telt de projecten die een link in een open tabblad opende.
  const linkVersieRef = useRef(0);

  // Bij het openen: projectlijst laden en het meest recente project openen.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      // Een link uit een les ("Open in de editor") gaat voor het laatste
      // project. Het #-deel gaat daarna uit de adresbalk: herladen opent dan
      // gewoon het project, en de link maakt geen tweede.
      const hash = typeof window !== 'undefined' ? window.location.hash : '';
      if (hash.startsWith(PREFIX)) {
        window.history.replaceState(null, '', window.location.pathname + window.location.search);
      }
      // Een tweede link die binnenkomt terwijl dit nog laadt, gaat voor
      // (luisterNaarLinks): dit project zette anders het zijne eroverheen.
      const versie = linkVersieRef.current;
      // Wat bij het sluiten van de pagina niet meer in de opslag kwam.
      await bewaarder.herstel().catch((err) => console.error('Noodkopie herstellen:', err));
      const uitLink = hash ? await projectUitLink(hash, storagePrefix) : null;
      const list = await listProjects(storagePrefix);
      if (cancelled) return;
      setSummaries(list);
      if (linkVersieRef.current !== versie) return;
      if (uitLink) {
        openOpgeslagen(uitLink.project, uitLink.open);
      } else if (list.length > 0) {
        const latest = await loadProject(storagePrefix, list[0].id);
        // Ook hier: een link die tijdens het laden kwam, staat al open.
        if (!cancelled && latest && linkVersieRef.current === versie) openOpgeslagen(latest);
      } else {
        setShowTemplates(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [bewaarder, storagePrefix, openOpgeslagen]);

  // De melding dat opslaan niet lukt, komt één keer, tot het weer lukt: elke
  // halve seconde typen gaf anders een nieuw venster.
  const misluktGemeldRef = useRef(false);
  // De kopie waarover de melding al kwam.
  const kopieGemeldRef = useRef<string | null>(null);

  const persist = useCallback(
    async (p: Project, { stil = false } = {}): Promise<boolean> => {
      try {
        const uit = await bewaarder.bewaar(p);
        misluktGemeldRef.current = false;
        if (uit.soort === 'kopie' && projectRef.current?.id === p.id) {
          const { id, name } = uit.project;
          setProject((prev) => (prev?.id === p.id ? { ...prev, id, name } : prev));
          setSummaries(await listProjects(storagePrefix));
          if (kopieGemeldRef.current === id) return true;
          kopieGemeldRef.current = id;
          void meld(
            `Je hebt dit project ook in een ander tabblad veranderd. Die versie blijft staan. Wat je hier schreef, staat nu in "${name}".`,
            { titel: 'Opgeslagen als kopie' },
          );
        } else if (uit.soort === 'bewaard') {
          setSummaries((prev) => {
            const summary = {
              id: p.id,
              name: p.name,
              runnerId: p.runnerId,
              updatedAt: p.updatedAt,
            };
            return [summary, ...(prev ?? []).filter((s) => s.id !== p.id)];
          });
        }
        // "Opgeslagen" pas als de laatste wijziging er staat, niet een eerdere.
        if (projectRef.current && !bewaarder.vuil(projectRef.current)) setSaveState('saved');
        return true;
      } catch (err) {
        console.error('Project opslaan mislukt:', err);
        if (projectRef.current?.id === p.id) setSaveState('mislukt');
        if (!stil && !misluktGemeldRef.current) {
          misluktGemeldRef.current = true;
          void meld(
            'De browser kon je laatste wijzigingen niet opslaan. Misschien is de schijf vol, of houdt de browser het tegen. Download je project met Downloaden (.zip) voordat je de pagina sluit.',
            { titel: 'Niet opgeslagen' },
          );
        }
        return false;
      }
    },
    [bewaarder, storagePrefix],
  );

  // Voordat er een ander project open komt: eerst het werk in dit project
  // opslaan. Lukt dat niet, dan beslist de leerling.
  const magWeg = useCallback(async (): Promise<boolean> => {
    const huidig = projectRef.current;
    if (!huidig || !bewaarder.vuil(huidig) || (await persist(huidig, { stil: true }))) return true;
    return bevestig(
      `Je laatste wijzigingen in "${huidig.name}" konden niet opgeslagen worden. Ga je door, dan ben je ze kwijt. Download het project eerst als je ze wilt bewaren.`,
      { titel: 'Niet opgeslagen', bevestigLabel: 'Toch doorgaan', gevaarlijk: true },
    );
  }, [bewaarder, persist]);

  // Autosave met debounce; direct wegschrijven bij tab-sluiten/verbergen.
  useEffect(() => {
    if (!project) return;
    if (!bewaarder.vuil(project)) {
      setSaveState('saved');
      return;
    }
    const timer = window.setTimeout(() => void persist(project), AUTOSAVE_DEBOUNCE_MS);
    const flush = () => {
      if (projectRef.current) void persist(projectRef.current);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    const sluit = () => {
      if (projectRef.current) bewaarder.noodkopie(projectRef.current, true);
      flush();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', sluit);
    window.addEventListener('beforeunload', sluit);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', sluit);
      window.removeEventListener('beforeunload', sluit);
    };
  }, [project, persist, bewaarder]);

  // Terug in dit tabblad: is het project intussen in een ander tabblad
  // veranderd, en hier niet, dan komt die versie in beeld. Zo werkt niemand
  // verder in code van gisteren.
  useEffect(() => {
    const kijk = async () => {
      const huidig = projectRef.current;
      if (!huidig || document.visibilityState === 'hidden') return;
      const nieuw = await bewaarder.ververs(huidig).catch(() => null);
      // Intussen getypt, of een ander project geopend: laat het zo.
      if (!nieuw || projectRef.current !== huidig) return;
      bewaarder.geladen(nieuw);
      // Meteen ook hier: wie nu typt, werkt verder op deze versie.
      projectRef.current = nieuw;
      setProject(nieuw);
      const over = (pad: string) => nieuw.files[pad] !== undefined;
      const open = actiefRef.current;
      const actief = open && over(open) ? open : nieuw.entry;
      setOpenTabs((tabs) => {
        const nog = tabs.filter(over);
        return nog.includes(actief) ? nog : [...nog, actief];
      });
      setActivePath(actief);
    };
    const luister = () => void kijk();
    // Een tabblad dat sluit, schrijft zijn noodkopie soms pas als dit al open is.
    const opNoodkopie = async (e: StorageEvent) => {
      if (!e.newValue || !bewaarder.isNoodkopie(e.key)) return;
      try {
        await bewaarder.herstel(true);
        setSummaries(await listProjects(storagePrefix));
      } catch (err) {
        console.error('Noodkopie herstellen:', err);
      }
      await kijk();
    };
    const luisterNaarLade = (e: StorageEvent) => void opNoodkopie(e);
    window.addEventListener('storage', luisterNaarLade);
    window.addEventListener('focus', luister);
    document.addEventListener('visibilitychange', luister);
    return () => {
      window.removeEventListener('storage', luisterNaarLade);
      window.removeEventListener('focus', luister);
      document.removeEventListener('visibilitychange', luister);
    };
  }, [bewaarder, storagePrefix]);

  const mutateProject = useCallback(
    (mutate: (p: Project) => Project) => {
      const huidig = projectRef.current;
      if (!huidig) return;
      setSaveState((nu) => (nu === 'mislukt' ? nu : 'saving'));
      // Altijd een nieuwe versie, ook bij twee wijzigingen in dezelfde milliseconde.
      const volgende = {
        ...mutate(huidig),
        updatedAt: Math.max(Date.now(), huidig.updatedAt + 1),
      };
      projectRef.current = volgende;
      setProject(volgende);
      // Hier, in de toetsaanslag, en niet na de volgende render: laadt Python
      // net, dan komt die pas als de browser weer vrij is.
      bewaarder.noodkopie(volgende, false);
    },
    [bewaarder],
  );

  // ---- projectbeheer ----

  const createFromTemplate = useCallback(
    async (template: ProjectTemplate) => {
      const name = await vraag('Hoe heet je project?', {
        titel: 'Nieuw project',
        standaard: template.name,
        bevestigLabel: 'Maken',
      });
      if (name === null) return;
      // Bestanden die het startproject pas nu ophaalt (de CS50-projecten). Zolang
      // dat duurt, zegt de kiezer het en staan de kaarten uit: een tweede klik
      // gaf anders een tweede project.
      let files: Record<string, string>;
      const versie = ++ophaalVersieRef.current;
      if (template.bron) setOphalen(template.name);
      try {
        files = await bestandenVan(template, basisUrl);
      } catch (err) {
        console.error('Startproject ophalen mislukt:', err);
        // Afgebroken met Annuleren: geen melding over iets wat niet meer hoeft.
        if (versie !== ophaalVersieRef.current) return;
        await meld(
          'De bestanden van dit project konden niet opgehaald worden. Controleer je internetverbinding en probeer het opnieuw.',
          { titel: 'Project niet gemaakt' },
        );
        return;
      } finally {
        // Na Annuleren is de staat al opgeruimd, en kan er een nieuw ophalen lopen.
        if (versie === ophaalVersieRef.current) setOphalen(null);
      }
      if (versie !== ophaalVersieRef.current) return;
      // Openstaande wijzigingen van het huidige project niet kwijtraken.
      if (!(await magWeg())) return;
      const now = Date.now();
      const next: Project = {
        id: newProjectId(),
        name: name || template.name,
        runnerId: template.runnerId,
        entry: template.entry,
        files,
        folders: [],
        createdAt: now,
        updatedAt: now,
      };
      switchToProject(next);
      void persist(next);
    },
    [basisUrl, magWeg, persist, switchToProject],
  );

  // Een zip van Downloaden (.zip), of een ingepakte map, als nieuw project
  // (uitZip.ts). Een project dat er al staat, blijft staan: heten ze hetzelfde,
  // dan krijgt dit er een nummer achter.
  const zipInvoerRef = useRef<HTMLInputElement>(null);
  const openZip = useCallback(
    async (bestand: File) => {
      const versie = ++ophaalVersieRef.current;
      setOphalen(bestand.name);
      let uit: UitZip;
      try {
        const { projectUitZip } = await import('./uitZip');
        uit = projectUitZip(new Uint8Array(await bestand.arrayBuffer()), bestand.name, runners);
      } catch (err) {
        if (versie !== ophaalVersieRef.current) return;
        const eigen = err instanceof Error && err.name === 'ZipFout';
        if (!eigen) console.error('Zip openen mislukt:', err);
        await meld(eigen ? err.message : 'Probeer het nog een keer, of ververs de pagina.', {
          titel: 'De zip kon niet open',
        });
        return;
      } finally {
        if (versie === ophaalVersieRef.current) setOphalen(null);
      }
      if (versie !== ophaalVersieRef.current) return;
      if (!(await magWeg())) return;
      const bezet = (await listProjects(storagePrefix)).map((p) => p.name);
      const now = Date.now();
      const next: Project = {
        id: newProjectId(),
        name: vrijeNaam(uit.naam, bezet),
        runnerId: uit.runnerId,
        entry: uit.entry,
        files: uit.files,
        folders: uit.folders,
        createdAt: now,
        updatedAt: now,
      };
      switchToProject(next);
      void persist(next);
      if (uit.overgeslagen.length > 0) {
        const een = uit.overgeslagen.length === 1;
        await meld(
          `${uit.overgeslagen.join(', ')} ${een ? 'zit' : 'zitten'} niet in je project: groter dan ${leesbareGrootte(MAX_UPLOAD_BYTES)}, of een naam die de editor niet aankan.`,
          { titel: een ? 'Eén bestand overgeslagen' : 'Bestanden overgeslagen' },
        );
      }
    },
    [runners, magWeg, persist, storagePrefix, switchToProject],
  );

  const openProject = useCallback(
    async (id: string) => {
      if (projectRef.current?.id === id) return;
      if (!(await magWeg())) return;
      const next = await loadProject(storagePrefix, id);
      if (next) openOpgeslagen(next);
    },
    [magWeg, storagePrefix, openOpgeslagen],
  );

  // Een tweede link uit een les komt in hetzelfde tabblad: alleen het #-deel
  // verandert, en Python en FastAPI hoeven niet opnieuw te laden (uitLink.ts).
  useEffect(
    () =>
      luisterNaarLinks(storagePrefix, {
        bewaar: async () => {
          if (!(await magWeg())) throw new Error('De leerling blijft in dit project.');
        },
        open: async ({ project: next, open }) => {
          linkVersieRef.current += 1;
          setSummaries(await listProjects(storagePrefix));
          if (projectRef.current?.id !== next.id) {
            openOpgeslagen(next, open);
            return;
          }
          // De link schreef het project opnieuw weg: die versie is van hier.
          const schoon = !bewaarder.vuil(projectRef.current);
          bewaarder.geladen(next);
          if (schoon) setProject(next);
          // Hetzelfde project staat al open: alleen het bestand erbij, zodat
          // een app die draait blijft draaien.
          setOpenTabs((tabs) => (tabs.includes(open) ? tabs : [...tabs, open]));
          setActivePath(open);
        },
      }),
    [bewaarder, magWeg, storagePrefix, openOpgeslagen],
  );

  const renameProject = useCallback(async () => {
    if (!projectRef.current) return;
    const name = await vraag('Nieuwe naam voor dit project:', {
      titel: 'Project hernoemen',
      standaard: projectRef.current.name,
      bevestigLabel: 'Hernoemen',
      valideer: (w) => (w ? null : 'Geef het project een naam.'),
    });
    if (!name) return;
    mutateProject((p) => ({ ...p, name }));
  }, [mutateProject]);

  const removeProject = useCallback(async () => {
    const current = projectRef.current;
    if (!current) return;
    const zeker = await bevestig(
      `"${current.name}" en alle bestanden erin verdwijnen uit deze browser. Download het eerst als je het wilt bewaren.`,
      { titel: 'Project verwijderen?', bevestigLabel: 'Verwijderen', gevaarlijk: true },
    );
    if (!zeker) return;
    try {
      await bewaarder.verwijder(current.id);
    } catch (err) {
      console.error('Project verwijderen mislukt:', err);
      await meld('Probeer het nog een keer, of ververs de pagina.', {
        titel: 'Verwijderen is niet gelukt',
      });
      return;
    }
    const list = await listProjects(storagePrefix);
    setSummaries(list);
    if (list.length > 0) {
      const next = await loadProject(storagePrefix, list[0].id);
      if (next) {
        openOpgeslagen(next);
        return;
      }
    }
    setProject(null);
    setOpenTabs([]);
    setActivePath(null);
    setShowTemplates(true);
  }, [bewaarder, storagePrefix, openOpgeslagen]);

  // fflate laadt pas bij de klik: de meeste leerlingen downloaden nooit, en
  // dan hoort het niet in de bundel van de editor.
  const downloadProject = useCallback(async () => {
    const current = projectRef.current;
    if (!current) return;
    try {
      const { projectNaarZip, zipBestandsnaam } = await import('./zip');
      downloadBestand(projectNaarZip(current), zipBestandsnaam(current.name), 'application/zip');
    } catch {
      void meld('Probeer het nog een keer, of ververs de pagina.', {
        titel: 'Downloaden is niet gelukt',
      });
    }
  }, []);

  // ---- bestandsbeheer ----

  const openFile = useCallback((path: string) => {
    setOpenTabs((tabs) => (tabs.includes(path) ? tabs : [...tabs, path]));
    setActivePath(path);
  }, []);

  const closeTab = useCallback((path: string) => {
    setOpenTabs((tabs) => {
      const next = tabs.filter((t) => t !== path);
      setActivePath((current) =>
        current === path ? (next.length > 0 ? next[next.length - 1] : null) : current,
      );
      return next;
    });
  }, []);

  const newFile = useCallback(async () => {
    const current = projectRef.current;
    if (!current) return;
    // Met de map erbij: een map in de lijst is geen plek om op te klikken, en
    // wie eerst de map templates maakte en dan index.html, kreeg het bestand
    // ernaast in plaats van erin.
    const path = await vraag(
      'Naam van het nieuwe bestand. Hoort het in een map, zet die er dan voor.',
      {
        titel: 'Nieuw bestand',
        placeholder: 'utils.py of templates/index.html',
        bevestigLabel: 'Maken',
        valideer: (w) => {
          if (!isValidPath(w)) return 'Dat is geen geldige bestandsnaam.';
          return plekBezet(current, w);
        },
      },
    );
    if (!path) return;
    mutateProject((p) => ({ ...p, files: { ...p.files, [path]: '' } }));
    openFile(path);
  }, [mutateProject, openFile]);

  const newFolder = useCallback(async () => {
    const current = projectRef.current;
    if (!current) return;
    const path = await vraag('Naam van de nieuwe map:', {
      titel: 'Nieuwe map',
      placeholder: 'afbeeldingen',
      bevestigLabel: 'Maken',
      valideer: (w) => (isValidPath(w) ? plekBezet(current, w) : 'Dat is geen geldige mapnaam.'),
    });
    if (!path) return;
    mutateProject((p) => ({ ...p, folders: [...p.folders, path] }));
  }, [mutateProject]);

  // ---- uploaden ----

  // Eén verborgen <input type="file"> voor alle uploadknoppen; uploadMapRef
  // onthoudt in welke map de gekozen bestanden moeten landen.
  const uploadInvoerRef = useRef<HTMLInputElement>(null);
  const uploadMapRef = useRef('');
  const [sleepDoel, setSleepDoelState] = useState<string | null>(null);
  // Ook als ref: drop leest het doel in hetzelfde moment dat dragover het
  // zette, vóór React opnieuw rendert.
  const sleepDoelRef = useRef<string | null>(null);
  const setSleepDoel = useCallback((doel: string | null) => {
    sleepDoelRef.current = doel;
    setSleepDoelState(doel);
  }, []);

  const uploadNaar = useCallback((map: string) => {
    uploadMapRef.current = map;
    uploadInvoerRef.current?.click();
  }, []);

  const voegBestandenToe = useCallback(
    async (map: string, lijst: FileList | File[]) => {
      const bestanden = Array.from(lijst);
      if (!projectRef.current || bestanden.length === 0) return;
      // Een zip in het project zelf doet niets; meestal is het een project dat
      // de leerling terug wil.
      if (bestanden.length === 1 && /\.zip$/i.test(bestanden[0].name)) {
        const openen = await bevestig(
          `Wil je ${bestanden[0].name} openen als een nieuw project? Je kunt de zip ook als bestand in dit project zetten.`,
          {
            titel: 'Een zip openen',
            bevestigLabel: 'Openen als project',
            annuleerLabel: 'In dit project zetten',
          },
        );
        if (openen) return openZip(bestanden[0]);
      }
      const nieuw: Record<string, string> = {};
      const teGroot: string[] = [];
      const mislukt: string[] = [];
      const geenPlek: string[] = [];
      for (const bestand of bestanden) {
        if (bestand.size > MAX_UPLOAD_BYTES) {
          teGroot.push(bestand.name);
          continue;
        }
        const pad = uploadPad(map, veiligeBestandsnaam(bestand.name));
        const huidig = projectRef.current;
        if (!huidig) return;
        if (huidig.files[pad] !== undefined || nieuw[pad] !== undefined) {
          const vervangen = await bevestig(`${pad} staat al in je project.`, {
            titel: 'Bestand vervangen?',
            bevestigLabel: 'Vervangen',
            annuleerLabel: 'Overslaan',
          });
          if (!vervangen) continue;
        } else if (plekBezet(huidig, pad)) {
          geenPlek.push(pad);
          continue;
        }
        try {
          nieuw[pad] = await leesBestand(bestand);
        } catch {
          mislukt.push(bestand.name);
        }
      }
      const paden = Object.keys(nieuw);
      if (paden.length > 0) {
        mutateProject((p) => ({ ...p, files: { ...p.files, ...nieuw } }));
        openFile(paden[0]);
      }
      if (teGroot.length > 0) {
        const een = teGroot.length === 1;
        await meld(
          `${teGroot.join(', ')} ${een ? 'is' : 'zijn'} groter dan ${leesbareGrootte(MAX_UPLOAD_BYTES)}. Maak ${een ? 'hem' : 'ze'} kleiner, bijvoorbeeld een foto met minder pixels, en probeer het opnieuw.`,
          { titel: een ? 'Bestand te groot' : 'Bestanden te groot' },
        );
      }
      if (geenPlek.length > 0) {
        const een = geenPlek.length === 1;
        await meld(
          `${geenPlek.join(', ')} ${een ? 'kan' : 'kunnen'} niet in je project: een bestand en een map kunnen niet dezelfde naam hebben. Geef een van de twee een andere naam.`,
          { titel: 'Uploaden niet gelukt' },
        );
      }
      if (mislukt.length > 0) {
        await meld(`${mislukt.join(', ')} kon niet gelezen worden. Probeer het nog een keer.`, {
          titel: 'Uploaden niet gelukt',
        });
      }
    },
    [mutateProject, openFile, openZip],
  );

  const renamePath = useCallback(
    async (path: string, isFolder: boolean) => {
      const current = projectRef.current;
      if (!current) return;
      const next = await vraag('Nieuwe naam, inclusief de map waar het in staat:', {
        titel: isFolder ? 'Map hernoemen' : 'Bestand hernoemen',
        standaard: path,
        bevestigLabel: 'Hernoemen',
        valideer: (w) => {
          if (w === path) return null;
          if (!isValidPath(w)) return 'Dat is geen geldige naam.';
          return plekBezet(current, w, { path, isFolder });
        },
      });
      if (!next || next === path) return;
      mutateProject((p) => renameInProject(p, path, next, isFolder));
      const mapTab = (t: string) => renamedPath(t, path, next, isFolder);
      setOpenTabs((tabs) => tabs.map(mapTab));
      setActivePath((p) => (p ? mapTab(p) : p));
    },
    [mutateProject],
  );

  const deletePath = useCallback(
    async (path: string, isFolder: boolean) => {
      const current = projectRef.current;
      if (!current) return;
      if (isDeletedPath(current.entry, path, isFolder)) {
        await meld(
          `${current.entry} is het bestand dat Uitvoeren start. Zonder dat bestand draait je project niet.`,
          { titel: 'Dit bestand kan niet weg' },
        );
        return;
      }
      const label = isFolder ? `De map "${path}" en alles erin` : `"${path}"`;
      const zeker = await bevestig(`${label} verdwijnt uit je project.`, {
        titel: isFolder ? 'Map verwijderen?' : 'Bestand verwijderen?',
        bevestigLabel: 'Verwijderen',
        gevaarlijk: true,
      });
      if (!zeker) return;
      mutateProject((p) => deleteFromProject(p, path, isFolder));
      setOpenTabs((tabs) => tabs.filter((t) => !isDeletedPath(t, path, isFolder)));
      setActivePath((p) => (p && !isDeletedPath(p, path, isFolder) ? p : null));
    },
    [mutateProject],
  );

  const handleChange = useCallback(
    (value: string) => {
      if (!activePath) return;
      mutateProject((p) => ({ ...p, files: { ...p.files, [activePath]: value } }));
    },
    [activePath, mutateProject],
  );

  // ---- uitvoeren ----

  const sessionRef = useRef(session);
  sessionRef.current = session;

  // Eerst opslaan, dan draaien: code die de browser laat vastlopen, nam anders
  // de laatste wijziging mee (opslaan gebeurt een halve seconde na het typen).
  // Hapert de opslag, dan draait het programma na even wachten toch.
  const startenRef = useRef(false);
  const naOpslaan = useCallback(
    async (draai: (current: Project) => void) => {
      if (!projectRef.current || startenRef.current) return;
      // De sneltoets tijdens een run die zich niet opnieuw laat starten.
      if (sessionRef.current.running && sessionRef.current.runner?.eenRunTegelijk) return;
      startenRef.current = true;
      try {
        await Promise.race([
          persist(projectRef.current),
          new Promise((klaar) => window.setTimeout(klaar, OPSLAAN_VOOR_RUN_MS)),
        ]);
      } finally {
        startenRef.current = false;
      }
      if (projectRef.current) draai(projectRef.current);
    },
    [persist],
  );

  const handleRun = useCallback(() => {
    void naOpslaan((current) => {
      session.clear();
      setGedraaid(current.files);
      void session.run(current.files, current.entry, { mappen: current.folders });
    });
  }, [naOpslaan, session.run, session.clear]);

  // Een script naast de app (FastAPI): het open bestand, zonder de app te
  // stoppen en zonder de uitvoer leeg te maken.
  const naast = naastBestand(session.runner, activePath, project?.entry);
  const handleRunNaast = useCallback(() => {
    if (!naast) return;
    void naOpslaan((current) => {
      void session.runFile(current.files, naast, { mappen: current.folders });
    });
  }, [naast, naOpslaan, session.runFile]);

  const runRef = useRef(handleRun);
  runRef.current = handleRun;

  // Live preview voor runners met autoRun (web).
  const wantAutoRun = session.runner?.capabilities.autoRun ?? false;
  useEffect(() => {
    if (!wantAutoRun || !project) return;
    const timer = window.setTimeout(() => {
      void session.run(project.files, project.entry, { mappen: project.folders });
    }, AUTO_RUN_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [wantAutoRun, project, session.run]);

  // De melding boven de code bij een fout, met links naar de uitleg van de
  // cursus die deze taal leert (Runner.foutUitleg). Bij een live project
  // (web) pas als de leerling even niet typt.
  const zichtbareFout = useFoutNaPauze(session.fout, wantAutoRun, project?.files, project?.id);

  // ---- render ----

  if (summaries === null) {
    return <div className={styles.loading}>Projecten laden…</div>;
  }

  const runner = session.runner;
  const Preview = runner?.capabilities.preview ? runner.PreviewComponent : undefined;
  // Voorbeeld is het woord voor een website; een spel van play heet Spel.
  const previewLabel = runner?.previewLabel ?? 'Voorbeeld';
  const Input = runner?.InputComponent;

  return (
    <div ref={rootRef} className={styles.root} style={{ height }}>
      <div className={styles.projectBar}>
        <div className={styles.barGroep}>
          {project && (
            <Keuzelijst
              className={styles.projectKiezer}
              label="Project"
              title="Ander project openen"
              waarde={project.id}
              // Per taal gegroepeerd; de taal van het open project staat al
              // in het label op de knop, dus niet ook in de naam.
              opties={(summaries ?? []).map((s) => ({
                waarde: s.id,
                label: s.name,
                groep: RUNNER_META[s.runnerId]?.label ?? s.runnerId,
              }))}
              onKies={(id) => void openProject(id)}
              voor={<FolderOpen aria-hidden="true" size={16} className={styles.projectIcoon} />}
              na={
                <span className={styles.taalBadge}>
                  {RUNNER_META[project.runnerId]?.label ?? project.runnerId}
                </span>
              }
            />
          )}
          <BalkKnop
            icoon={Plus}
            label="Nieuw project"
            title="Een nieuw project beginnen, of een .zip openen"
            onClick={() => setShowTemplates(true)}
          />
          {project && (
            <>
              <fieldset className={styles.knopGroep} aria-label="Dit project">
                <BalkKnop
                  icoon={Pencil}
                  label="Hernoemen"
                  title="Dit project een andere naam geven"
                  onClick={() => void renameProject()}
                />
                <BalkKnop
                  icoon={Download}
                  label="Downloaden (.zip)"
                  title="Het hele project als .zip-bestand, als reservekopie of om in te leveren"
                  onClick={() => void downloadProject()}
                />
                <BalkKnop
                  icoon={Trash2}
                  label="Verwijderen"
                  title="Dit project uit deze browser verwijderen"
                  gevaarlijk
                  onClick={() => void removeProject()}
                />
              </fieldset>
              <output className={styles.saveState}>
                {saveState === 'saving' && (
                  <>
                    <LoaderCircle aria-hidden="true" size={14} className={styles.draait} />
                    Opslaan…
                  </>
                )}
                {saveState === 'saved' && (
                  <>
                    <Check aria-hidden="true" size={14} />
                    Opgeslagen
                  </>
                )}
                {saveState === 'mislukt' && (
                  <span className={styles.nietOpgeslagen}>
                    <TriangleAlert aria-hidden="true" size={14} />
                    Niet opgeslagen
                  </span>
                )}
              </output>
            </>
          )}
        </div>
        <div className={styles.barGroep}>
          {volledig.kan && (
            <BalkKnop
              icoon={volledig.aan ? Minimize2 : Maximize2}
              label={volledig.aan ? 'Sluiten (Esc)' : 'Volledig scherm'}
              title={
                volledig.aan
                  ? 'Terug (of druk op Escape)'
                  : 'De hele editor op het beeldscherm, zonder de balken van de site en de browser'
              }
              alleenIcoon
              ingedrukt={volledig.aan}
              onClick={volledig.wissel}
            />
          )}
          {project && (
            <RunControls
              session={session}
              onRun={handleRun}
              sneltoets="Ctrl ↵"
              naast={
                session.runner?.runFile
                  ? { bestand: naast, onRun: handleRunNaast, bezig: session.naastRunning }
                  : undefined
              }
            />
          )}
        </div>
      </div>

      {showTemplates && (
        <div className={styles.templatePicker}>
          <h2 className={styles.templateTitle}>
            {project ? 'Nieuw project' : 'Waar wil je mee aan de slag?'}
          </h2>
          {ophalen && (
            <output className={styles.templateOphalen}>
              {/\.zip$/i.test(ophalen) ? `${ophalen} openen…` : `Bestanden van ${ophalen} ophalen…`}
            </output>
          )}
          <div className={styles.templateGrid}>
            {allTemplates.map((t) => (
              <button
                key={t.id}
                type="button"
                className={styles.templateCard}
                disabled={ophalen !== null}
                onClick={() => void createFromTemplate(t)}
              >
                <span className={styles.templateName}>{t.name}</span>
                <span className={styles.templateDescription}>{t.description}</span>
              </button>
            ))}
            <button
              type="button"
              className={clsx(styles.templateCard, styles.templateZip)}
              disabled={ophalen !== null}
              onClick={() => zipInvoerRef.current?.click()}
            >
              <span className={styles.templateName}>
                <FolderOpen aria-hidden="true" size={16} /> Een .zip openen
              </span>
              <span className={styles.templateDescription}>
                Ga verder met een project dat je eerder bewaarde met Downloaden (.zip), ook van een
                andere computer.
              </span>
            </button>
          </div>
          <input
            ref={zipInvoerRef}
            type="file"
            accept=".zip,application/zip"
            hidden
            data-zip-invoer
            onChange={(e) => {
              const gekozen = e.target.files?.[0];
              // Leeg, zodat hetzelfde bestand nog eens kiezen ook werkt.
              e.target.value = '';
              if (gekozen) void openZip(gekozen);
            }}
          />
          {project && (
            <BalkKnop
              icoon={X}
              label="Annuleren"
              title="Terug naar je project"
              onClick={() => {
                ophaalVersieRef.current++;
                setOphalen(null);
                setShowTemplates(false);
              }}
            />
          )}
        </div>
      )}

      {project && !showTemplates && (
        <div className={styles.main}>
          <aside
            className={clsx(styles.sidebar, sleepDoel === '' && styles.sidebarSleep)}
            // Bestanden slepen: over de zijbalk gaan ze naar de hoofdmap, over
            // een map (FileTree) daarin. Een rij heeft het doel dan al gekozen
            // en preventDefault aangeroepen.
            onDragOver={(e) => {
              if (!e.dataTransfer.types.includes('Files')) return;
              // isDefaultPrevented(), niet e.defaultPrevented: dat veld van
              // React's event blijft staan op de waarde van vóór de rij hem
              // afhandelde, en dan belandde alles in de hoofdmap.
              if (!e.isDefaultPrevented()) setSleepDoel('');
              e.preventDefault();
            }}
            onDragLeave={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setSleepDoel(null);
            }}
            onDrop={(e) => {
              e.preventDefault();
              const map = sleepDoelRef.current ?? '';
              setSleepDoel(null);
              void voegBestandenToe(map, e.dataTransfer.files);
            }}
          >
            <input
              ref={uploadInvoerRef}
              type="file"
              multiple
              hidden
              onChange={(e) => {
                const gekozen = e.target.files;
                if (gekozen) void voegBestandenToe(uploadMapRef.current, gekozen);
                // Leeg, zodat hetzelfde bestand nog eens kiezen ook werkt.
                e.target.value = '';
              }}
            />
            <div className={styles.sidebarHeader}>
              <span>Bestanden</span>
              <span>
                <button
                  type="button"
                  className={styles.treeAction}
                  title="Nieuw bestand"
                  aria-label="Nieuw bestand"
                  onClick={() => void newFile()}
                >
                  <FilePlus aria-hidden="true" size={15} />
                </button>
                <button
                  type="button"
                  className={styles.treeAction}
                  title="Nieuwe map"
                  aria-label="Nieuwe map"
                  onClick={() => void newFolder()}
                >
                  <FolderPlus aria-hidden="true" size={15} />
                </button>
                <button
                  type="button"
                  className={styles.treeAction}
                  title="Bestanden uploaden, zoals afbeeldingen (of sleep ze hierheen)"
                  aria-label="Bestanden uploaden"
                  onClick={() => uploadNaar('')}
                >
                  <Upload aria-hidden="true" size={15} />
                </button>
              </span>
            </div>
            <FileTree
              files={Object.keys(project.files)}
              folders={project.folders}
              activePath={activePath}
              entry={project.entry}
              onOpen={openFile}
              onRename={renamePath}
              onDelete={deletePath}
              onUpload={uploadNaar}
              sleepDoel={sleepDoel}
              onSleepOver={setSleepDoel}
            />
          </aside>

          <section ref={editorRef} className={styles.editorArea} aria-label="Code">
            <div className={styles.paneelKop}>
              <div className={styles.tabs} role="tablist">
                {openTabs.map((tab) => (
                  <span
                    key={tab}
                    className={clsx(styles.tab, tab === activePath && styles.tabActive)}
                  >
                    <button
                      type="button"
                      role="tab"
                      aria-selected={tab === activePath}
                      className={styles.tabName}
                      onClick={() => setActivePath(tab)}
                    >
                      {tab.split('/').pop()}
                    </button>
                    <button
                      type="button"
                      className={styles.tabClose}
                      title="Tab sluiten"
                      onClick={() => closeTab(tab)}
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
              <EditorHulp sneltoetsen={SNELTOETSEN_MONACO} className={styles.balkKnop} />
              {editorVol.kan && (
                <BalkKnop
                  icoon={editorVol.aan ? Minimize2 : Maximize2}
                  label={editorVol.aan ? 'Sluiten (Esc)' : 'Code op volledig scherm'}
                  alleenIcoon
                  ingedrukt={editorVol.aan}
                  onClick={editorVol.wissel}
                />
              )}
            </div>
            {session.runner?.foutUitleg && (
              <FoutMelding fout={zichtbareFout} uitleg={session.runner.foutUitleg} />
            )}
            <div className={styles.editorPane}>
              {activePath !== null && isDataUrl(project.files[activePath] ?? '') ? (
                <BestandVoorbeeld
                  // Een nieuwe per bestand, anders blijft de maat van het vorige plaatje staan.
                  key={activePath}
                  pad={activePath}
                  inhoud={project.files[activePath]}
                />
              ) : activePath !== null ? (
                <MonacoPane
                  value={project.files[activePath] ?? ''}
                  onChange={handleChange}
                  language={languageForPath(activePath)}
                  path={`project-${project.id}/${activePath}`}
                  height="100%"
                  fout={foutInBestand(zichtbareFout, activePath)}
                  onMount={(editor, monaco) => {
                    setCodeInBeeld(true);
                    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => {
                      runRef.current();
                    });
                    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => {
                      const p = projectRef.current;
                      if (p) void persist(p);
                    });
                  }}
                />
              ) : (
                <div className={styles.emptyEditor}>Open een bestand om te beginnen.</div>
              )}
            </div>
          </section>

          <section ref={uitvoerRef} className={styles.outputArea} aria-label="Uitvoer">
            <div className={clsx(styles.paneelKop, styles.uitvoerKop)}>
              <span className={styles.paneelTitel}>{Preview ? previewLabel : 'Uitvoer'}</span>
              {uitvoerVol.kan && (
                <BalkKnop
                  icoon={uitvoerVol.aan ? Minimize2 : Maximize2}
                  label={
                    uitvoerVol.aan
                      ? 'Sluiten (Esc)'
                      : Preview
                        ? `${previewLabel} op volledig scherm`
                        : 'Uitvoer op volledig scherm'
                  }
                  alleenIcoon
                  ingedrukt={uitvoerVol.aan}
                  onClick={uitvoerVol.wissel}
                />
              )}
            </div>
            {Preview && (
              <div
                className={styles.previewPane}
                // Een variabele en geen flexGrow: in volledig scherm geeft de
                // opmaak het voorbeeld driekwart, en een inline stijl won daarvan.
                style={
                  runner?.previewAandeel
                    ? ({ '--preview-aandeel': runner.previewAandeel } as CSSProperties)
                    : undefined
                }
              >
                <Preview
                  session={session}
                  apparaten
                  verouderd={isVerouderd(gedraaid, project?.files, project?.entry)}
                />
              </div>
            )}
            <Console events={session.events} />
            {Input && <Input session={session} />}
          </section>
        </div>
      )}
    </div>
  );
}
