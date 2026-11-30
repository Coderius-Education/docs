import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// Een doorloop als leerling van de installatie, Voor de eerste keer Python en
// de hoofdstukken 1 en 2 (november 2026) vond fouten die geen andere test
// zag: een foutmelding die de les beloofde en die nooit kwam, een plaatje dat
// met de verkeerde naam op de schijf kwam, een platform dat heen en weer zou
// gaan en het scherm uit reed, en een uitleg van `stable` die niet klopte met
// play. Elke test hieronder pint één bevinding vast; de uitkomsten zijn
// nagespeeld met Python 3.13 en de wheel 3.5.0.

const require = createRequire(import.meta.url);
const GEDEELD = '../../../../../packages/shared/plugins';
const { schermenVan } = require(`${GEDEELD}/les-schermen.js`);
const { mdxParser } = require(`${GEDEELD}/werkvormen.js`);

const SITE = fileURLToPath(new URL('../..', import.meta.url));
const lees = (pad: string) => readFileSync(join(SITE, 'docs', pad), 'utf8');

type Blok = { soort: string; tekst: string };
type Scherm = { tab: string; naam: string; blokken: Blok[] };
const parse = await mdxParser();
const schermen = (pad: string): Scherm[] =>
  schermenVan(lees(pad), parse, { velden: ['PygbagRunner'], stapNaam: true });

/** De code van elke speeltuin, in de volgorde van de bron. */
const speeltuinen = (bron: string) =>
  [...bron.matchAll(/<PygbagRunner code=\{`([\s\S]*?)`\}/g)].map((m) => m[1]);

/** De tekst van een sectie: van de kop tot de volgende kop van hetzelfde of een hoger niveau. */
function sectie(bron: string, kop: string): string {
  const start = bron.indexOf(kop);
  if (start < 0) throw new Error(`kop niet gevonden: ${kop}`);
  const niveau = kop.match(/^#+/)?.[0].length ?? 2;
  const rest = bron.slice(start + kop.length);
  // Een `# commentaar` in code is geen kop: zoek de volgende kop zonder code.
  const leeg = (m: string) => m.replace(/[^\n]/g, ' ');
  const zonderCode = rest.replace(/```[\s\S]*?```/g, leeg).replace(/\{`[\s\S]*?`\}/g, leeg);
  const eind = zonderCode.search(new RegExp(`^#{1,${niveau}} `, 'm'));
  return eind < 0 ? rest : rest.slice(0, eind);
}

const uitklap = (tekst: string, soort: 'tip' | 'oplossing' | 'antwoord') => {
  const m = tekst.match(
    new RegExp(
      `<summary>Klik hier voor (?:een|de|het) ${soort}\\.</summary>([\\s\\S]*?)</details>`,
    ),
  );
  if (!m) throw new Error(`geen ${soort}`);
  return m[1];
};

describe('hoofdstuk 1: vormen', () => {
  it('1.1 heeft één speeltuin, op het scherm waar je hem typt en uitvoert', () => {
    // Stap 2 en Stap 3 hadden elk dezelfde speeltuin met dezelfde code: twee
    // velden voor één programma, en "klik op ▶" op twee schermen.
    const bron = lees('vormen/je_eerste_programma.mdx');
    const code = speeltuinen(bron);
    expect(new Set(code).size).toBe(code.length);
  });

  it('de voorspelvraag van 1.2 vraagt niet het programma van 1.1, en verklapt geen opdracht', () => {
    // De vraag toonde precies `play.new_circle()` uit 1.1: wie die les deed,
    // wist het antwoord al en hoefde niets te voorspellen. Daarna toonde hij
    // `color='red'`, de oplossing van 1.2.a Rood twee schermen verder.
    const eerste = speeltuinen(lees('vormen/je_eerste_programma.mdx'))[0];
    const bron = lees('vormen/je_eerste_cirkel.mdx');
    const voorspel = speeltuinen(sectie(bron, '## Voorspel'))[0];
    expect(voorspel).toBeDefined();
    expect(voorspel).not.toBe(eerste);
    const oplossingen = [
      ...bron.matchAll(/<summary>[^<]*oplossing[^<]*<\/summary>([\s\S]*?)<\/details>/g),
    ]
      .flatMap((m) => speeltuinen(m[1]))
      .map((c) => c.replace(/\s+/g, ''));
    expect(oplossingen.length).toBeGreaterThan(3);
    expect(oplossingen).not.toContain(voorspel.replace(/\s+/g, ''));
  });

  it('1.2 legt een RGB-waarde uit, zegt "hieronder" bij een leeg veld niet "pas aan", en noemt geen versie', () => {
    const bron = lees('vormen/je_eerste_cirkel.mdx');
    expect(bron).toMatch(/RGB-waarde\*\*: drie getallen van 0 tot 255/);
    expect(bron).not.toMatch(/Pas de code hieronder aan/);
    expect(bron).not.toMatch(/sinds versie 3\.3\.3/i);
  });

  it('1.2 heeft Er gaat iets mis met de eerste kleurfouten, in de woorden van play en Python 3.13', () => {
    // Een Nederlandse kleurnaam en een kleur zonder aanhalingstekens zijn de
    // fouten die je in deze les het eerst maakt; de les noemde ze niet.
    // Meldingen nagespeeld met `play.new_circle(color='rood')` en
    // `play.new_circle(color=red)`.
    const fouten = sectie(lees('vormen/je_eerste_cirkel.mdx'), '## Er gaat iets mis');
    expect(fouten).toContain("ValueError: You gave a color name we didn't understand: 'rood'");
    expect(fouten).toContain("NameError: name 'red' is not defined");
    expect(fouten).toMatch(/# FOUT\nplay\.new_circle\(color=red\)/);
  });

  it('1.3 noemt de standaardbreedte en -hoogte', () => {
    const bron = lees('vormen/je_eerste_rechthoek.mdx');
    expect(bron).toMatch(/\*\*width\*\*: [^\n]*standaard op 100/);
    expect(bron).toMatch(/\*\*height\*\*: [^\n]*standaard op 200/);
  });

  it('1.3.a heeft het doelplaatje in Aan de slag, vlak voor het veld', () => {
    // Het plaatje stond alleen in De opdracht; op het scherm waar je de weg
    // namaakt, zag je niet wat je moest maken.
    const aanDeSlag = schermen('vormen/je_eerste_rechthoek.mdx').find(
      (s) => s.naam === 'Opdracht 1.3.a › Aan de slag',
    );
    expect(aanDeSlag).toBeDefined();
    const soorten = aanDeSlag?.blokken.map((b) => b.soort) ?? [];
    const veld = soorten.indexOf('veld');
    expect(veld).toBeGreaterThan(0);
    expect(soorten[veld - 1]).toBe('plaatje');
  });

  it('1.3.a maakt de achtergrond met set_backdrop uit 1.2, niet met een rechthoek', () => {
    const opdracht = sectie(lees('vormen/je_eerste_rechthoek.mdx'), '## Opdracht 1.3.a');
    for (const code of speeltuinen(opdracht)) {
      expect(code).toContain("play.set_backdrop('black')");
      expect(code).not.toMatch(/new_box\(width=800, height=600\)/);
    }
  });

  it("1.4 legt font='default' uit en noemt geen versie", () => {
    const bron = lees('vormen/je_eerste_tekst.mdx');
    expect(bron).toMatch(/`font='default'` kiest het standaardlettertype/);
    expect(bron).not.toMatch(/sinds versie 3\.3\.3/i);
  });

  it('de tip en de oplossing van 1.4.a maken het plaatje na', () => {
    // cruijff.png heeft letters van 30 en regels op y=50, 0 en -50 (nagemaakt
    // en naast het plaatje gelegd); de tip zei 40 en de oplossing y=100 en -100.
    const opdracht = sectie(lees('vormen/je_eerste_tekst.mdx'), '## Opdracht 1.4.a');
    expect(uitklap(opdracht, 'tip')).toContain('font_size=30');
    const oplossing = speeltuinen(uitklap(opdracht, 'oplossing'))[0];
    const regels = oplossing.split('\n').filter((r) => r.includes('new_text'));
    expect(regels).toHaveLength(3);
    for (const regel of regels) expect(regel).toContain('font_size=30');
    expect(regels.map((r) => r.match(/y=(-?\d+)/)?.[1])).toEqual(['50', '0', '-50']);
    expect(oplossing).toContain("'zou ik het beter hebben uitgelegd.'");
  });

  it('1.5 geeft het plaatje als download met de naam die de code laadt', () => {
    // "Opslaan als" op het plaatje gaf de naam van de build
    // (platform-523dc….jpg), terwijl de code "platform.jpg" laadt.
    const bron = lees('vormen/je_eerste_afbeelding.mdx');
    // Het bestand naast de les, niet een kopie in static/ (1,3 MB dubbel).
    expect(bron).toContain(`<a href={require('./platform.jpg').default} download="platform.jpg">`);
    expect(bron).not.toMatch(/Opslaan als/);
    expect(existsSync(join(SITE, 'static', 'img', 'platform.jpg'))).toBe(false);
  });

  it('1.7 heeft een speeltuin op het scherm De uitvoer', () => {
    // "Voer het voorbeeld uit de stap Een attribuut opvragen uit" stond op een
    // scherm zonder speeltuin. Of die stap bestaat, ziet schermen.test.ts.
    const bron = lees('vormen/info_opvragen_over_vorm.mdx');
    const uitvoer = schermen('vormen/info_opvragen_over_vorm.mdx').find((s) =>
      s.naam.endsWith('De uitvoer'),
    );
    expect(uitvoer?.blokken.some((b) => b.soort === 'veld')).toBe(true);
    expect(speeltuinen(sectie(bron, '## De uitvoer'))[0]).toContain('print(mijn_cirkel.color)');
  });

  it('1.7 en 1.8 beloven van info() niet meer dan het toont', () => {
    // info() print de soort, de kleur, de positie, de grootte en de hoek
    // (sprite.py), niet "alle andere attributen".
    expect(lees('vormen/info_opvragen_over_vorm.mdx')).not.toMatch(/alle andere attributen/);
    expect(lees('vormen/debuggen.mdx')).not.toMatch(/alle informatie over een vorm/);
  });

  it('1.7.a heeft een opdracht als commentaar, en een tip die de oplossing niet voorzegt', () => {
    const opdracht = sectie(lees('vormen/info_opvragen_over_vorm.mdx'), '## Opdracht 1.7.a');
    const start = speeltuinen(opdracht)[0];
    expect(start).not.toMatch(/print\('/);
    expect(start).toMatch(/^# /m);
    expect(uitklap(opdracht, 'tip')).not.toMatch(/mijn_cirkel\.[xy] =/);
  });

  it('Lees de foutmelding in 1.8 geeft echt de AttributeError die de les toont', () => {
    // `cirkel.colr = 'blue'` geeft geen fout: schrijven maakt een nieuw
    // attribuut. Lezen geeft de melding met "Did you mean".
    const stap = sectie(lees('vormen/debuggen.mdx'), '## Stap 1: Lees de foutmelding');
    const code = speeltuinen(stap)[0];
    expect(code).toContain('print(cirkel.colr)');
    expect(code).not.toMatch(/cirkel\.colr\s*=/);
    expect(stap).toContain(
      "AttributeError: 'Circle' object has no attribute 'colr'. Did you mean: 'color'?",
    );
  });

  it('de tweede fout van 1.8.a is een echte fout', () => {
    // `play.new_text(words=cirkel.x)` werkt: play maakt er zelf tekst van.
    const opdracht = sectie(lees('vormen/debuggen.mdx'), '## Opdracht 1.8.a');
    const [start, oplossing] = speeltuinen(opdracht);
    expect(start).not.toMatch(/words=cirkel\.x/);
    expect(opdracht).not.toMatch(/`words=cirkel\.x` geeft een fout/);
    expect(start).toContain('print(cirkel.straal)');
    expect(oplossing).toContain('print(cirkel.radius)');
  });
});

describe('hoofdstuk 2: fysica', () => {
  const FYSICA = ['fysica/links_en_rechts.md', 'fysica/physics_info.md', 'fysica/eigenschappen.md'];

  it('het antwoord van Onderzoek in 2.1 vertelt ook dat de bal blijft stuiteren en heen en weer gaat', () => {
    const onderzoek = sectie(lees('fysica/links_en_rechts.md'), '### Onderzoek');
    const antwoord = uitklap(onderzoek, 'antwoord');
    expect(antwoord).toMatch(/stuitert tegen de onderkant/);
    expect(antwoord).toMatch(/rechterrand/);
  });

  it('stable betekent: de vorm draait en valt niet om, niet: hij wordt niet weggeduwd', () => {
    // In play geeft stable=True een oneindig traagheidsmoment
    // (physics/__init__.py); alleen met obeys_gravity=False wordt een
    // bewegende vorm kinematic.
    for (const pad of [...FYSICA, 'vormen/vorm_aanpassen.mdx']) {
      const bron = lees(pad);
      expect(bron, pad).not.toMatch(/beweegt niet als iets ertegen botst/);
      expect(bron, pad).not.toMatch(/(?:niet )?weggeduwd bij een botsing/);
    }
    expect(lees('fysica/physics_info.md')).toMatch(
      /\| \*\*stable\*\* \| `True` = de vorm draait niet en valt niet om/,
    );
  });

  it('het kinematic platform belooft niet dat het heen en weer gaat', () => {
    // Een kinematic vorm gaat door static vormen heen, ook door de rand: het
    // platform schoof het scherm uit (nagespeeld: x=800 na twintig seconden).
    const bron = lees('fysica/physics_info.md');
    expect(bron).not.toMatch(/beweegt heen en weer/);
    expect(sectie(bron, '### Een kinematic platform')).toMatch(/schuift het scherm uit/);
  });

  it('2.2.b vraagt naar andere vormen dan de voorbeelden ervoor', () => {
    // De drie vormen waren de voorbeelden van Dynamic, Static en Kinematic
    // in dezelfde volgorde: terugzoeken, geen herkennen.
    const bron = lees('fysica/physics_info.md');
    const opdracht = sectie(bron, '## Opdracht 2.2.b');
    const ervoor = bron.slice(0, bron.indexOf('## Opdracht 2.2.b'));
    const instellingen = (tekst: string) =>
      [...tekst.matchAll(/start_physics\(([^)]*)\)/g)].map((m) => m[1]);
    const oud = new Set(instellingen(ervoor));
    expect(instellingen(opdracht).length).toBeGreaterThan(0);
    expect(instellingen(opdracht).filter((i) => oud.has(i))).toEqual([]);
  });

  it('2.2.b zegt physics_info() aan te roepen, niet te printen', () => {
    // physics_info() print zelf; print(...) eromheen zet er None onder.
    const opdracht = sectie(lees('fysica/physics_info.md'), '## Opdracht 2.2.b');
    expect(opdracht).not.toMatch(/print hier de physics_info/);
    expect(opdracht).not.toMatch(/print\(\w+\.physics_info\(\)\)/);
  });

  it('2.3.b noemt geen twee keer dezelfde bal, en een tip die klopt', () => {
    const opdracht = sectie(lees('fysica/eigenschappen.md'), '### Opdracht 2.3.b');
    expect(opdracht.match(/Eén bal met `mass=1`/g) ?? []).toHaveLength(0);
    expect(uitklap(opdracht, 'tip')).not.toMatch(/langs elkaar heen/);
  });

  it('het antwoord van 2.3.b herhaalt Zwaar tegen licht niet', () => {
    const bron = lees('fysica/eigenschappen.md');
    const antwoord = uitklap(sectie(bron, '### Opdracht 2.3.b'), 'oplossing');
    expect(antwoord).not.toMatch(/wordt de lichtere bal veel verder weggeduwd/);
    expect(antwoord).toMatch(/ruilen de ballen van snelheid/);
  });

  it('de bal stuitert op de vloer, en de les zegt dat', () => {
    // bounciness staat standaard op 1.0: de bal blijft niet liggen.
    const bron = lees('fysica/eigenschappen.md');
    expect(bron).not.toMatch(/blijft erop liggen|landt op de vloer/);
    expect(bron).toMatch(/De bal stuitert erop terug/);
  });

  it('bij de eerste @bal.when_touching staat wat een decorator doet, met een link naar 4.2', () => {
    // Decorators komen pas in 4.2; 2.3 gebruikte er een zonder uitleg en liet
    // er in 2.3.c een schrijven.
    const bron = lees('fysica/eigenschappen.md');
    const eerste = bron.indexOf('@bal.when_touching');
    const eind = bron.indexOf('</CodeUitleg>', eerste);
    expect(eerste).toBeGreaterThan(0);
    const uitleg = bron.slice(eerste, eind);
    expect(uitleg).toMatch(/\*\*decorator\*\*/);
    expect(uitleg).toContain('(site:play/docs/gebeurtenissen/vormen#de-event-decorator)');
    expect(lees('gebeurtenissen/vormen.mdx')).toMatch(/^## De event-decorator$/m);
  });

  it('in 2.3 staat Er gaat iets mis na de opdrachten, en Waar kom je dit later weer tegen? in de uitleg', () => {
    // De fout stond als stap vóór opdracht 2.3.c (die de oplossing al
    // voorschrijft), met het info-blok midden in de fout.
    const bron = lees('fysica/eigenschappen.md');
    const fout = bron.indexOf('## Er gaat iets mis');
    const info = bron.indexOf(':::info[Waar kom je dit later weer tegen?]');
    const laatsteOpdracht = bron.lastIndexOf('### Opdracht 2.3.');
    expect(fout).toBeGreaterThan(laatsteOpdracht);
    expect(info).toBeGreaterThan(0);
    expect(info).toBeLessThan(laatsteOpdracht);
    expect(bron).not.toMatch(/### Er gaat iets mis/);
  });
});

describe('installatie en Voor de eerste keer Python', () => {
  it('VS Code zegt welke stappen van de editor-tutorial je nodig hebt, zonder --user', () => {
    // `--user` faalt in een .venv ("Can not perform a '--user' install"), en
    // stap 7 van de tutorial installeert FastAPI.
    const bron = lees('installatie/VScode.md');
    expect(bron).not.toMatch(/--user/);
    expect(bron).toMatch(/stap 1 tot en met 6/);
    expect(bron).toMatch(/Stap 7 installeert FastAPI; die sla je over/);
    expect(bron).toMatch(/Successfully installed/);
  });

  it('VS Code waarschuwt voor een Arm-processor, net als Thonny', () => {
    // pymunk heeft geen wheel voor win_arm64.
    expect(lees('installatie/Thonny.md')).toMatch(/Arm-processor/);
    // De waarschuwing staat vóór de verwijzing naar de editor-cursus: in
    // stap 3 daar installeer je Python, en wie van boven naar beneden leest,
    // had anders de versie van de Store al.
    const vscode = lees('installatie/VScode.md');
    expect(vscode).toMatch(/Arm-processor/);
    expect(vscode.indexOf('Arm-processor')).toBeLessThan(
      vscode.indexOf('Volg [Python in VS Code]'),
    );
  });

  it('Thonny noemt een concreet teken dat de installatie gelukt is', () => {
    expect(lees('installatie/Thonny.md')).toMatch(/`Successfully installed`/);
  });

  it('de installatiepagina zegt wat niet in de speeltuin werkt', () => {
    expect(lees('installatie/installatie.md')).toMatch(/\(1\.5\)[^\n]*hoofdstuk 8/);
  });

  it('coderius-python wordt beschreven zoals de python-cursus is', () => {
    // De cursus gaat verder dan dertien lessen en lijsten en dictionaries.
    const bron = lees('eerste-keer-python/coderius_python.md');
    expect(bron).not.toMatch(/dertien lessen/);
    expect(bron).toMatch(/klassen/);
  });

  it('Informatica-ACTIEF heeft geen tabbladen en geen samenvatting', () => {
    const bron = lees('eerste-keer-python/IA.md');
    expect(bron).toMatch(/^les_tabs: false$/m);
    expect(bron).not.toMatch(/Kortom/);
  });

  it('de beschrijving van de categorie wijst naar de kaarten eronder', () => {
    expect(lees('eerste-keer-python/_category_.json')).not.toMatch(/hiernaast/);
  });
});
