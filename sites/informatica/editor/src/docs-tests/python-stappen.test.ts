import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

// De python-tutorial is een doe-tutorial: de leerling zit erbij met de
// Verkenner en PowerShell open. Voor de git-tutorials bewaakt meedoen.test.ts
// dat elke stap zegt wat je moet zien; die test scoopt op docs/git, dus deze
// tutorial viel er buiten en had nergens zo'n kopje. Sinds de PowerShell-route
// telt het hier net zo hard: "je ziet .venv" is de hele controle van stap 4.

const WORTEL = fileURLToPath(new URL('../../../../..', import.meta.url));
const PYTHON = fileURLToPath(new URL('../../docs/python', import.meta.url));
const FULLSTACK = fileURLToPath(new URL('../../../fullstack/docs', import.meta.url));

function stappen(): string[] {
  return readdirSync(PYTHON)
    .filter((f) => f.startsWith('stap-') && f.endsWith('.md'))
    .sort();
}

function tekst(bestand: string): string {
  return readFileSync(join(PYTHON, bestand), 'utf8');
}

/** Alle .md/.mdx onder een map, recursief. */
function lesbestanden(map: string): string[] {
  const uit: string[] = [];
  for (const item of readdirSync(map, { withFileTypes: true })) {
    if (item.isDirectory()) uit.push(...lesbestanden(join(map, item.name)));
    else if (/\.mdx?$/.test(item.name)) uit.push(join(map, item.name));
  }
  return uit;
}

describe('de stappen lopen op zonder gat', () => {
  it('is stap 1 tot en met 7, precies één bestand per nummer', () => {
    expect(stappen().map((f) => f.match(/^stap-(\d+)-/)?.[1])).toEqual([
      '1',
      '2',
      '3',
      '4',
      '5',
      '6',
      '7',
    ]);
  });

  it('bestandsnaam, sidebar_position en title noemen hetzelfde nummer', () => {
    // Docusaurus sorteert op sidebar_position, niet op bestandsnaam. Lopen die
    // uiteen, dan leest de leerling stap 5 na stap 3 en werkt het commando niet.
    const scheef: string[] = [];

    for (const bestand of stappen()) {
      const nummer = bestand.match(/^stap-(\d+)-/)?.[1];
      const inhoud = tekst(bestand);
      const positie = inhoud.match(/^sidebar_position:\s*(\d+)/m)?.[1];
      const titel = inhoud.match(/^title:\s*"?Stap (\d+)/m)?.[1];
      if (positie !== nummer || titel !== nummer) {
        scheef.push(`${bestand} — position ${positie}, title ${titel}`);
      }
    }

    expect(scheef).toEqual([]);
  });
});

describe('elke stap vertelt je wat je moet zien', () => {
  it('geen enkele stap laat je in het ongewisse', () => {
    const zonder = stappen().filter((f) => !/\n## Wat je nu ziet/.test(tekst(f)));

    expect(zonder).toEqual([]);
  });
});

describe('de stappen zijn uitvoerbaar zonder voorkennis van de interface', () => {
  it('noemt hoe je een terminal opent voordat er een commando in moet', () => {
    // "Typ dit in PowerShell" is nutteloos als je niet weet waar die zit.
    // Stap 2 legt het uit; de stappen daarna mogen ernaar linken.
    const fout = stappen().filter((bestand) => {
      const inhoud = tekst(bestand);
      if (!/```bash/.test(inhoud)) return false;
      return !(
        /adresbalk/.test(inhoud) ||
        /Openen in Terminal/.test(inhoud) ||
        /New Terminal/.test(inhoud) ||
        /stap-2-powershell/.test(inhoud)
      );
    });

    expect(fout).toEqual([]);
  });
});

describe('pip draait overal op dezelfde manier', () => {
  it('noemt pip als commando alleen als `python -m pip`', () => {
    // Kaal `pip` pakt op Windows soms de pip buiten de virtual environment, en
    // dan zegt Python later dat het het package niet kent. `python -m pip`
    // gebruikt gegarandeerd de Python die je net aanriep. De editor-cursus en
    // de fullstack-cursus mogen hierin niet uit elkaar lopen.
    const fout: string[] = [];

    for (const pad of [...lesbestanden(PYTHON), ...lesbestanden(FULLSTACK)]) {
      const regels = readFileSync(pad, 'utf8').split('\n');
      regels.forEach((regel, i) => {
        // Alleen pip als commando (`pip install`, `pip list`, …), niet het
        // woord pip in lopende tekst of in een kop.
        for (const m of regel.matchAll(/(?<![\w-])pip\s+(install|list|freeze|uninstall|show)\b/g)) {
          if (/python3? -m\s+$/.test(regel.slice(0, m.index))) continue;
          fout.push(`${relative(WORTEL, pad)}:${i + 1} — ${regel.trim()}`);
        }
      });
    }

    expect(fout).toEqual([]);
  });
});

describe('de uitleg staat op één plek', () => {
  // De fullstack-installatiepagina had de stappen overgeschreven: eerst de
  // Command Palette, later de PowerShell-route, en die twee kopieën liepen uit
  // elkaar zonder dat iemand het zag. De checklist zegt nu wat je moet zien en
  // wijst voor het hoe naar de editor-cursus.
  const installatie = readFileSync(
    join(FULLSTACK, 'FastAPI/eerste-server/installatie.mdx'),
    'utf8',
  );
  const blokken = installatie
    .split('<details>')
    .slice(1)
    .map((b) => b.split('</details>')[0]);

  it('vindt de vijf checks met hun hulpblok', () => {
    // De koppen heten naar wat je controleert ("3. Python"): als tabblad stond
    // er vijf keer Check.
    expect(installatie.match(/\n## \d\. /g)).toHaveLength(5);
    expect(blokken).toHaveLength(5);
  });

  it('elk hulpblok wijst naar de editor-cursus', () => {
    const zonder = blokken.filter((b) => !/\]\(site:editor\//.test(b));

    expect(zonder).toEqual([]);
  });

  it('geen hulpblok schrijft de stappen over', () => {
    // Een genummerde lijst in het hulpblok is de tweede kopie van de tutorial.
    const overgeschreven = blokken
      .map((b, i) => (/^\d+\. /m.test(b) ? `Check ${i + 1}` : ''))
      .filter(Boolean);

    expect(overgeschreven).toEqual([]);
  });
});

describe('de tutorial vangt op wat er misgaat', () => {
  // Foutgestuurd leren staat in het didactisch kader van de organisatie, en de
  // git-tutorials hebben er allemaal een pagina voor. Deze had de meldingen
  // verspreid over zeven stappen staan.
  const problemen = readFileSync(join(PYTHON, 'problemen.md'), 'utf8');

  it('noemt oorzaak en oplossing bij elk probleem', () => {
    const scheef: string[] = [];

    for (const sectie of problemen.split(/\n## /).slice(1)) {
      const kop = sectie.split('\n')[0];
      if (!sectie.includes('**Oorzaak:**') || !sectie.includes('**Oplossing:**')) {
        scheef.push(kop);
      }
    }

    expect(scheef).toEqual([]);
  });

  it('stuurt je bij elk probleem terug naar de stap zelf', () => {
    const zonder = problemen
      .split(/\n## /)
      .slice(1)
      .filter((sectie) => !/Meer uitleg: /.test(sectie))
      .map((sectie) => sectie.split('\n')[0]);

    expect(zonder).toEqual([]);
  });
});

describe('iedereen werkt met dezelfde Python', () => {
  // Op Python 3.15 liet FastAPI zich niet installeren: pip vond voor de
  // nieuwe Python nog geen kant-en-klaar pydantic-core en wilde het met Rust
  // bouwen (issue #198). De tutorial zei alleen "begint met `Python 3`", dus
  // de Store-versie van die dag werd het. Wissel je VERSIE, dan wijzen deze
  // tests elke plek aan die mee moet.
  const VERSIE = '3.14';
  const installatie = readFileSync(
    join(FULLSTACK, 'FastAPI/eerste-server/installatie.mdx'),
    'utf8',
  );

  it('elke versiecontrole eist dezelfde versie', () => {
    const plekken: [string, string][] = [
      ['stap-3-installeren.md', tekst('stap-3-installeren.md')],
      ['andere-versie.md', tekst('andere-versie.md')],
      ['fullstack installatie.mdx', installatie],
    ];
    const scheef: string[] = [];

    for (const [naam, inhoud] of plekken) {
      const eisen = [...inhoud.matchAll(/begint (?:niet )?met `Python ([\d.]+)`/g)].map(
        (m) => m[1],
      );
      if (eisen.length === 0) scheef.push(`${naam} — eist geen versie`);
      for (const v of eisen) if (v !== VERSIE) scheef.push(`${naam} — eist ${v}`);
    }

    expect(scheef).toEqual([]);
  });

  it('de fullstack-checklist controleert de versie ook in de omgeving', () => {
    // Een .venv die met 3.15 gemaakt is, blijft 3.15, ook nadat de leerling
    // 3.14 installeerde. Check 3 ziet dat niet; check 4 moet het zien.
    const check4 = installatie.split('## 4. ')[1].split('## 5. ')[0];

    expect(check4).toContain('python --version');
    expect(check4).toContain(`\`Python ${VERSIE}\``);
  });

  it('zegt hoe je van versie wisselt en een omgeving opnieuw maakt', () => {
    const wissel = tekst('andere-versie.md');

    expect(wissel).toContain('Remove-Item -Recurse -Force .venv');
    expect(wissel).toContain('rm -rf .venv');
    expect(wissel).toContain(`python${VERSIE} -m venv .venv`);
    expect(wissel).toContain('python -m pip install -r requirements.txt');
    expect(wissel).toMatch(/\n## Wat je nu ziet/);
  });

  it('die uitleg begint met de vraag of je hem nodig hebt', () => {
    // De link Volgende onder stap 7 leidt naar deze pagina. Wie Python 3.14
    // had, las er eerst "ga verder bij De oude omgeving weggooien", en het
    // Mac-blok bovenaan begon met `rm -rf .venv`: een werkende omgeving ging
    // weg. De eerste sectie controleert de versie en zegt dat je bij 3.14
    // niets doet; elk commando dat .venv weggooit, komt pas na een controle.
    const wissel = tekst('andere-versie.md');
    const eerste = wissel.split(/\n## /)[1];

    expect(eerste).toMatch(/^Heb je deze pagina nodig\?/);
    expect(eerste).toContain('python --version');
    expect(eerste).toMatch(/`Python 3\.14`[^.]*hoef je hier niets te doen/);
    for (const weg of ['rm -rf .venv', 'Remove-Item -Recurse -Force .venv']) {
      const voor = wissel.slice(0, wissel.indexOf(weg));
      expect(voor, weg).toMatch(/python3? --version/);
    }
    const mac = wissel.match(/<summary>Op een Mac of Linux<\/summary>([\s\S]*?)<\/details>/)?.[1];
    // In de omgeving heet het commando ook op een Mac `python`.
    expect(mac?.indexOf('python --version')).toBeGreaterThan(-1);
    expect(mac?.indexOf('python --version')).toBeLessThan(mac?.indexOf('rm -rf .venv') ?? -1);
  });

  it('wijst bij een verkeerde versie naar die uitleg', () => {
    const naar = /\]\(site:editor\/python\/andere-versie[)#]/;
    const zonder = [
      ['stap-3-installeren.md', tekst('stap-3-installeren.md')],
      ['stap-4-venv.md', tekst('stap-4-venv.md')],
      ['problemen.md', tekst('problemen.md')],
      ['fullstack check 3', installatie.split('## 3. ')[1].split('## 4. ')[0]],
      ['fullstack check 4', installatie.split('## 4. ')[1].split('## 5. ')[0]],
    ]
      .filter(([, inhoud]) => !naar.test(inhoud))
      .map(([naam]) => naam);

    expect(zonder).toEqual([]);
  });
});

describe('op een Mac', () => {
  // Issue 295. Een Mac heeft geen `python`, en `python3` gaf op een verse Mac
  // een venster voor de ontwikkelaarstools, of een oudere Python dan 3.14.
  // Tot de omgeving bestaat, noemt de Mac-route daarom het versienummer;
  // in de omgeving heet het commando ook daar `python`.
  const VSCODE = fileURLToPath(new URL('../../docs/installatie-vscode', import.meta.url));
  const installatie = readFileSync(
    join(FULLSTACK, 'FastAPI/eerste-server/installatie.mdx'),
    'utf8',
  );
  const macBlok = (inhoud: string) =>
    inhoud.match(/<summary>Op een Mac( of Linux)?<\/summary>([\s\S]*?)<\/details>/)?.[2] ?? '';

  it('installeert Python 3.14 van python.org en controleert met het versienummer', () => {
    const mac = macBlok(tekst('stap-3-installeren.md'));
    expect(mac).toContain('python.org/downloads/macos');
    expect(mac).toContain('python3.14 --version');
    expect(mac).toMatch(/ontwikkelaarstools/);
  });

  it('maakt de omgeving met python3.14, en zegt waar Finder hem verstopt', () => {
    const mac = macBlok(tekst('stap-4-venv.md'));
    expect(mac).toContain('python3.14 -m venv .venv');
    expect(mac).toContain('Cmd+Shift+.');
  });

  it('noemt nergens python3 zonder versie als commando', () => {
    const fout: string[] = [];
    for (const pad of [
      ...lesbestanden(PYTHON),
      join(FULLSTACK, 'FastAPI/eerste-server/installatie.mdx'),
    ]) {
      readFileSync(pad, 'utf8')
        .split('\n')
        .forEach((regel, i) => {
          if (/`python3 /.test(regel) || /^python3 /.test(regel))
            fout.push(`${relative(WORTEL, pad)}:${i + 1} — ${regel.trim()}`);
        });
    }
    expect(fout).toEqual([]);
  });

  it('op Linux noemt de installatie het pakket voor de omgeving', () => {
    // Op Ubuntu en Debian (ook met deadsnakes) zit venv in een los pakket;
    // zonder liep stap 4 vast op "ensurepip is not available".
    const linux =
      tekst('stap-3-installeren.md').match(
        /<summary>Op Linux<\/summary>([\s\S]*?)<\/details>/,
      )?.[1] ?? '';
    expect(linux).toContain('python3.14-venv');
    expect(tekst('problemen.md')).toContain('## `ensurepip is not available`');
  });

  it('stuurt alleen een Mac naar Shell Command', () => {
    // Die opdracht bestaat alleen in VS Code voor macOS; op Linux zet het
    // pakket `code` zelf in het pad, en bash zegt het anders dan zsh.
    const stap5 = tekst('stap-5-vscode.md');
    const linux = stap5.match(/<summary>Op Linux<\/summary>([\s\S]*?)<\/details>/)?.[1] ?? '';
    expect(linux).not.toBe('');
    expect(linux).not.toContain('Shell Command');
    expect(linux).not.toContain('zsh');
    expect(macBlok(stap5)).toContain('Shell Command');
    // Een nieuwe Terminal via Cmd+spatie staat in je thuismap: `code .` opende
    // dan die map, zonder `.venv`.
    expect(macBlok(stap5)).toContain('`shell command`');
    expect(macBlok(stap5)).toMatch(/nieuwe Terminal vanuit je projectmap/);
    expect(stap5).not.toMatch(/<summary>Op een Mac of Linux<\/summary>[\s\S]*?Shell Command/);
  });

  it('zet het commando code aan bij de installatie van VS Code', () => {
    const mac = macBlok(readFileSync(join(VSCODE, 'stap-2-installatie.md'), 'utf8'));
    expect(mac).toContain("Shell Command: Install 'code' command in PATH");
  });

  it('heeft de meldingen van zsh op de pagina Er gaat iets mis', () => {
    const problemen = tekst('problemen.md');
    for (const melding of [
      'zsh: command not found: python`',
      'zsh: command not found: python3.14',
      'zsh: command not found: code',
      'zsh: no matches found: fastapi[standard]',
    ])
      expect(problemen, melding).toContain(`## \`${melding.replace(/`$/, '')}\``);
  });

  it('de fullstack-checklist zegt wat je op een Mac typt', () => {
    const check3 = installatie.split('## 3. ')[1].split('## 4. ')[0];
    expect(check3).toContain('python3.14 --version');
    const check2 = installatie.split('## 2. ')[1].split('## 3. ')[0];
    expect(check2).toContain('Nieuwe Terminal bij map');
    // Wie bij check 4 de omgeving nog moet maken, heeft op een Mac geen `python`.
    const check4 = installatie.split('## 4. ')[1].split('## 5. ')[0];
    expect(check4).toContain('python3.14 -m venv .venv');
  });
});
