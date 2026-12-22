import { bewaarAlsBekend, listProjects, loadProject, newProjectId } from '../../vfs/store';
import type { Project } from '../../vfs/types';
import { vrijeNaam } from './projectnaam';

// Wat een tabblad van de editor in de opslag zet, en wanneer.
//
// Twee tabbladen kunnen hetzelfde project open hebben. Elk schreef zijn eigen
// versie weg, ook bij sluiten of wisselen van tabblad en ook als er niets
// veranderd was: een oud tabblad dat dichtging, zette de code van gisteren over
// het werk van vandaag heen. Daarom:
//
// - alleen een project dat hier veranderd is, wordt opgeslagen;
// - staat er in de opslag een versie die dit tabblad niet kent, dan blijft die
//   staan en komt het werk van hier in een kopie ernaast;
// - een tabblad waar niets veranderde, neemt de nieuwere versie over (ververs).
//
// Een versie is `updatedAt`: elke wijziging in de editor zet hem op nu.
//
// Eerst kijken wat er staat en dan schrijven kost twee stappen in IndexedDB, en
// een pagina die sluit, haalt de tweede niet altijd: wie typte en binnen een
// halve seconde herlaadde, was die wijziging kwijt. Bij het sluiten gaat het
// project daarom ook als noodkopie naar localStorage, dat meteen schrijft (zo
// doen de oefenvelden het ook, packages/shared/oefenveld). De volgende keer
// dat de editor opent, zet `herstel` hem in de opslag, met dezelfde regels
// voor een versie uit een ander tabblad.

export type Uitkomst =
  | { soort: 'niets' }
  | { soort: 'bewaard' }
  /** Een ander tabblad was voor: het werk van hier staat in dit project. */
  | { soort: 'kopie'; project: Project };

/** localStorage, of in een test een nagemaakte. */
export type Lade = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;

interface Noodkopie {
  project: Project;
  /** De versies die het tabblad kende: staat er een andere, dan was een ander tabblad voor. */
  bekend: number[];
}

/** localStorage, of niets als de browser hem weigert. */
function eigenLade(): Lade | null {
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export interface Bewaarder {
  /** Dit project komt uit de opslag en staat nu zo in de editor. */
  geladen(project: Project): void;
  /** Is het project veranderd sinds het laden of opslaan? */
  vuil(project: Project): boolean;
  /** Slaat het project op als het veranderd is. Gooit als de opslag weigert. */
  bewaar(project: Project): Promise<Uitkomst>;
  /**
   * De versie in de opslag, als die nieuwer is dan wat dit tabblad kent en
   * hier niets veranderd is. Wie hem overneemt, roept daarna `geladen` aan.
   */
  ververs(project: Project): Promise<Project | null>;
  /** De pagina sluit: zet het project meteen weg als het nog niet opgeslagen is. */
  noodkopie(project: Project): void;
  /** Zet noodkopieën van een vorige keer in de opslag. Vóór het laden van de projecten. */
  herstel(): Promise<void>;
}

export function maakBewaarder(prefix: string, lade: Lade | null = eigenLade()): Bewaarder {
  const NOOD = `${prefix}:noodkopie:`;
  // Per project: elke versie die dit tabblad laadde of schreef.
  const bekend = new Map<string, Set<number>>();
  // Per project: de versie die nu in de opslag staat, voor zover hier bekend.
  const opgeslagen = new Map<string, number>();
  // Een project dat naar een kopie ging: de editor kent het nieuwe id pas even
  // later, en een tweede keer opslaan mag geen tweede kopie maken.
  const verhuisd = new Map<string, Project>();
  let rij: Promise<unknown> = Promise.resolve();

  const ken = (project: Project) => {
    const versies = bekend.get(project.id) ?? new Set<number>();
    versies.add(project.updatedAt);
    bekend.set(project.id, versies);
    return versies;
  };
  const geladen = (project: Project) => {
    ken(project);
    opgeslagen.set(project.id, project.updatedAt);
  };
  const vuil = (project: Project) => opgeslagen.get(project.id) !== project.updatedAt;

  // Na het opslaan. Alleen een noodkopie waarvan dit tabblad de versie kent:
  // die staat er, of er is op doorgewerkt. Een versie die het niet kent, komt
  // uit een ander tabblad dat sloot, en staat misschien nergens anders.
  const ruimNoodkopieOp = (id: string) => {
    try {
      const tekst = lade?.getItem(NOOD + id);
      if (!tekst) return;
      const { project } = JSON.parse(tekst) as Noodkopie;
      if (bekend.get(id)?.has(project.updatedAt)) lade?.removeItem(NOOD + id);
    } catch {
      // Zonder opslag is er ook geen noodkopie.
    }
  };

  /** Slaat op als nieuw project, naast het project dat er al staat. */
  const bewaarKopie = async (project: Project): Promise<Project> => {
    const namen = (await listProjects(prefix)).map((p) => p.name);
    const nieuw = { ...project, id: newProjectId(), name: vrijeNaam(project.name, namen) };
    await bewaarAlsBekend(prefix, nieuw, ken(nieuw));
    return nieuw;
  };

  const schrijf = async (project: Project): Promise<Uitkomst> => {
    const kopie = verhuisd.get(project.id);
    const doel = kopie ? { ...project, id: kopie.id, name: kopie.name } : project;
    if (!vuil(doel)) return kopie ? { soort: 'kopie', project: doel } : { soort: 'niets' };
    // De versie telt als bekend vóór hij er staat: sluit de browser de pagina
    // halverwege en komt hij terug, dan is dit geen vreemde versie.
    if (await bewaarAlsBekend(prefix, doel, ken(doel))) {
      opgeslagen.set(doel.id, doel.updatedAt);
      ruimNoodkopieOp(doel.id);
      return kopie ? { soort: 'kopie', project: doel } : { soort: 'bewaard' };
    }
    const nieuw = await bewaarKopie(doel);
    opgeslagen.set(nieuw.id, nieuw.updatedAt);
    ruimNoodkopieOp(doel.id);
    verhuisd.set(project.id, nieuw);
    return { soort: 'kopie', project: nieuw };
  };

  return {
    geladen(project) {
      // Opnieuw geopend: het is weer gewoon dit project.
      verhuisd.delete(project.id);
      geladen(project);
    },
    vuil,
    bewaar(project) {
      if (!vuil(project) && !verhuisd.has(project.id)) return Promise.resolve({ soort: 'niets' });
      const taak = rij.then(() => schrijf(project));
      rij = taak.catch(() => {});
      return taak;
    },
    async ververs(project) {
      if (vuil(project)) return null;
      const nu = await loadProject(prefix, project.id);
      return nu && !bekend.get(project.id)?.has(nu.updatedAt) ? nu : null;
    },
    noodkopie(project) {
      if (!vuil(project)) return;
      const kopie: Noodkopie = { project, bekend: [...ken(project)] };
      try {
        lade?.setItem(NOOD + project.id, JSON.stringify(kopie));
      } catch {
        // Te groot (een project met foto's) of geweigerd: dan alleen de gewone
        // opslag. Een oudere noodkopie mag dan niet blijven staan.
        try {
          lade?.removeItem(NOOD + project.id);
        } catch {
          // De browser weigert localStorage helemaal.
        }
      }
    },
    async herstel() {
      const sleutels: string[] = [];
      for (let i = 0; i < (lade?.length ?? 0); i++) {
        const sleutel = lade?.key(i);
        if (sleutel?.startsWith(NOOD)) sleutels.push(sleutel);
      }
      for (const sleutel of sleutels) {
        let kopie: Noodkopie;
        try {
          kopie = JSON.parse(lade?.getItem(sleutel) ?? '') as Noodkopie;
        } catch {
          lade?.removeItem(sleutel);
          continue;
        }
        const { project } = kopie;
        // Lukt het opslaan niet, dan blijft de noodkopie staan (en gooit dit).
        if (!(await bewaarAlsBekend(prefix, project, new Set(kopie.bekend)))) {
          await bewaarKopie(project);
        }
        lade?.removeItem(sleutel);
      }
    },
  };
}
