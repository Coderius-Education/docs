import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inTrack, levelVoor } from '@coderius/checker/conceptLevel';
import { computeLevelSummary, voorstelOnderdelen } from '@coderius/checker/levelSummary';
import { analyze } from '@coderius/checker/matchConcepts';
import type { ProjectFiles } from '@coderius/checker/types';
import { validateCheckerConfig } from '@coderius/checker/validateConfig';
import { moeilijkheidVoorstel } from '@coderius/shared/leerdoelen';
import { describe, expect, it } from 'vitest';
import leerdoelenJson from '../leerdoelen.json';
import { playConfig } from './config';

// De play-nakijker is afgeleid van de hoofdstukken zelf, en dat is hier ook de
// belangrijkste controle: elk concept moet ergens in de lesstof voorkomen.
// Vindt een regex nergens in de hele cursus iets, dan kijkt hij naar iets wat
// deze cursus niet leert — en dan kan een leerling het ook nooit aanvinken.

const DOCS = fileURLToPath(new URL('../../docs', import.meta.url));

function bestanden(entries: Record<string, string | null>): ProjectFiles {
  return Object.fromEntries(
    Object.entries(entries).map(([path, content]) => [
      path,
      {
        path,
        kind: playConfig.classify(path),
        content,
        sizeBytes: content?.length ?? 0,
        tooLarge: false,
      },
    ]),
  );
}

/** Alle Python uit de lessen: de speeltuin-blokken plus de kale codeblokken. */
function alleLescode(): string {
  const stukken: string[] = [];
  const loop = (map: string) => {
    for (const naam of readdirSync(map)) {
      const pad = join(map, naam);
      if (statSync(pad).isDirectory()) loop(pad);
      else if (/\.mdx?$/.test(naam)) {
        const tekst = readFileSync(pad, 'utf8');
        for (const m of tekst.matchAll(/<PygbagRunner code=\{`([\s\S]*?)`\}/g)) stukken.push(m[1]);
        for (const m of tekst.matchAll(/```python[^\n]*\n([\s\S]*?)```/g)) stukken.push(m[1]);
      }
    }
  };
  loop(DOCS);
  return stukken.join('\n');
}

const LESCODE = alleLescode();

describe('play-nakijker', () => {
  it('is een geldige checker-configuratie', () => {
    expect(validateCheckerConfig(playConfig)).toEqual([]);
  });

  it('heeft unieke concept-ids', () => {
    const ids = playConfig.concepts.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('koppelt elk concept aan een bestaand onderwerp', () => {
    const onderwerpen = new Set(playConfig.subjects.map((s) => s.id));
    const fout = playConfig.concepts.filter((c) => !onderwerpen.has(c.subject)).map((c) => c.id);
    expect(fout).toEqual([]);
  });

  it('noemt zijn groepen naar de hoofdstukken van de cursus', () => {
    const groepen = [...new Set(playConfig.concepts.map((c) => c.group))];
    expect(groepen).toContain('1 Vormen');
    expect(groepen).toContain('9 Levels');
    expect(groepen).toContain('10 Pygame-ce');
  });

  it('zoekt alleen naar dingen die de cursus ook echt leert', () => {
    const nergens = playConfig.concepts
      .filter((c) => c.detect.type === 'regex')
      .filter((c) => {
        const bron = (c.detect as { pattern: RegExp }).pattern;
        const patroon = new RegExp(bron.source, bron.flags);
        return !patroon.test(LESCODE);
      })
      .map((c) => `${c.id} (${c.label})`);
    expect(nergens).toEqual([]);
  });

  it('herkent een eenvoudig eerste programma als basis', () => {
    const rapport = analyze(
      bestanden({
        'main.py': 'import play\n\ncirkel = play.new_circle(color="red")\ncirkel.x = 100\n',
      }),
      playConfig,
    );
    const gevonden = new Set(rapport.concepts.filter((m) => m.used).map((m) => m.id));
    expect(gevonden).toContain('play-circle');
    expect(gevonden).toContain('play-vorm-aanpassen');
    expect(gevonden).not.toContain('play-menu-ui');
  });

  // Op verzoek van de opdrachtgever (december 2026) is play.new_image geen
  // leerdoel meer, op niveau 1 en 2: een plaatje laden telt niet mee voor het
  // cijfer. Een programma met alleen een plaatje krijgt er dus niets voor.
  it('telt play.new_image niet als leerdoel', () => {
    expect(leerdoelenJson.concepten.some((c) => /new_image/.test(c.concept))).toBe(false);
    expect(playConfig.concepts.some((c) => /new_image/.test(c.label))).toBe(false);
    const rapport = analyze(
      bestanden({ 'main.py': 'import play\n\nkat = play.new_image(image="kat.png")\n' }),
      playConfig,
    );
    expect(rapport.concepts.filter((m) => m.used).map((m) => m.id)).not.toContain('play-image');
  });

  it('telt voor een startmenu met UI elk element, en noemt welk', () => {
    const menu = (code: string) =>
      analyze(bestanden({ 'main.py': `import play\n${code}` }), playConfig).concepts.find(
        (c) => c.id === 'play-menu-ui',
      );
    expect(menu('knop = play.new_button(text="Start")')?.used).toBe(true);
    expect(menu('s = play.new_slider()\nv = play.new_checkbox()')?.delen).toEqual([
      'schuifbalk of vinkje',
    ]);
    expect(menu('t = play.new_text(words="Start")')?.used).toBe(false);
  });

  it('herkent levels en een startmenu in een project', () => {
    const code = [
      'import play',
      '',
      'levels = [{"snelheid": 100}, {"snelheid": 200}]',
      'vormen = []',
      'knop = play.new_button(text="Start")',
      '',
      'def bouw_level():',
      '    for vorm in vormen:',
      '        vorm.remove()',
      '',
      '@knop.when_clicked',
      'def geklikt():',
      '    bouw_level()',
      '',
    ].join('\n');
    const rapport = analyze(bestanden({ 'spel.py': code }), playConfig);
    const gevonden = new Set(rapport.concepts.filter((m) => m.used).map((m) => m.id));
    for (const id of [
      'play-level-instellingen',
      'play-level-opruimen',
      'play-level-bouwen',
      'play-menu-ui',
      'py-for',
    ]) {
      expect(gevonden, id).toContain(id);
    }
  });

  it('neemt de niveaus uit leerdoelen.json: Niveau 1 en Niveau 2 als leerroute', () => {
    expect(playConfig.tracks).toEqual([
      { id: '1', label: 'Niveau 1' },
      { id: '2', label: 'Niveau 2' },
    ]);
    const niveau = (id: string) => playConfig.concepts.find((c) => c.id === id)?.level;
    // Hoofdstuk 1 tot en met 4 is op beide niveaus de basis, en pygame-ce
    // hoort pas bij niveau 2.
    expect(niveau('play-circle')).toEqual({ '1': 'basis', '2': 'basis' });
    expect(niveau('play-timer')).toEqual({ '1': 'gevorderd', '2': 'basis' });
    expect(niveau('pygame-spel')).toEqual({ '1': null, '2': 'gevorderd' });
    expect(niveau('pymunk')).toEqual({ '1': null, '2': 'expert' });
    // Niveau 1 zoals de docent het in november 2026 indeelde: botsingen, een
    // muur en repeat_forever zijn basis; UI gevorderd; geluid, video en het
    // databasebestand tellen niet mee. De drie rijen van Levels zijn op
    // niveau 1 expert: eerst expert, een tijd gevorderd, en later die maand
    // weer expert. Gemeten zoals de nakijker telt: met inTrack en levelVoor.
    const concept = (id: string) => {
      const c = playConfig.concepts.find((x) => x.id === id);
      if (!c) throw new Error(`concept '${id}' bestaat niet in playConfig`);
      return c;
    };
    const opNiveau1 = (id: string) =>
      inTrack(concept(id), '1') ? levelVoor(concept(id), '1') : null;
    for (const id of ['play-touching', 'play-wall', 'play-repeat']) {
      expect(opNiveau1(id), id).toBe('basis');
    }
    for (const id of ['play-level-instellingen', 'play-level-opruimen', 'play-level-bouwen']) {
      expect(opNiveau1(id), id).toBe('expert');
      expect(levelVoor(concept(id), '2'), id).toBe('gevorderd');
    }
    // UI: op beide niveaus één rij, een startmenu met iets van UI, welk
    // element ook (november 2026; eerst telde op niveau 2 elk element apart).
    expect(niveau('play-menu-ui')).toEqual({ '1': 'gevorderd', '2': 'gevorderd' });
    // Geluid en video tellen op geen van beide niveaus mee, en hebben dus
    // geen rij meer; het databasebestand telt alleen op niveau 2. clone()
    // heeft sinds december 2026 ook geen rij meer (eerst expert op niveau 1
    // en basis op niveau 2).
    const ids = playConfig.concepts.map((c) => c.id);
    for (const id of [
      'play-sound',
      'play-sound-bestand',
      'play-video',
      'play-button',
      'play-clone',
    ]) {
      expect(ids, id).not.toContain(id);
    }
    expect(opNiveau1('play-database-bestand')).toBeNull();
    expect(inTrack(concept('play-database-bestand'), '2')).toBe(true);
    // Een tweede module is op beide niveaus gevorderd.
    expect(niveau('py-import-extra')).toEqual({ '1': 'gevorderd', '2': 'gevorderd' });
    // Expert op niveau 1 is precies dit: de drie rijen van Levels.
    const expertOpNiveau1 = playConfig.concepts
      .filter((c) => inTrack(c, '1') && levelVoor(c, '1') === 'expert')
      .map((c) => c.id);
    expect(expertOpNiveau1.sort()).toEqual([
      'play-level-bouwen',
      'play-level-instellingen',
      'play-level-opruimen',
    ]);
    // Op niveau 2 vraagt "gevorderd" bij Python een gevorderd concept. Was
    // alleen de dictionary dat, dan haalde geen leerling zonder dictionary
    // het; lijst en for-loop horen bij hoofdstuk 9, dat daar gevorderd is.
    expect(niveau('py-lijst')).toEqual({ '1': 'gevorderd', '2': 'gevorderd' });
    expect(niveau('py-for')).toEqual({ '1': 'gevorderd', '2': 'gevorderd' });
    // Een beoordeling van vóór de niveaus opent op niveau 1.
    expect(playConfig.zonderLeerroute).toBe('1');
  });

  it('telt pygame en pymunk niet als tweede module', () => {
    const module = (code: string) =>
      analyze(bestanden({ 'main.py': code }), playConfig).concepts.find(
        (c) => c.id === 'py-import-extra',
      )?.used;
    expect(module('import play\nimport pygame\nimport pymunk\nfrom pygame import display\n')).toBe(
      false,
    );
    expect(module('import play\nimport time\n')).toBe(true);
    expect(module('import play\nfrom random import randint\n')).toBe(true);
  });

  it('telt een spel in pygame-ce en pymunk pas bij echt gebruik, niet bij een import', () => {
    const gebruikt = (code: string) =>
      new Set(
        analyze(bestanden({ 'main.py': code }), playConfig)
          .concepts.filter((c) => c.used)
          .map((c) => c.id),
      );
    // Een import alleen telde eerst al, ook in een gewoon play-project.
    const alleenImport = gebruikt('import play\nimport pygame\nimport pymunk\n');
    expect(alleenImport).not.toContain('pygame-spel');
    expect(alleenImport).not.toContain('pymunk');
    // Een venster zonder game-loop is nog geen spel.
    expect(gebruikt('import pygame\nscherm = pygame.display.set_mode((400, 300))\n')).not.toContain(
      'pygame-spel',
    );
    const spel = [
      'import pygame',
      'import pymunk',
      'scherm = pygame.display.set_mode((400, 300))',
      'ruimte = pymunk.Space()',
      'actief = True',
      'while actief:',
      '    pygame.display.flip()',
    ];
    const echt = gebruikt(spel.join('\n'));
    expect(echt).toContain('pygame-spel');
    expect(echt).toContain('pymunk');
    // Uitgezette code telt niet (de play-nakijker haalde eerst geen commentaar weg).
    const uitgezet = gebruikt(spel.map((r) => `# ${r}`).join('\n'));
    expect(uitgezet).not.toContain('pygame-spel');
    expect(uitgezet).not.toContain('pymunk');
  });

  it('vraagt op niveau 2 voor gevorderd een gevorderd concept in twee hoofdstukken', () => {
    const voorstel = (code: string, niveau: string) =>
      moeilijkheidVoorstel(
        voorstelOnderdelen(analyze(bestanden({ 'main.py': code }), playConfig), playConfig, niveau),
      ).moeilijkheid;
    const basis = [
      'import play',
      'cirkel = play.new_circle(color="red", radius=30)',
      'naam = "Sam"',
      'tekst = play.new_text(words=f"Hoi {naam}")',
      '',
      '@play.when_key_pressed("up")',
      'def omhoog(key):',
      '    if cirkel.y < 200:',
      '        cirkel.y += 10',
      '    else:',
      '        cirkel.y = 0',
      '',
      'vormen = []',
      'for i in range(3):',
      '    vormen.append(play.new_box(x=i * 50))',
    ];
    const knop = 'knop = play.new_button(text="Start")';
    const level = ['levels = [{"snelheid": 1}, {"snelheid": 2}]', 'def bouw_level():', '    pass'];
    const pygameSpel = [
      'import pygame',
      'scherm = pygame.display.set_mode((400, 300))',
      'while True:',
      '    pygame.display.flip()',
    ];
    // Een startmenu en een lijst zijn op niveau 1 al gevorderd, maar op
    // niveau 2 is een startmenu alleen één hoofdstuk (7) van de twee die
    // nodig zijn; een spel in pygame-ce alleen ook (10).
    expect(voorstel([...basis, knop].join('\n'), '2')).toBe('basis');
    expect(voorstel([...basis, ...pygameSpel].join('\n'), '2')).toBe('basis');
    expect(voorstel([...basis, knop, ...level].join('\n'), '2')).toBe('gevorderd');
    expect(voorstel([...basis, knop, ...pygameSpel].join('\n'), '2')).toBe('gevorderd');
    // Zonder gevorderd concept in Python blijft dat basis: `import pygame`
    // gold eerst als tweede module, en die is op niveau 2 gevorderd.
    const zonderPython = ['import play', 'knop = play.new_button(text="Start")', ...pygameSpel];
    expect(voorstel(zonderPython.join('\n'), '2')).toBe('basis');
    // Op niveau 1 blijft één hoofdstuk genoeg: een startmenu is daar
    // gevorderd, en levels zijn er expert.
    expect(voorstel([...basis, knop].join('\n'), '1')).toBe('gevorderd');
    expect(voorstel([...basis, ...level].join('\n'), '1')).toBe('expert');
    // clone() telt niet meer mee. Eerst gaf één regel clone() op niveau 1
    // het voorstel expert, en zat hij op niveau 2 bij de basis; nu staat hij
    // niet in het rapport en verandert hij het voorstel niet.
    const kloon = 'kopie = cirkel.clone()';
    for (const niveau of ['1', '2']) {
      expect(voorstel([...basis, kloon].join('\n'), niveau), niveau).toBe(
        voorstel(basis.join('\n'), niveau),
      );
    }
    expect(voorstel([...basis, kloon].join('\n'), '1')).toBe('basis');
    const metKloon = analyze(bestanden({ 'main.py': [...basis, kloon].join('\n') }), playConfig);
    expect(JSON.stringify(metKloon.concepts)).not.toContain('clone');
    expect(leerdoelenJson.gevorderdInGroepen).toEqual({ '2': { play: 2 } });
  });

  it('herkent f-strings, elif/and/or en een dictionary in een lijst', () => {
    const code = [
      'import play',
      '',
      'score = 0',
      'tekst = play.new_text(words=f"Score: {score}")',
      '',
      "levels = [{'snelheid': 100}, {'snelheid': 200}]",
      '@play.when_key_pressed("up", "down")',
      'def toets(key):',
      '    if key == "up" and score < 10:',
      '        tekst.y += 10',
      '    elif key == "down":',
      '        tekst.y -= 10',
      '',
    ].join('\n');
    const rapport = analyze(bestanden({ 'main.py': code }), playConfig);
    const gevonden = new Set(rapport.concepts.filter((m) => m.used).map((m) => m.id));
    for (const id of ['py-fstring', 'py-elif-and-or', 'py-dict']) {
      expect(gevonden, id).toContain(id);
    }
    const zonder = analyze(
      bestanden({ 'main.py': 'def stap():\n    if a:\n        pass\n' }),
      playConfig,
    );
    const nietGevonden = new Set(zonder.concepts.filter((m) => m.used).map((m) => m.id));
    for (const id of ['py-fstring', 'py-elif-and-or', 'py-dict']) {
      expect(nietGevonden, id).not.toContain(id);
    }
  });

  describe('review van de upload tool (december 2026)', () => {
    const gebruikt = (code: string) =>
      analyze(bestanden({ 'main.py': code }), playConfig)
        .concepts.filter((c) => c.used)
        .map((c) => c.id);
    const voorstel = (code: string, niveau: string) =>
      moeilijkheidVoorstel(
        voorstelOnderdelen(analyze(bestanden({ 'main.py': code }), playConfig), playConfig, niveau),
      ).moeilijkheid;
    const LEVELRIJEN = ['play-level-instellingen', 'play-level-opruimen', 'play-level-bouwen'];

    it('geeft geen enkel programma van buiten hoofdstuk 9 een rij van Levels', () => {
      // De oplossing van 3.4.e haalt cirkels een voor een weg met remove(), en
      // kreeg op niveau 1 het voorstel expert; niveau_gekozen (7.3) telde als
      // een functie die een level opbouwt.
      const fout: string[] = [];
      let programmas = 0;
      for (const map of readdirSync(DOCS, { withFileTypes: true })) {
        if (!map.isDirectory() || map.name === 'levels') continue;
        for (const naam of readdirSync(join(DOCS, map.name)).filter((n) => /\.mdx?$/.test(n))) {
          const tekst = readFileSync(join(DOCS, map.name, naam), 'utf8');
          for (const [, code] of [
            ...tekst.matchAll(/<PygbagRunner code=\{`([\s\S]*?)`\}/g),
            ...tekst.matchAll(/```python[^\n]*\n([\s\S]*?)```/g),
          ]) {
            programmas++;
            const rijen = gebruikt(code).filter((id) => LEVELRIJEN.includes(id));
            if (rijen.length > 0) fout.push(`${map.name}/${naam}: ${rijen.join(', ')}`);
          }
        }
      }
      expect(programmas).toBeGreaterThan(100);
      expect(fout).toEqual([]);
    });

    it('stelt op niveau 1 geen expert voor bij remove() of een scherm zonder levels', () => {
      const cirkels = [
        'import play',
        'cirkels = [play.new_circle(), play.new_circle(x=100)]',
        'teller = 0',
        '@play.when_key_pressed("space")',
        'def verwijder():',
        '    global teller',
        '    if teller < len(cirkels):',
        '        cirkels[teller].remove()',
        '        teller = teller + 1',
      ].join('\n');
      expect(voorstel(cirkels, '1')).toBe('basis');
      const gameOver = [
        'import play',
        'score = 0',
        'def game_over_scherm():',
        '    play.new_text(words="Game over")',
        'if score > 3:',
        '    game_over_scherm()',
        'elif score < 0:',
        '    score = 0',
      ].join('\n');
      expect(voorstel(gameOver, '1')).toBe('basis');
    });

    it('telt remove() alleen als een level opgeruimd wordt', () => {
      const opruimen = (...regels: string[]) =>
        gebruikt(regels.join('\n')).includes('play-level-opruimen');
      expect(opruimen('for vorm in vormen:', '    vorm.remove()')).toBe(true);
      expect(opruimen('for vorm in vormen: vorm.remove()')).toBe(true);
      expect(
        opruimen('for vorm in vormen:\r', '    vorm.hide()\r', '\r', '    vorm.remove()'),
      ).toBe(true);
      expect(opruimen('for i in range(3):', '    # weg ermee', '    vormen[i].remove()')).toBe(
        true,
      );
      expect(
        opruimen('def volgende_level():', '    global level', '', '    bal.remove()', 'x = 1'),
      ).toBe(true);
      expect(opruimen('for i, vorm in enumerate(vormen):', '    vorm.remove()')).toBe(true);
      // Een spel zonder functies: het level wisselt in een if.
      expect(opruimen('if level == 2:', '    bal.hide()', '    blok.remove()')).toBe(true);
      expect(opruimen('if score > 3:', '    muntje.remove()')).toBe(false);
      expect(opruimen('if level == 2:', '    bal.hide()', 'muntje.remove()')).toBe(false);
      expect(opruimen('muntje.remove()')).toBe(false);
      expect(
        opruimen('for kogel in kogels:', '    if kogel.y > 300:', '        kogel.remove()'),
      ).toBe(false);
      // Na de functie, dus er niet in.
      expect(opruimen('def volgende_level():', '    pass', '', 'muntje.remove()')).toBe(false);
    });

    it('herkent instellingen per level onder elke naam', () => {
      const instellingen = (code: string) => gebruikt(code).includes('play-level-instellingen');
      // Het eerste voorbeeld van 9.1.
      expect(instellingen('snelheden = [100, 200]\nbal.physics.x_speed = snelheden[level]')).toBe(
        true,
      );
      expect(instellingen('straal = stralen[huidig_level - 1]')).toBe(true);
      expect(instellingen('LEVELS = [{"snelheid": 1}]')).toBe(true);
      expect(instellingen('bal = ballen[teller]\nlevel = 1')).toBe(false);
    });

    it('herkent gewone schrijfwijzen van pygame, een import en een if', () => {
      const spel = 'scherm = pg.display.set_mode((400, 300))\nwhile True:\n    pg.display.flip()';
      expect(gebruikt(`import pygame as pg\n${spel}`)).toContain('pygame-spel');
      expect(voorstel(`import pygame as pg\n${spel}`, '2')).toBe('basis');
      expect(gebruikt('import pymunk as pm\nruimte = pm.Space()')).toContain('pymunk');
      for (const regel of ['import play, random', 'import pygame as pg, random', 'import random'])
        expect(gebruikt(regel), regel).toContain('py-import-extra');
      for (const regel of [
        'import play, pygame',
        'import pygame as pg',
        'from play import new_box',
      ])
        expect(gebruikt(regel), regel).not.toContain('py-import-extra');
      expect(gebruikt('for naam, punten in scores.items():\n    pass')).toContain('py-for');
      expect(gebruikt('if(score > 3):\n    pass')).toContain('py-if');
      expect(gebruikt('print("wat als if x: y")')).not.toContain('py-if');
    });

    it('herkent aanpassen met +=, en de twee vragen van de cheatsheet', () => {
      for (const regel of ['bal.x += 10', 'bal.y -= 1', 'ballen[0].radius = 3', 'rect.x = 5'])
        expect(gebruikt(regel), regel).toContain('play-vorm-aanpassen');
      for (const regel of ['if bal.x == 10:', 'if bal.x <= 10:'])
        expect(gebruikt(regel), regel).not.toContain('play-vorm-aanpassen');
      expect(gebruikt('if play.key_is_pressed("up"):')).toContain('play-key');
      expect(gebruikt('if bal.is_touching(batje):')).toContain('play-touching');
    });

    it('wijst de regel aan waar het staat, niet de lege regel ervoor', () => {
      // `^\\s*def` begon al bij de lege regels boven de functie: de docent
      // kwam na een klik op een concept dan te hoog in de code uit.
      const rapport = analyze(
        bestanden({ 'main.py': 'import play\n\n\n\ndef stap():\n    pass\n' }),
        playConfig,
      );
      const functie = rapport.concepts.find((c) => c.id === 'py-functie');
      expect(functie?.plekken).toEqual([{ bestand: 'main.py', regel: 5 }]);
    });

    it('loopt niet vast op een lang bestand', () => {
      // Een patroon dat dezelfde regel op twee manieren kan lezen, bevriest de
      // pagina (issue 298). De laatste regel is code die niet past.
      const code = [
        'def volgende_level():',
        ...new Array(3000).fill(`    # ${'niets '.repeat(60)}`),
        'for vorm in vormen:',
        ...new Array(3000).fill('    vorm.hide()'),
        ...new Array(500).fill('for vorm in vormen:\n    \n\n    vorm.hide()'),
        ...new Array(500).fill(`if ${'level '.repeat(60)}`),
        ...new Array(500).fill(`    ${'level '.repeat(60)}`),
        `import ${'a, '.repeat(2000)}play`,
        'x = 1',
      ].join('\n');
      const start = performance.now();
      gebruikt(code);
      expect(performance.now() - start).toBeLessThan(2000);
    });

    it('belooft de leerling niet wat alleen de docent ziet', () => {
      // De leerlingweergave zoekt geen concepten: hij toont de aantallen
      // bestanden en de beelden.
      for (const pagina of ['spel-checken.mdx', 'docenten.mdx']) {
        const tekst = readFileSync(join(DOCS, '../src/pages', pagina), 'utf8');
        expect(tekst, pagina).not.toMatch(/zie(t|n)? welke onderdelen/);
      }
    });
  });

  it('een functie die play een waarde geeft (def toets(key)), telt niet als eigen parameter', () => {
    // Play leert geen eigen functie met parameters, alleen functies die bij
    // een gebeurtenis een waarde van play meekrijgen. Een rij "functie met
    // parameters" telde zo elk spel met pijltjestoetsen mee.
    expect(playConfig.concepts.map((c) => c.id)).not.toContain('py-parameters');
  });

  it('elk concept staat in de code van een les die de leerdoelen ervoor noemen', () => {
    // De leerdoelen noemen per concept de les waar je het leert. Klikken op
    // een vorm wees naar 4.2, maar when_clicked staat in 4.1; de dictionary
    // wees naar 9.1, maar herkende de lijst met dictionaries daar niet.
    const pad = (id: string) => {
      const [map, naam] = id.split('/');
      for (const bestand of readdirSync(join(DOCS, map)))
        if (bestand.replace(/^\d+_/, '').replace(/\.mdx?$/, '') === naam)
          return join(DOCS, map, bestand);
      return null;
    };
    // Alleen de hoofdtekst telt: een concept dat pas in een tip of oplossing
    // staat (de f-string in 3.1), leer je daar niet.
    const code = (tekst: string) =>
      [
        ...tekst
          .replace(/<details>[\s\S]*?<\/details>/g, '')
          .matchAll(/<PygbagRunner code=\{`([\s\S]*?)`\}/g),
        ...tekst
          .replace(/<details>[\s\S]*?<\/details>/g, '')
          .matchAll(/```python[^\n]*\n([\s\S]*?)```/g),
      ]
        .map((m) => m[1])
        .join('\n');
    // Een concept dat een les bewust in een opdracht laat ontdekken, met de
    // code pas in de oplossing.
    const IN_EEN_OPDRACHT: Record<string, string> = {
      'play-clicked': 'opdracht 4.1.c laat when_clicked in de cheatsheet opzoeken',
    };
    const fout: string[] = [];
    for (const c of leerdoelenJson.concepten) {
      if (IN_EEN_OPDRACHT[c.id]) continue;
      const detect = playConfig.concepts.find((x) => x.id === c.id)?.detect;
      if (detect?.type !== 'regex') continue;
      const lessen = (Array.isArray(c.les) ? c.les : [c.les]).filter((l) => !l.startsWith('site:'));
      const gevonden = lessen.some((l) => {
        const p = pad(l);
        return (
          p !== null &&
          new RegExp(detect.pattern.source, detect.pattern.flags).test(
            code(readFileSync(p, 'utf8')),
          )
        );
      });
      if (!gevonden) fout.push(`${c.id}: ${lessen.join(', ')}`);
    }
    expect(fout).toEqual([]);
  });

  it('telt de niveaus zonder te struikelen over een leeg project', () => {
    const leeg = computeLevelSummary(analyze(bestanden({}), playConfig), playConfig);
    expect(leeg).toBeTruthy();
  });

  it('herkent de bestandssoorten die een play-project oplevert', () => {
    expect(playConfig.classify('spel.py')).toBe('py');
    expect(playConfig.classify('database.json')).toBe('json');
    expect(playConfig.classify('platform.jpg')).toBe('image');
    expect(playConfig.classify('klik.mp3')).toBe('audio');
    expect(playConfig.classify('intro.mp4')).toBe('video');
    expect(playConfig.classify('leesmij.txt')).toBe('other');
  });

  it('biedt in accept precies de extensies aan die classify kent', () => {
    // Loopt dit uiteen, dan verschijnt een bestand uit een zip wel in het
    // overzicht terwijl je datzelfde bestand niet los kunt kiezen.
    for (const ext of ['.py', '.json', '.png', '.jpg', '.mp3', '.wav', '.ogg', '.mp4']) {
      expect(playConfig.accept, ext).toContain(ext);
    }
  });
});
