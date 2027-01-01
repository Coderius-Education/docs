// De ene aanpassing aan de bestanden van CS50 in de Online Editor.
//
// pagerank.py en shopping.py lezen hun map of bestand uit sys.argv[1], en de
// editor geeft geen argument mee: zonder deze regels stopte het programma met
// "Usage: python shopping.py data". Bovenaan main() komen daarom vier regels
// die het argument invullen als het ontbreekt, en bovenaan het bestand een
// bronvermelding. De rest is letterlijk CS50; cs50.test.ts haalt de
// aanpassing er weer af en legt het resultaat tegen de sha256 van het
// origineel. Het script scripts/haal-cs50.mjs zet hem erin.

export const KOP = [
  "# Uit CS50's Introduction to Artificial Intelligence with Python (Harvard),",
  '# CC BY-NC-SA 4.0. Aangepast voor de Online Editor: zie het begin van main().',
  '',
  '',
].join('\n');

const AANPASSINGEN = {
  'pagerank/pagerank.py': {
    anker: 'def main():\n    if len(sys.argv) != 2:',
    blok: [
      '    # In de Online Editor geef je geen argument mee: het programma leest',
      '    # dan de map corpus0. Een andere map (corpus1, corpus2) kies je hier.',
      '    if len(sys.argv) < 2:',
      '        sys.argv = ["pagerank.py", "corpus0"]',
      '',
      '',
    ].join('\n'),
  },
  'shopping/shopping.py': {
    anker: 'def main():\n\n    # Check command-line arguments',
    blok: [
      '    # In de Online Editor geef je geen argument mee: het programma leest',
      '    # dan shopping.csv. Een ander bestand kies je hier.',
      '    if len(sys.argv) < 2:',
      '        sys.argv = ["shopping.py", "shopping.csv"]',
      '',
      '',
    ].join('\n'),
  },
};

/** Of het bestand (`<project>/<pad>`) een aanpassing krijgt. */
export function wordtAangepast(pad) {
  return Object.hasOwn(AANPASSINGEN, pad);
}

// Het anker met het blok erin: na `def main():`, en de lege regel die
// shopping.py daar heeft, vervalt: het blok eindigt zelf met een lege regel.
function metBlok(pad) {
  const { anker, blok } = AANPASSINGEN[pad];
  const regeleinde = anker.indexOf('\n') + 1;
  return `${anker.slice(0, regeleinde)}${blok}${anker.slice(regeleinde).replace(/^\n/, '')}`;
}

/** Het bestand zoals het in de editor komt. */
export function pasAan(pad, tekst) {
  if (!wordtAangepast(pad)) return tekst;
  const { anker } = AANPASSINGEN[pad];
  if (tekst.split(anker).length !== 2) {
    throw new Error(`${pad}: het begin van main() is anders dan verwacht`);
  }
  return KOP + tekst.replace(anker, metBlok(pad));
}

/** Het origineel van CS50 terug, of null als de aanpassing er niet precies in staat. */
export function zonderAanpassing(pad, tekst) {
  if (!wordtAangepast(pad)) return tekst;
  if (!tekst.startsWith(KOP)) return null;
  const lijf = tekst.slice(KOP.length);
  if (lijf.split(metBlok(pad)).length !== 2) return null;
  return lijf.replace(metBlok(pad), AANPASSINGEN[pad].anker);
}
