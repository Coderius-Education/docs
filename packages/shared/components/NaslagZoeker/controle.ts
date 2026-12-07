import { splitsLabel } from './logica';

// De vorm van een cheatsheet met de zoeker (december 2026: python, web,
// godot, robotica en embedded kregen de vorm van play, fullstack en linux).
// Elke cursus roept dit aan in zijn eigen cheatsheet.test.ts.
//
// De zoeker zet de code aan het eind van een summary als label naast de
// vraag ("Hoe maak ik een kop? (h1 t/m h6)"). Dat lukt alleen met de code
// tussen haakjes aan het eind, zonder haakjes erin, en als MDX er geen
// opmaak van maakt: van __init__ maakte MDX vetgedrukt "init", en dan had de
// summary een kind en geen label meer. Een < of { is in MDX een tag of een
// expressie.

/** Wat er aan de vorm van een cheatsheet mankeert, als lijst meldingen. */
export function gebrekenCheatsheet(
  tekst: string,
  { zonderLabel = [] }: { zonderLabel?: string[] } = {},
): string[] {
  const fout: string[] = [];
  if (!/<NaslagZoeker soort="cheatsheet"/.test(tekst))
    fout.push('geen <NaslagZoeker soort="cheatsheet">');
  // De knoppen van de zoeker noemen de hoofdstukken al.
  if (!/^hide_table_of_contents: true$/m.test(tekst))
    fout.push('geen hide_table_of_contents: true');
  // Een codeblok buiten een blok vindt de zoeker niet, en filtert hij niet.
  const buiten = tekst.replace(/<details>[\s\S]*?<\/details>/g, '');
  if (/```/.test(buiten)) fout.push('een codeblok buiten een <details>');
  const summaries = [...tekst.matchAll(/<summary>(.*?)<\/summary>/g)].map((m) => m[1].trim());
  if (summaries.length === 0) fout.push('geen enkel <details>-blok');
  for (const s of summaries) {
    const { vraag, label } = splitsLabel(s);
    if (!/\?$/.test(vraag)) fout.push(`geen vraag: ${s}`);
    if (label === null && !zonderLabel.includes(s))
      fout.push(`geen code tussen haakjes aan het eind: ${s}`);
    if (/(^|[^\\])__|<(?!\/)|\{/.test(s.replace(/&lt;/g, '')))
      fout.push(`MDX maakt hier iets anders van: ${s}`);
  }
  return fout;
}
