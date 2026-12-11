import { BIBLIOTHEKEN, PREFIX, leesProjectHash } from '@coderius/shared/projectlink';
import { SITES_BY_ID } from '@coderius/shared/sites';
import { listProjects, loadProject, newProjectId, saveProject } from '../../vfs/store';
import type { Project } from '../../vfs/types';

// Een link "Open in de editor" uit een les (fullstack) draagt een project mee
// in het #-deel (@coderius/shared/projectlink). De editor maakt er een project
// van en opent dat. Klikt de leerling dezelfde link nog eens, dan opent hij het
// project dat er al is, in plaats van een tweede kopie: zo blijft zijn werk
// erin staan als hij terugkomt. Is het project inmiddels veranderd, dan maakt
// de link een nieuw: de leerling krijgt de code uit de les, onder een naam met
// een nummer erachter, zodat zijn eigen project herkenbaar blijft.

/**
 * De runners die een link mag openen. Alleen fullstack zet links, en alleen
 * FastAPI draait niet vanzelf: een web-project start zijn voorbeeld meteen, en
 * dan liet een link van een ander willekeurige HTML onder de site zien.
 */
export const LINK_RUNNERS = ['fastapi'];

/** Waar de editor een bibliotheek uit een link haalt: van de cursus zelf. */
export function bibliotheekAdres(naam: string): string {
  const b = BIBLIOTHEKEN[naam];
  const site = SITES_BY_ID[b.site as keyof typeof SITES_BY_ID];
  return `${new URL(site.url).pathname.replace(/\/?$/, '/')}${b.pad}`;
}

/**
 * De tekst als bibliotheek, of null als hij er geen is. Een server of service
 * worker die bij een onbekend adres de startpagina geeft, antwoordt met 200 en
 * HTML; dat werd anders htmx.min.js, en elk formulier deed dan een gewone GET.
 */
export function alsBibliotheek(tekst: string, soort: string | null): string | null {
  if (soort?.includes('text/html') || tekst.trimStart().startsWith('<')) return null;
  return tekst;
}

async function haalVanSite(naam: string): Promise<string | null> {
  try {
    const antwoord = await fetch(bibliotheekAdres(naam));
    if (!antwoord.ok) return null;
    return alsBibliotheek(await antwoord.text(), antwoord.headers.get('content-type'));
  } catch {
    return null;
  }
}

/** De naam van het nieuwe project: met (2), (3) … als de naam al bestaat. */
function vrijeNaam(naam: string, bezet: readonly string[]): string {
  if (!bezet.includes(naam)) return naam;
  for (let i = 2; ; i++) {
    const kandidaat = `${naam} (${i})`;
    if (!bezet.includes(kandidaat)) return kandidaat;
  }
}

/** De naam zonder het nummer dat vrijeNaam erachter zette. */
const kaleNaam = (naam: string) => naam.replace(/ \(\d+\)$/, '');

const zelfde = (a: Readonly<Record<string, string>>, b: Readonly<Record<string, string>>) => {
  const sleutels = Object.keys(a);
  return sleutels.length === Object.keys(b).length && sleutels.every((k) => a[k] === b[k]);
};

/** Wat een link opent: het project, al opgeslagen, en het bestand dat open komt. */
export interface UitLink {
  project: Project;
  open: string;
}

/**
 * Het project voor deze link; null als de link geen project draagt. `haal`
 * haalt een bibliotheek op (in de browser van de cursus zelf); lukt dat niet,
 * dan komt het project er zonder dat bestand.
 */
export async function projectUitLink(
  hash: string,
  prefix: string,
  nu = Date.now(),
  haal: (naam: string) => Promise<string | null> = haalVanSite,
): Promise<UitLink | null> {
  const uit = leesProjectHash(hash, LINK_RUNNERS);
  if (!uit) return null;
  const files: Record<string, string> = { ...uit.files };
  for (const [pad, naam] of Object.entries(uit.haal)) {
    const tekst = await haal(naam);
    if (tekst !== null) files[pad] = tekst;
  }
  const lijst = await listProjects(prefix);
  for (const s of lijst) {
    if (kaleNaam(s.name) !== uit.naam || s.runnerId !== uit.runnerId) continue;
    const bestaand = await loadProject(prefix, s.id);
    if (!bestaand) continue;
    // Een bibliotheek die de ene of de andere keer niet aankwam, telt niet
    // mee: anders werd het bij elke klik op de link een nieuw project met
    // (2), (3) …. Kwam hij nu wel en toen niet, dan komt hij er nu bij.
    const ontbreekt = Object.keys(uit.haal).filter((p) => !(p in files) || !(p in bestaand.files));
    const zonder = (f: Readonly<Record<string, string>>) =>
      Object.fromEntries(Object.entries(f).filter(([p]) => !ontbreekt.includes(p)));
    if (bestaand.entry === uit.entry && zelfde(zonder(bestaand.files), zonder(files))) {
      // Bovenaan de lijst: herladen opent het nieuwste project, en dat is
      // dit. Zonder opende herladen het project van daarvoor.
      const erbij = Object.fromEntries(
        Object.keys(uit.haal)
          .filter((p) => p in files && !(p in bestaand.files))
          .map((p) => [p, files[p]]),
      );
      const project = { ...bestaand, files: { ...bestaand.files, ...erbij }, updatedAt: nu };
      await saveProject(prefix, project);
      return { project, open: uit.open };
    }
  }
  const project: Project = {
    id: newProjectId(),
    name: vrijeNaam(
      uit.naam,
      lijst.map((s) => s.name),
    ),
    runnerId: uit.runnerId,
    entry: uit.entry,
    files,
    folders: [],
    createdAt: nu,
    updatedAt: nu,
  };
  await saveProject(prefix, project);
  return { project, open: uit.open };
}

/**
 * Een tweede link "Open in de editor" komt in het tabblad waar de editor al
 * open staat (de link heeft een vaste target, EDITOR_TAB): alleen het #-deel
 * verandert, de pagina laadt niet opnieuw, en Python en FastAPI hoeven niet
 * nog eens te laden. Eerst gaat het werk in het open project naar de opslag
 * (`bewaar`), dan opent de editor het project uit de link (`open`), en het
 * #-deel gaat uit de adresbalk. Geeft de functie terug die het luisteren stopt.
 */
export function luisterNaarLinks(
  prefix: string,
  acties: { bewaar: () => Promise<void>; open: (link: UitLink) => void | Promise<void> },
): () => void {
  // Na elkaar, en alleen de laatste klik telt: twee links vlak na elkaar
  // maakten anders tegelijk een project (van dezelfde link twee), en won wie
  // het eerst klaar was.
  let rij: Promise<void> = Promise.resolve();
  let laatste = 0;
  const luister = () => {
    const hash = window.location.hash;
    if (!hash.startsWith(PREFIX)) return;
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    const nr = ++laatste;
    rij = rij
      .then(async () => {
        if (nr !== laatste) return;
        await acties.bewaar();
        const link = await projectUitLink(hash, prefix);
        if (link && nr === laatste) await acties.open(link);
      })
      .catch(() => {});
  };
  window.addEventListener('hashchange', luister);
  return () => window.removeEventListener('hashchange', luister);
}
