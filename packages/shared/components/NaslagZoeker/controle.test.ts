import { describe, expect, it } from 'vitest';
import { gebrekenCheatsheet } from './controle';

const goed = `---
hide_table_of_contents: true
---

<NaslagZoeker soort="cheatsheet" />

## Lijsten

<details>
<summary>Hoe voeg ik iets toe? (append)</summary>

\`\`\`python
x.append(1)
\`\`\`

</details>
`;

describe('gebrekenCheatsheet', () => {
  it('keurt een cheatsheet in de goede vorm goed', () => {
    expect(gebrekenCheatsheet(goed)).toEqual([]);
  });

  it('wil een vraag met de code tussen haakjes aan het eind', () => {
    const t = goed.replace('Hoe voeg ik iets toe? (append)', 'Toevoegen (append)');
    expect(gebrekenCheatsheet(t)).toEqual(['geen vraag: Toevoegen (append)']);
    const zonder = goed.replace('Hoe voeg ik iets toe? (append)', 'Hoe voeg ik iets toe?');
    expect(gebrekenCheatsheet(zonder)).toEqual([
      'geen code tussen haakjes aan het eind: Hoe voeg ik iets toe?',
    ]);
    expect(gebrekenCheatsheet(zonder, { zonderLabel: ['Hoe voeg ik iets toe?'] })).toEqual([]);
    const haakjes = goed.replace('(append)', '(.items())');
    // Met haakjes in de code is er geen label, en lijkt de vraag niet op een vraag.
    expect(gebrekenCheatsheet(haakjes)).toContain(
      'geen code tussen haakjes aan het eind: Hoe voeg ik iets toe? (.items())',
    );
  });

  it('weert wat MDX tot opmaak of code maakt', () => {
    for (const label of ['__init__', 'a < b', 'f"{x}"']) {
      const t = goed.replace('(append)', `(${label})`);
      expect(gebrekenCheatsheet(t)).toEqual([
        `MDX maakt hier iets anders van: Hoe voeg ik iets toe? (${label})`,
      ]);
    }
    expect(gebrekenCheatsheet(goed.replace('(append)', '(\\_\\_init\\_\\_)'))).toEqual([]);
    expect(gebrekenCheatsheet(goed.replace('(append)', '(a &lt; b)'))).toEqual([]);
  });

  it('wil de zoeker, geen inhoudsopgave en geen code buiten een blok', () => {
    expect(gebrekenCheatsheet(goed.replace('<NaslagZoeker soort="cheatsheet" />', ''))).toEqual([
      'geen <NaslagZoeker soort="cheatsheet">',
    ]);
    expect(gebrekenCheatsheet(goed.replace('hide_table_of_contents: true', ''))).toEqual([
      'geen hide_table_of_contents: true',
    ]);
    expect(gebrekenCheatsheet(`${goed}\n\`\`\`python\nlos\n\`\`\`\n`)).toEqual([
      'een codeblok buiten een <details>',
    ]);
  });
});
