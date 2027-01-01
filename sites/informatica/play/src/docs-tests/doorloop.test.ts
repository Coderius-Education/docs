import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze } from '@coderius/checker/matchConcepts';
import type { ProjectFiles } from '@coderius/checker/types';
import { describe, expect, it } from 'vitest';
import { playConfig } from '../checker/config';

// Een doorloop als leerling van de hoofdstukken 7 tot en met 10 en de
// projecten (november 2026) vond tekst die niet klopte met wat de code doet,
// opdrachten zonder veld die bouwen op code van een ander scherm, en fouten
// onder Er gaat iets mis die je zo niet krijgt. Elke bevinding is nagespeeld
// tegen de wheel (play 3.5.0, pygame-ce 2.5.8, pymunk 7.3.1); deze tests
// houden de reparaties vast.

const DOCS = fileURLToPath(new URL('../../docs', import.meta.url));
const les = (pad: string) => readFileSync(join(DOCS, pad), 'utf8');

/** Code eruit (zelfde lengte), zodat `# FOUT` in een codeblok geen kop is. */
function zonderCode(tekst: string): string {
  const leeg = (m: string) => m.replace(/[^\n]/g, ' ');
  return tekst.replace(/```[\s\S]*?```/g, leeg).replace(/code=\{`[\s\S]*?`\}/g, leeg);
}

/** De tekst van een sectie: van de kop tot de volgende kop van hetzelfde of een hoger niveau. */
function sectie(tekst: string, kop: string): string {
  const start = tekst.indexOf(kop);
  if (start === -1) throw new Error(`kop niet gevonden: ${kop}`);
  const niveau = kop.match(/^#+/)?.[0].length ?? 2;
  const rest = zonderCode(tekst).slice(start + kop.length);
  const volgende = rest.search(new RegExp(`^#{1,${niveau}} `, 'm'));
  return volgende === -1 ? tekst.slice(start) : tekst.slice(start, start + kop.length + volgende);
}

/** De code van de speeltuin direct vóór de eerste tip van een sectie, of null. */
function veldVoorTip(tekst: string): string | null {
  const tip = tekst.indexOf('<details');
  if (tip === -1) return null;
  const m = tekst.slice(0, tip).match(/<PygbagRunner code=\{`([^`]*)`\}[^>]*\/>\s*$/);
  return m ? m[1] : null;
}

function voorkennis(tekst: string): string {
  return tekst.match(/<Voorkennis[\s\S]*?\/>/)?.[0] ?? '';
}

describe('7 Knoppen en UI', () => {
  it('7.1: zonder global geeft teller + 1 een UnboundLocalError, het tellen begint niet opnieuw', () => {
    // De uitleg bij regel 9 zei dat het tellen elke klik opnieuw begon; 4.5 en
    // Veelgemaakte fouten laten de echte fout zien.
    const tekst = les('ui/knop.mdx');
    expect(tekst).toContain('UnboundLocalError');
    expect(tekst).not.toMatch(/tellen elke klik opnieuw/);
  });

  it('7.2: de cirkel van de schuifbalk begint op radius 50, net als de schuif', () => {
    // Zonder radius begint een cirkel op 100; de uitleg zei dat de 50 van de
    // schuif de startgrootte was, en de cirkel sprong bij de eerste beweging.
    const tekst = sectie(les('ui/schuif-en-vink.mdx'), '## De schuifbalk regel voor regel');
    expect(tekst).toContain("play.new_circle(color='seagreen', y=80, radius=50)");
    const voorbeeld = sectie(les('ui/schuif-en-vink.mdx'), '## De schuifbalk\n');
    expect(voorbeeld).toContain("play.new_circle(color='seagreen', y=80, radius=50)");
  });

  it('7.2.a: de cirkel begint opnieuw buiten beeld, niet midden in het scherm', () => {
    // x = ±300 ligt op een scherm van -400 tot 400 midden in beeld.
    const tekst = sectie(les('ui/schuif-en-vink.mdx'), '## Opdracht 7.2.a');
    expect(tekst).not.toContain('cirkel.x = -300');
    expect(tekst).toContain('cirkel.x = -420');
  });

  it('7.4: de placeholder past in het veld, en Enter staat in de zin eronder', () => {
    const tekst = les('ui/tekst-invoer.mdx');
    expect(tekst).not.toContain('placeholder="Typ je naam en druk op Enter"');
    expect(tekst).toContain('druk op Enter');
  });

  it('7.5: de balk begrenst value zelf; de if houdt hem niet onder max_value', () => {
    // De setter van ProgressBar.value klemt de waarde tussen min en max.
    const tekst = les('ui/voortgang-en-tooltip.mdx');
    expect(tekst).not.toMatch(/voorbij zijn `max_value`/);
  });

  it('7.5: Waar kom je dit later weer tegen wijst niet naar 9.1, daar is geen voortgangsbalk', () => {
    const tekst = les('ui/voortgang-en-tooltip.mdx');
    const blok = tekst.slice(tekst.indexOf(':::info[Waar kom je dit later weer tegen?]'));
    expect(blok).not.toContain('levels/instellingen');
  });

  it('7.3 en 7.4 hebben een Er gaat iets mis met een fout die je echt maakt', () => {
    // Hoofdstuk 7 had geen enkele. when_changed bestaat niet op een los
    // rondje (AttributeError), en "56" == 56 is altijd False.
    const kiezen = sectie(les('ui/kiezen.mdx'), '## Er gaat iets mis');
    expect(kiezen).toContain(
      "AttributeError: 'RadioButton' object has no attribute 'when_changed'",
    );
    const invoer = sectie(les('ui/tekst-invoer.mdx'), '## Er gaat iets mis');
    expect(invoer).toContain('antwoord == 56');
    expect(invoer).toContain('antwoord == "56"');
  });
});

describe('8 Geluid en video', () => {
  it('8.2.a: de knop Pauze heet Verder als de video stilstaat', () => {
    const tekst = sectie(les('media/video.mdx'), '## Opdracht 8.2.a');
    expect(tekst).toContain('pauze.text = "Verder"');
  });

  it('8.3: het eerste scherm zegt al dat video niet in de online speeltuin werkt', () => {
    // De waarschuwing stond alleen bij de opdracht, terwijl het eerste tabblad
    // al code toont die in de browser niet kan. De inleiding opent dat tabblad.
    const tekst = les('media/video-gebeurtenissen.mdx');
    const inleiding = tekst.slice(0, tekst.indexOf('\n## '));
    expect(inleiding).toMatch(/niet in de online speeltuin/);
  });

  it('8.3.a vraagt alleen links en rechts, zoals de oplossing', () => {
    const tekst = sectie(les('media/video-gebeurtenissen.mdx'), '## Opdracht 8.3.a');
    expect(tekst).not.toContain('pijltjestoetsen');
  });
});

describe('9 Levels', () => {
  it('9.1.b begint met het programma van 9.1.a, niet met een leeg veld', () => {
    // De opdracht bouwt voort op start_level(); met alleen `import play` moest
    // de leerling de code van een ander scherm overtypen.
    const veld = veldVoorTip(sectie(les('levels/instellingen.mdx'), '## Opdracht 9.1.b'));
    expect(veld).toContain('def start_level');
  });

  it('9.1: de uitleg bij regel 5 klopt met wat volgende_level() doet', () => {
    const tekst = les('levels/instellingen.mdx');
    expect(tekst).not.toContain('enige die je hoeft te herhalen');
  });

  it('9.1 en 9.2: Voorkennis noemt de Python die de les gebruikt, niet de vorige play-les', () => {
    // 9.1 gebruikt een lijst met dictionaries, 9.2 for, append en clear.
    const negenEen = voorkennis(les('levels/instellingen.mdx'));
    expect(negenEen).toContain('/docs/data/11a-dictionaries-basis');
    const negenTwee = voorkennis(les('levels/andere-vormen.mdx'));
    expect(negenTwee).toContain('/docs/herhalen/06a-for-loop');
    expect(negenTwee).toContain('/docs/data/10b-lijst-methoden');
    expect(negenTwee).not.toContain('/docs/levels/instellingen');
    expect(voorkennis(les('levels/wanneer-volgende.mdx'))).not.toContain(
      '/docs/levels/andere-vormen',
    );
  });

  it('9.2: clear() wordt uitgelegd, want de python-cursus legt het niet uit', () => {
    expect(les('levels/andere-vormen.mdx')).toMatch(/`clear\(\)` haalt alles uit een lijst/);
  });

  it('9.2: een luisteraar in bouw_level() verdubbelt bij elke druk', () => {
    // Nagespeeld: 2, 4, 8, 16 luisteraars; het level springt tussen 1 en 2.
    // "Drie levels vooruit" kwam nooit voor.
    const tekst = sectie(les('levels/andere-vormen.mdx'), '## Er gaat iets mis');
    expect(tekst).not.toContain('drie levels vooruit');
    expect(tekst).toMatch(/vier, daarna acht/);
  });

  it('9.2.a: de nieuwe scène wordt level 4, in opdracht, tip en oplossing', () => {
    const tekst = sectie(les('levels/andere-vormen.mdx'), '## Opdracht 9.2.a');
    expect(tekst).not.toContain('het huidige `else` wordt level 4');
    const oplossing = tekst.slice(tekst.indexOf('Klik hier voor de oplossing.'));
    expect(oplossing).toContain('elif level == 3:');
    expect(oplossing).toContain('if level > 4:');
    // De rode bal staat in het nieuwe else, na level 3.
    expect(oplossing.indexOf("color='red')")).toBeGreaterThan(
      oplossing.indexOf('elif level == 3:'),
    );
  });

  it.each([
    ['levels/andere-vormen.mdx', '## Opdracht 9.2.a', 'def bouw_level'],
    ['levels/andere-vormen.mdx', '## Opdracht 9.2.b', 'def bouw_level'],
    ['levels/wanneer-volgende.mdx', '## Opdracht 9.3.b', 'def volgende_level'],
    ['jouw_project/3_startmenu.md', '## Opdracht: Game-over scherm', 'def start_spel'],
  ])('%s %s heeft een veld met de code waarop hij voortbouwt', (pad, kop, code) => {
    // Zonder veld stond de code waar de opdracht over gaat op een ander
    // scherm, en stonden tip en oplossing niet in het veld.
    expect(veldVoorTip(sectie(les(pad), kop))).toContain(code);
  });

  it('9.3: de uitleg bij regel 8 zegt niet dat de bal de functie aanriep', () => {
    expect(les('levels/wanneer-volgende.mdx')).not.toContain('die deze functie zelf aanriep');
  });
});

describe('10 Pygame-ce', () => {
  it('10.1: een vergeten pygame.init() geeft geen video system not initialized', () => {
    // set_mode() start het venster zelf (pygame-ce 2.5.8); de fout komt pas
    // bij een font, in 10.5.
    const tekst = les('pygame-ce/je_eerste_programma.mdx');
    expect(tekst).not.toContain('video system not initialized');
    expect(tekst).toContain('font not initialized');
    expect(sectie(les('pygame-ce/tekst.mdx'), '## Er gaat iets mis')).toContain(
      'pygame.error: font not initialized',
    );
  });

  it('10.9.a: bij elasticity 1.0 op 0.0 stuitert de bal niet, pymunk vermenigvuldigt', () => {
    const tekst = sectie(les('pygame-ce/vloer.mdx'), '## Opdracht 10.9.a');
    expect(tekst).not.toContain('stuitert nog steeds');
    expect(tekst).toContain('1.0 × 0.0 = 0.0');
  });

  it('10.9: de 5 van een Segment is de straal, geen dikte', () => {
    expect(les('pygame-ce/vloer.mdx')).not.toContain('met dikte `5`');
  });

  it.each([
    'pygame-ce/beweging.md',
    'pygame-ce/bal_laten_vallen.mdx',
    'pygame-ce/vloer.mdx',
    'pygame-ce/collision.mdx',
  ])('%s: een fragment Python heeft python op de fence', (pad) => {
    // Een kaal blok dat ingesprongen begint, is code uit de game loop, en
    // kreeg zonder taal geen kleuren.
    expect(les(pad)).not.toMatch(/^```\n {4}\S/m);
  });

  it('10.2.b schrijft groen voor, en heet daarom niet Jouw favoriete kleur', () => {
    expect(les('pygame-ce/achtergrondkleur.mdx')).not.toContain('Jouw favoriete kleur');
  });
});

describe('Jouw project', () => {
  function bestanden(entries: Record<string, string>): ProjectFiles {
    return Object.fromEntries(
      Object.entries(entries).map(([path, content]) => [
        path,
        {
          path,
          kind: playConfig.classify(path),
          content,
          sizeBytes: content.length,
          tooLarge: false,
        },
      ]),
    );
  }

  it('het startmenu oefent play-menu-ui: het start met een knop', () => {
    // Het leerdoel "een startmenu met iets van UI" wees naar dit project,
    // terwijl het menu alleen tekst en de spatiebalk had.
    const tekst = sectie(les('jouw_project/3_startmenu.md'), '## Het volledige programma');
    const code = tekst.match(/<PygbagRunner code=\{`([^`]*)`\}/)?.[1] ?? '';
    expect(code).toContain('play.new_button');
    const menu = analyze(bestanden({ 'main.py': code }), playConfig).concepts.find(
      (c) => c.id === 'play-menu-ui',
    );
    expect(menu?.used).toBe(true);
  });

  it('startmenu: de tip over de muur klopt met de oplossing', () => {
    const tekst = sectie(les('jouw_project/3_startmenu.md'), '## Opdracht: Game-over scherm');
    expect(tekst).toContain('@bal.when_touching_wall(wall=play.WallSide.BOTTOM)');
    expect(tekst).not.toContain('def muur_geraakt(wall)');
  });

  it('Pong: een kinematic batje heeft stable=True', () => {
    const tekst = les('jouw_project/1_pong.md');
    expect(tekst).not.toContain('zonder zwaartekracht en zonder snelheid');
    // In de stap van de batjes zelf, met de tabel van 2.2 erbij: play maakt
    // er alleen met stable=True en zonder zwaartekracht een kinematic body
    // van (physics/__init__.py), die de bal niet wegduwt.
    const batjes = sectie(tekst, '#### De batjes');
    expect(batjes).toMatch(/stable=True/);
    expect(batjes).toMatch(/obeys_gravity=False, stable=True/);
    expect(tekst).toContain('site:play/docs/jouw_project/startmenu');
  });

  it('Klikspelletje: de bal springt niet half buiten beeld, en de uitbreidingen heten naar wat ze doen', () => {
    const tekst = les('jouw_project/2_klikspelletje.md');
    expect(tekst).not.toContain('random_number(-400, 400)');
    expect(tekst).not.toContain('Geluidssignaal');
  });
});
