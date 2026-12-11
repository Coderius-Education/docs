import { leesProjectHash } from '@coderius/shared/projectlink';
import { RUNNER_META } from '../../runners/registry';
import { listProjects, loadProject, newProjectId, saveProject } from '../../vfs/store';
import type { Project } from '../../vfs/types';

// Een link "Open in de editor" uit een les (fullstack) draagt een project mee
// in het #-deel (@coderius/shared/projectlink). De editor maakt er een project
// van en opent dat. Klikt de leerling dezelfde link nog eens, dan opent hij het
// project dat er al is, in plaats van een tweede kopie: zo blijft zijn werk
// erin staan als hij terugkomt. Is het project inmiddels veranderd, dan maakt
// de link een nieuw: de leerling krijgt de code uit de les.

const zelfde = (a: Readonly<Record<string, string>>, b: Readonly<Record<string, string>>) => {
  const sleutels = Object.keys(a);
  return sleutels.length === Object.keys(b).length && sleutels.every((k) => a[k] === b[k]);
};

/** Het project voor deze link, al opgeslagen; null als de link geen project draagt. */
export async function projectUitLink(
  hash: string,
  prefix: string,
  nu = Date.now(),
): Promise<Project | null> {
  const uit = leesProjectHash(hash, Object.keys(RUNNER_META));
  if (!uit) return null;
  for (const s of await listProjects(prefix)) {
    if (s.name !== uit.naam || s.runnerId !== uit.runnerId) continue;
    const bestaand = await loadProject(prefix, s.id);
    if (bestaand && bestaand.entry === uit.entry && zelfde(bestaand.files, uit.files)) {
      return bestaand;
    }
  }
  const project: Project = {
    id: newProjectId(),
    name: uit.naam,
    runnerId: uit.runnerId,
    entry: uit.entry,
    files: uit.files,
    folders: [],
    createdAt: nu,
    updatedAt: nu,
  };
  await saveProject(prefix, project);
  return project;
}
