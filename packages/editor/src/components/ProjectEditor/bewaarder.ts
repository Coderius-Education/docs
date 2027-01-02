import {
  bewaarAlsBekend,
  deleteProject,
  listProjects,
  loadProject,
  newProjectId,
} from '../../vfs/store';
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
// halve seconde herlaadde, was die wijziging kwijt. Het project gaat daarom ook
// als noodkopie naar localStorage, dat meteen schrijft (zo doen de oefenvelden
// het ook, packages/shared/oefenveld). De volgende keer dat de editor opent,
// zet `herstel` hem in de opslag, met dezelfde regels voor een versie uit een
// ander tabblad.
//
// Niet alleen bij het sluiten: laadt Python op dat moment op de achtergrond,
// dan sluit de browser de pagina zonder op haar te wachten. Bij het typen is de
// pagina altijd aan de beurt. Een groot project doet het alleen bij het
// sluiten, want dit gebeurt bij elke toets.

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
  /** Geschreven bij het sluiten: het tabblad is er niet meer. */
  dicht: boolean;
}

/** Tot zoveel tekens krijgt een project bij elke wijziging een noodkopie. */
const KLEIN = 200_000;
const tekens = (project: Project) =>
  Object.values(project.files).reduce((som, inhoud) => som + inhoud.length, 0);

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
  /**
   * Haalt het project uit de opslag, met zijn noodkopie. Die bleef staan als het
   * laatste opslaan mislukt was, en dan was het project na herladen terug.
   */
  verwijder(id: string): Promise<void>;
  /** Zet het project meteen weg als het nog niet opgeslagen is: na een wijziging, of als de pagina sluit. */
  noodkopie(project: Project, dicht: boolean): void;
  /**
   * Zet noodkopieën in de opslag: vóór het laden van de projecten. Met
   * `alleenDicht` alleen die van een tabblad dat net sloot; dat schrijft soms
   * nog als het volgende al open is.
   */
  herstel(alleenDicht?: boolean): Promise<void>;
  /** Hoort deze sleutel van localStorage bij een noodkopie? */
  isNoodkopie(sleutel: string | null): boolean;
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
  // Verwijderd in dit tabblad: wat de editor er nog van in beeld heeft, komt
  // niet terug in de opslag.
  const verwijderd = new Set<string>();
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
  const vuil = (project: Project) =>
    !verwijderd.has(project.id) && opgeslagen.get(project.id) !== project.updatedAt;

  // Na het opslaan van versie `tot`. Een nieuwere noodkopie blijft: de leerling
  // typte door. Een versie die dit tabblad niet kent ook: die komt uit een
  // ander tabblad, en staat misschien nergens anders.
  const ruimNoodkopieOp = (id: string, tot: number) => {
    try {
      const tekst = lade?.getItem(NOOD + id);
      if (!tekst) return;
      const { project } = JSON.parse(tekst) as Noodkopie;
      if (project.updatedAt <= tot && bekend.get(id)?.has(project.updatedAt))
        lade?.removeItem(NOOD + id);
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
      ruimNoodkopieOp(doel.id, doel.updatedAt);
      return kopie ? { soort: 'kopie', project: doel } : { soort: 'bewaard' };
    }
    const nieuw = await bewaarKopie(doel);
    opgeslagen.set(nieuw.id, nieuw.updatedAt);
    ruimNoodkopieOp(doel.id, doel.updatedAt);
    verhuisd.set(project.id, nieuw);
    return { soort: 'kopie', project: nieuw };
  };

  return {
    geladen(project) {
      // Opnieuw geopend: het is weer gewoon dit project.
      verhuisd.delete(project.id);
      verwijderd.delete(project.id);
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
    verwijder(id) {
      // Na wat er nog in de rij staat: een opslag die al liep, zette het
      // project anders na het verwijderen terug.
      const taak = rij.then(async () => {
        await deleteProject(prefix, id);
        verwijderd.add(id);
        try {
          lade?.removeItem(NOOD + id);
        } catch {
          // Zonder localStorage is er ook geen noodkopie.
        }
      });
      rij = taak.catch(() => {});
      return taak;
    },
    noodkopie(project, dicht) {
      if (!vuil(project) || (!dicht && tekens(project) > KLEIN)) return;
      const kopie: Noodkopie = { project, bekend: [...ken(project)], dicht };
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
    isNoodkopie: (sleutel) => sleutel?.startsWith(NOOD) ?? false,
    async herstel(alleenDicht = false) {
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
        if (alleenDicht && !kopie.dicht) continue;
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
