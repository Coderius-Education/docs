// De cursussen waar een begeleid project op kan steunen, per soort project.
// De naam, de omschrijving en het adres komen uit de registry
// (packages/shared/sites.js); hier staat alleen de indeling.
// `begeleid.test.ts` eist dat elke cursus van informatica erin staat, of met
// een reden in NIET_BEGELEID.

export const BEGELEID: readonly { titel: string; cursussen: string[] }[] = [
  { titel: 'Een game', cursussen: ['play', 'godot'] },
  { titel: 'Een website', cursussen: ['web', 'fullstack'] },
  { titel: 'Een robot of een schakeling', cursussen: ['robotica', 'embedded'] },
  {
    titel: 'Meer leren over code en computers',
    cursussen: ['python', 'algorithms', 'ctf', 'linux'],
  },
  { titel: 'Bij elk project', cursussen: ['editor'] },
];

/** Cursussen van informatica die geen basis voor een project zijn, met de reden. */
export const NIET_BEGELEID: Record<string, string> = {
  meesterproef: 'de meesterproef zelf',
  ide: 'een editor in de browser, geen cursus',
};
