// De cursussen waar een begeleid project op kan steunen, per soort project.
// De naam, de omschrijving en het adres komen uit de registry
// (packages/shared/sites.js); hier staat alleen de indeling.
// `begeleid.test.ts` eist dat elke cursus van informatica erin staat, of met
// een reden in NIET_BEGELEID.

export const BEGELEID: readonly { titel: string; cursussen: string[] }[] = [
  { titel: 'Een game', cursussen: ['godot'] },
  { titel: 'Een website', cursussen: ['web', 'fullstack'] },
  { titel: 'Een robot of een schakeling', cursussen: ['robotica', 'embedded'] },
  { titel: 'Meer leren over programmeren', cursussen: ['python', 'algorithms'] },
  { titel: 'Bij elk project', cursussen: ['editor'] },
];

/** Cursussen van informatica die geen basis voor een project zijn, met de reden. */
export const NIET_BEGELEID: Record<string, string> = {
  meesterproef: 'de meesterproef zelf',
  ide: 'een editor in de browser, geen cursus',
  // Een keuze van de opdrachtgever (december 2026): deze drie stonden er
  // eerst bij. De pagina's noemen ze ook niet meer als voorbeeld
  // (begeleid.test.ts).
  play: 'geen optie bij begeleid, op verzoek van de opdrachtgever',
  linux: 'geen optie bij begeleid, op verzoek van de opdrachtgever',
  ctf: 'geen optie bij begeleid, op verzoek van de opdrachtgever',
};
