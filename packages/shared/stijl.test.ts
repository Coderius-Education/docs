import { REGELNAMEN, alleenProza, controleer } from '@coderius/shared/stijl';
import { describe, expect, it } from 'vitest';

// De stijlcontrole zelf (job `tekst`) telt bewust niet mee voor de verplichte
// check: een stijlfout mag een merge niet tegenhouden. Deze test doet dat wél.
// Zonder blokkerende test kan een regex stilletjes stukgaan en blijft de job
// groen terwijl hij niets meer vindt — precies de situatie die de job moest
// oplossen.

/** De namen van de regels die op dit fragment afgaan. */
function namen(tekst: string): string[] {
  return controleer(tekst).map((m) => m.naam);
}

describe('maskeren', () => {
  it('haalt codeblokken weg maar houdt de regelnummers gelijk', () => {
    const tekst = 'Regel een.\n\n```python\nprint("Klaar!")\n```\n\nRegel twee.\n';
    const proza = alleenProza(tekst);
    expect(proza.split('\n').length).toBe(tekst.split('\n').length);
    expect(proza).not.toContain('Klaar');
    expect(proza).toContain('Regel twee.');
  });

  it('laat een uitroepteken in code met rust', () => {
    expect(namen('Zie hier:\n\n```python\nprint("Klaar!")\n```\n')).toEqual([]);
  });

  it('laat inline code, JSX en linkdoelen met rust', () => {
    expect(namen('Gebruik `u.py` en <Component u="1" /> en [link](/docs/u).')).toEqual([]);
  });

  it('laat HTML-<code> met rust, ook in een <summary>', () => {
    // Markdown-backticks werken niet in een <summary>, dus daar staat <code>.
    expect(
      namen('<summary>Waarom <code>== HIGH</code> en niet <code>GPIOB</code>?</summary>'),
    ).toEqual([]);
  });

  it('laat imports bovenaan een MDX-pagina met rust', () => {
    // Drie import-regels op rij gaven herhaalde-opening.
    const tekst =
      "import useBaseUrl from '@docusaurus/useBaseUrl';\nimport { Checker } from '@coderius/checker/Checker';\nimport {\n  fullstackConfig,\n} from '@site/src/checker/config';\n\nLopende tekst.\n";
    expect(namen(tekst)).toEqual([]);
    expect(alleenProza(tekst)).not.toContain('import');
    // Een zin die met import begint, blijft proza.
    expect(alleenProza('import je module, en draai hem.\n')).toContain('import je module');
  });

  it('laat startcode in een MDX-export met rust', () => {
    // web-docs hoist de startcode van de oefenvelden naar exports bovenin;
    // een <button>Klik Mij!</button> dáárin is code, geen lestekst.
    const tekst =
      'export const startHtml = `<body>\n  <button>Klik Mij!</button>\n</body>`;\n\nLopende tekst.\n';
    expect(namen(tekst)).toEqual([]);
  });
});

describe('fouten', () => {
  it('vindt de u-vorm', () => {
    expect(namen('Hiermee kunt u beginnen.')).toContain('u-vorm');
    expect(namen('Dit is uw bestand.')).toContain('u-vorm');
  });

  it('ziet "jóuw" met klemtoonaccent niet aan voor "uw"', () => {
    expect(namen('Python vindt jóuw bestand in plaats van de module.')).not.toContain('u-vorm');
  });

  it('ziet "juli" niet aan voor een u-vorm', () => {
    expect(namen('In juli begint de uitleg.')).not.toContain('u-vorm');
  });

  it('vindt een uitroepteken in proza', () => {
    expect(namen('Dat is gelukt!')).toContain('uitroepteken');
  });

  it('vindt een emoji, maar laat ✓ en pijlen staan', () => {
    expect(namen('Klaar 🎉')).toContain('emoji');
    expect(namen('Klaar ✓ en dan → verder')).not.toContain('emoji');
  });

  it('vindt schreeuwen, maar kent afkortingen', () => {
    expect(namen('Dit is ECHTWAAR zo.')).toContain('all-caps');
    expect(namen('Je schrijft HTML en CSS.')).not.toContain('all-caps');
  });

  it('vindt een afbeelding zonder alt-tekst', () => {
    expect(namen('![](kat.png)')).toContain('alt-tekst');
    expect(namen('![afbeelding](kat.png)')).toContain('alt-tekst');
    expect(namen('![een slapende kat](kat.png)')).not.toContain('alt-tekst');
  });

  it('kijkt voor alt-tekst niet in een codeblok', () => {
    // Een les die markdown-syntax uitlegt toont zo'n regel juist als voorbeeld.
    expect(namen('Zo werkt het:\n\n```markdown\n![](kat.png)\n```\n')).toEqual([]);
  });
});

describe('waarschuwingen', () => {
  it('vindt vulwoorden en superlatieven', () => {
    expect(namen('Dat is eigenlijk simpel.')).toContain('vulwoord');
    expect(namen('Een krachtige bibliotheek.')).toContain('superlatief');
  });

  it("vindt Engelse opvulling, maar niet de naam Let's Encrypt", () => {
    expect(namen("Let's begin met een server.")).toContain('engels-opvulling');
    expect(namen("Caddy vraagt een certificaat aan bij Let's Encrypt.")).not.toContain(
      'engels-opvulling',
    );
  });

  it('vindt een formulaire opener aan het begin van een regel', () => {
    expect(namen('Laten we eens kijken naar lijsten.')).toContain('formulaire-opener');
  });

  it('vindt een lange zin', () => {
    const lang = `Dit is ${'woord '.repeat(45)}einde.`;
    expect(namen(lang)).toContain('lange-zin');
  });

  it('vindt drie regels op rij met dezelfde opening', () => {
    expect(namen('- Maak een cirkel\n- Maak een blok\n- Maak een tekst\n')).toContain(
      'herhaalde-opening',
    );
  });

  it('vindt een samenvatting aan het eind', () => {
    expect(namen('## Samenvatting\n\nDit was het.')).toContain('samenvatting');
  });

  it('vindt een samenvatting die zich reflectie noemt', () => {
    expect(namen('## Een korte reflectie\n\nWe hebben iets gebouwd dat:')).toContain(
      'samenvatting',
    );
  });

  it('vindt een samenvatting die "Wat je nu hebt" heet, maar laat "Wat je nu ziet" staan', () => {
    expect(namen('## Wat je nu hebt\n\nZeven regels die elke toren verplaatsen.')).toContain(
      'samenvatting',
    );
    expect(namen('## Wat je nu ziet\n\nEen groene balk bovenin.')).not.toContain('samenvatting');
  });

  it('vindt "de leerling" in lestekst', () => {
    expect(namen('Zo leert de leerling variabelen kennen.')).toContain('leerling-vorm');
  });

  it('laat "de leerling" staan in docentmateriaal, ook op de didactiek-site', () => {
    const zin = 'Zo leert de leerling variabelen kennen.';
    const op = (bestand: string) =>
      controleer(zin, { bestand })
        .map((m) => m.naam)
        .includes('leerling-vorm');
    expect(op('sites/informatica/didactiek/docs/constructive-alignment.md')).toBe(false);
    expect(op('sites/informatica/web/src/pages/docenten.mdx')).toBe(false);
    expect(op('sites/informatica/web/docs/html/intro.md')).toBe(true);
  });
});

describe('uitzonderingen', () => {
  it('dempt één regel voor de eerstvolgende alinea', () => {
    const tekst =
      '{/* stijl-uitzondering: uitroepteken citaat uit de foutmelding */}\n\nPython zegt: Klaar!\n\nDat is gelukt!\n';
    const meldingen = controleer(tekst);
    expect(meldingen.filter((m) => m.naam === 'uitroepteken')).toHaveLength(1);
  });

  it('dempt een regel voor het hele bestand', () => {
    const tekst =
      '{/* stijl-uitzondering-bestand: uitroepteken citaten */}\n\nEen!\n\nTwee!\n\nDrie!\n';
    expect(namen(tekst)).not.toContain('uitroepteken');
  });

  it('dempt alleen de genoemde regel', () => {
    const tekst = '{/* stijl-uitzondering-bestand: uitroepteken citaten */}\n\nDit kunt u niet!\n';
    const gevonden = namen(tekst);
    expect(gevonden).not.toContain('uitroepteken');
    expect(gevonden).toContain('u-vorm');
  });
});

describe('de regels zelf', () => {
  it('hebben allemaal een naam en een niveau', () => {
    expect(REGELNAMEN.size).toBeGreaterThan(10);
  });

  it('vinden niets in een schone alinea', () => {
    expect(
      namen('Met `clone()` maak je een kopie van een vorm. De kopie staat op dezelfde plek.'),
    ).toEqual([]);
  });
});

describe('alinea-posities', () => {
  // Een weggehaald stuk JSX laat een regel spaties achter. De scheiding
  // tussen alinea's is dan langer dan twee tekens, en een positie die per
  // alinea "+ 2" optelde wees daarna te vroeg: de linklijst onderaan de
  // Hanoi-hand-out werd op regel 112 gemeld terwijl hij op 130 stond, en
  // viel zo buiten zijn eigen stijl-uitzondering.
  const lijst = '- een alinea — met — drie — streepjes\n';

  it('meldt een alinea op zijn eigen regel, ook na een regel spaties', () => {
    const tekst = `Eerste alinea.\n\n<div className="x">\n\n${lijst}`;
    const m = controleer(tekst).find((x) => x.naam === 'em-dash');
    expect(m?.regel).toBe(5);
  });

  it("een stijl-uitzondering vóór zo'n alinea dekt hem", () => {
    const tekst = `Eerste alinea.\n\n<div className="x">\n\n{/* stijl-uitzondering: em-dash linklijst */}\n\n${lijst}`;
    expect(namen(tekst)).toEqual([]);
  });
});

describe('een opsomming is geen alinea', () => {
  // 217 van de 228 meldingen over streepjes en vet gingen over een lijst met
  // één streepje of één vet woord per punt.
  const links = '- [a](/a) — b\n- [c](/c) — d\n- [e](/e) — f\n';
  const vet = ['een', 'twee', 'drie', 'vier', 'vijf'].map((w) => `- **${w}**: uitleg`).join('\n');
  const tabel = ['| a | b |', '|---|---|', ...'pqrst'].map((r) =>
    r.length === 1 ? `| **${r}** | uitleg |` : r,
  );

  it('telt streepjes en vet per punt en per rij', () => {
    expect(namen(links)).toEqual([]);
    expect(namen(vet)).toEqual([]);
    expect(namen(tabel.join('\n'))).toEqual([]);
  });

  it('en ziet ze nog wel binnen één punt', () => {
    expect(namen('- kort\n- a — b — c — d')).toEqual(['em-dash']);
    expect(namen('- kort\n- **a** **b** **c** **d** **e**')).toEqual(['vet-overdaad']);
  });
});

describe('herhaalde-opening', () => {
  it('telt een lidwoord, een voorzetsel en een regel die met code begint niet', () => {
    expect(namen('- Bij `a` is het 1\n- Bij `b` is het 2\n- Bij `c` is het 3')).toEqual([]);
    expect(namen('- een lege lijst\n- een volle lijst\n- een lange lijst')).toEqual([]);
    expect(namen('- `a` is een\n- `b` is twee\n- `c` is drie')).toEqual([]);
  });

  it('ziet drie keer hetzelfde woord nog wel', () => {
    expect(namen('- Verander dit\n- Verander dat\n- Verander alles')).toEqual([
      'herhaalde-opening',
    ]);
  });
});

describe('leerling-vorm', () => {
  it('slaat het blok voor de docent over, en de les eronder niet', () => {
    const blok =
      '<details className="docentblok">\n<summary>Docent</summary>\n\nKijk of de leerling dit kan.\n\n</details>\n';
    expect(namen(blok)).toEqual([]);
    expect(namen(`${blok}\nVraag de leerling naast je.`)).toEqual(['leerling-vorm']);
  });
});
