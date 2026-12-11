import type { ProjectTemplate } from '@coderius/editor/vfs/types';
import bestanden from './bestanden.json';

// Drie projecten van CS50 AI als startproject in de Online Editor. De
// bestanden staan in static/cs50/ (scripts/haal-cs50.mjs) en het project
// haalt ze op als de leerling het kiest: shopping.csv is een megabyte, en
// hoort niet in de bundel van de editor. Bron en licentie: static/cs50/LEESMIJ.md.

function paden(project: string): string[] {
  return bestanden
    .map((b) => b.pad)
    .filter((pad) => pad.startsWith(`${project}/`))
    .map((pad) => pad.slice(project.length + 1));
}

const bron = (project: string) => ({ map: `cs50/${project}`, paden: paden(project) });

export const CS50_TEMPLATES: ProjectTemplate[] = [
  {
    id: 'cs50-tictactoe',
    runnerId: 'play',
    name: 'Tic-Tac-Toe (CS50 AI)',
    description:
      'Een computer die nooit verliest, met minimax. De bestanden van CS50: jij vult tictactoe.py aan, en runner.py tekent het spel.',
    entry: 'runner.py',
    files: {},
    bron: bron('tictactoe'),
  },
  {
    id: 'cs50-pagerank',
    runnerId: 'python',
    name: 'PageRank (CS50 AI)',
    description:
      'Welke pagina is het belangrijkst? De bestanden van CS50: jij schrijft de functies in pagerank.py.',
    entry: 'pagerank.py',
    files: {},
    bron: bron('pagerank'),
  },
  {
    id: 'cs50-shopping',
    runnerId: 'python',
    name: 'Shopping (CS50 AI)',
    description:
      'Voorspel wie iets koopt, met scikit-learn. De bestanden van CS50: jij schrijft de functies in shopping.py.',
    entry: 'shopping.py',
    files: {},
    bron: bron('shopping'),
  },
];
