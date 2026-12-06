// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { cleanup, fireEvent, render } from '@testing-library/react';
import type React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openBlok } from '../OpenBijHash';
import FoutMelding from './FoutMelding';
import SpelConsole from './SpelConsole';
import { kortConsole, samenvatting } from './foutmelding';
import { LEZEN, PAGINA, UITLEG, VEELGEMAAKT } from './foutuitleg';

vi.mock('@docusaurus/Link', () => ({
  default: ({ to, children, ...rest }: { to: string; children: React.ReactNode }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock('@docusaurus/router', () => ({ useLocation: () => ({ hash: '' }) }));

const SITE = join(process.cwd(), 'sites/informatica/play');
const lees = (pad: string) => readFileSync(join(SITE, pad), 'utf8');

let inBeeld: ReturnType<typeof vi.fn>;
beforeEach(() => {
  inBeeld = vi.fn();
  Element.prototype.scrollIntoView = inBeeld as unknown as Element['scrollIntoView'];
});
afterEach(cleanup);

const links = (el: Element) =>
  Array.from(el.querySelectorAll('a')).map((a) => [a.textContent, a.getAttribute('href')]);

// De opdrachtgever: bij een foutmelding ook links naar hoe je hem begrijpt en
// oplost, en de melding midden boven, alleen als er een fout is.
describe('de melding boven het veld', () => {
  it('is er niet zonder fout', () => {
    const { container } = render(<FoutMelding fout={null} />);
    expect(container.firstChild).toBeNull();
    expect(inBeeld).not.toHaveBeenCalled();
  });

  it('noemt de regel en de fout, en linkt naar de uitleg van die soort', () => {
    const fout = { tekst: "NameError: name 'scor' is not defined", soort: 'NameError', regel: 4 };
    const { container } = render(<FoutMelding fout={fout} />);
    const melding = container.querySelector('[role="alert"]') as HTMLElement;
    expect(melding.textContent).toContain("Fout in regel 4: NameError: name 'scor' is not defined");
    expect(links(melding)).toEqual([
      ['Wat betekent NameError?', `${PAGINA}#${UITLEG.NameError}`],
      ['Zo lees je een foutmelding', `${PAGINA}#${LEZEN}`],
    ]);
    // In een nieuw tabblad: het spel en de les blijven staan.
    for (const a of Array.from(melding.querySelectorAll('a')))
      expect(a.getAttribute('target')).toBe('_blank');
  });

  it('een soort zonder eigen uitleg linkt naar de fouten die vaak voorkomen', () => {
    const fout = {
      tekst: 'ZeroDivisionError: division by zero',
      soort: 'ZeroDivisionError',
      regel: 2,
    };
    const { container } = render(<FoutMelding fout={fout} />);
    expect(links(container)).toEqual([
      ['Fouten die vaak voorkomen', VEELGEMAAKT],
      ['Zo lees je een foutmelding', `${PAGINA}#${LEZEN}`],
    ]);
  });

  it('zonder regel in de code van de leerling zegt hij alleen de fout', () => {
    const fout = { tekst: 'KeyboardInterrupt', soort: 'KeyboardInterrupt', regel: null };
    const { container } = render(<FoutMelding fout={fout} />);
    expect(container.textContent).toContain('Er ging iets mis: KeyboardInterrupt');
    expect(container.textContent).not.toContain('regel');
  });

  // Op een telefoon staat het spel onder de code en vult het het scherm: de
  // melding stond dan erboven, buiten beeld. In Chromium nagespeeld op 390
  // bij 800.
  it('komt in beeld bij een fout, en opnieuw bij een andere fout', () => {
    const een = { tekst: 'NameError: a', soort: 'NameError', regel: 1 };
    const { rerender } = render(<FoutMelding fout={een} />);
    expect(inBeeld).toHaveBeenCalledTimes(1);
    expect(inBeeld).toHaveBeenLastCalledWith({ block: 'nearest' });
    rerender(<FoutMelding fout={{ ...een }} />);
    expect(inBeeld).toHaveBeenCalledTimes(1);
    rerender(<FoutMelding fout={{ tekst: 'TypeError: b', soort: 'TypeError', regel: 3 }} />);
    expect(inBeeld).toHaveBeenCalledTimes(2);
  });
});

describe('waar een melding op neerkomt', () => {
  const gevangen = JSON.parse(lees('src/components/CodeRunner/foutmelding.gevangen.json'));
  const van = (naam: string) => {
    const { tekst, code } = gevangen[naam];
    const regels = tekst.split('\n').map((r: string) => ({ text: `${r}\n`, isError: true }));
    return kortConsole(regels, code).laatste;
  };

  it('de soort, de fout en de regel in de code van de leerling', () => {
    expect(van('hoofdniveau')).toEqual({
      tekst: "NameError: name 'scor' is not defined",
      soort: 'NameError',
      regel: 4,
    });
    expect(van('syntax')).toEqual({
      tekst: "SyntaxError: '(' was never closed",
      soort: 'SyntaxError',
      regel: 3,
    });
    expect(van('lus')).toEqual({
      tekst: "NameError: name 'snelheid' is not defined",
      soort: 'NameError',
      regel: 7,
    });
    expect(van('start')?.soort).toBe('AttributeError');
  });

  it('bij een fout in een functie die een andere aanroept: de diepste regel', () => {
    expect(van('genest')).toMatchObject({ soort: 'NameError', regel: 6 });
  });

  it('een waarschuwing van play is geen fout: geen melding boven het veld', () => {
    expect(van('waarschuwing')).toBeNull();
    expect(van('await_')).toBeNull();
  });

  it('bij een fout tijdens het afhandelen van een andere telt de laatste', () => {
    const kort = [
      'Traceback (most recent call last):',
      '  File "<jouw_code>", line 3, in <module>',
      '    x = d["a"]',
      "KeyError: 'a'",
      '',
      'During handling of the above exception, another exception occurred:',
      '',
      'Traceback (most recent call last):',
      '  File "<jouw_code>", line 5, in <module>',
      '    print(onbekend)',
      "NameError: name 'onbekend' is not defined",
    ].join('\n');
    expect(samenvatting(kort)).toEqual({
      tekst: "NameError: name 'onbekend' is not defined",
      soort: 'NameError',
      regel: 5,
    });
  });

  it('gewone uitvoer na de fout haalt de melding niet weg', () => {
    const regels = [
      { text: 'Traceback (most recent call last):\n', isError: true },
      { text: '  File "<jouw_code>", line 1, in <module>\n', isError: true },
      { text: "NameError: name 'x' is not defined\n", isError: true },
      { text: 'hoi\n', isError: false },
    ];
    expect(kortConsole(regels, 'print(x)').laatste?.regel).toBe(1);
  });
});

// De links van de melding staan niet in de HTML van de build (de melding is
// er pas bij een fout), dus de linkcontrole van de build ziet ze niet.
describe('de uitleg waar de melding naar linkt', () => {
  const pagina = lees('src/pages/er_gaat_iets_mis.md');

  it('de pagina bestaat op dat adres, en de lijst met fouten ook', () => {
    expect(PAGINA).toBe('/er_gaat_iets_mis');
    expect(VEELGEMAAKT).toBe('/docs/veelgemaakte-fouten');
    expect(() => lees('docs/veelgemaakte-fouten.mdx')).not.toThrow();
  });

  it('elke soort heeft een uitklapblok met dat id, dat over die soort gaat', () => {
    for (const [soort, id] of Object.entries(UITLEG)) {
      const blok = new RegExp(`<details id="${id}">\\s*<summary>([^\\n]*)</summary>`).exec(pagina);
      expect(blok, `${soort}: geen <details id="${id}"> op de pagina`).not.toBeNull();
      // TabError deelt de uitleg van de inspringing.
      const naam = soort === 'TabError' ? 'IndentationError' : soort;
      expect(blok?.[1]).toContain(`<code>${naam}</code>`);
    }
    expect(pagina).toMatch(new RegExp(`<details id="${LEZEN}">`));
  });

  it('elke soort met een uitklapblok op de pagina staat in de lijst', () => {
    const opPagina = [...pagina.matchAll(/<summary>Een <code>(\w+)<\/code><\/summary>/g)].map(
      (m) => m[1],
    );
    expect(opPagina.length).toBeGreaterThan(5);
    for (const soort of opPagina) expect(Object.keys(UITLEG)).toContain(soort);
  });

  // Een browser schuift naar een blok dat dicht is, maar opent het niet.
  it('de pagina opent het blok waar het adres naar wijst', () => {
    expect(pagina).toContain("import OpenBijHash from '@site/src/components/OpenBijHash';");
    expect(pagina).toContain('<OpenBijHash />');

    document.body.innerHTML =
      '<details id="nameerror"><summary>Een NameError</summary><p>uitleg</p></details>' +
      '<details id="typeerror" open><summary>Een TypeError</summary></details>';
    const kliks: string[] = [];
    for (const s of Array.from(document.querySelectorAll('summary')))
      s.addEventListener('click', () => kliks.push(s.textContent ?? ''));
    expect(openBlok('nameerror', document)?.id).toBe('nameerror');
    expect(kliks).toEqual(['Een NameError']);
    // Een blok dat al open is, klapt niet dicht.
    expect(openBlok('typeerror', document)?.id).toBe('typeerror');
    expect(kliks).toEqual(['Een NameError']);
    expect(openBlok('bestaat-niet', document)).toBeNull();
    expect(openBlok('', document)).toBeNull();
    document.body.innerHTML = '';
  });
});

// Uit de review van de PR.
describe('de melding en de console houden zich aan het veld', () => {
  // De opmaak van de melding is die van het gedeelde onderdeel.
  const opmaak = readFileSync(
    join(process.cwd(), 'packages/shared/components/FoutMelding/styles.module.css'),
    'utf8',
  );
  const console_ = lees('src/components/CodeRunner/SpelConsole.module.css');

  // Op een telefoon schuift de melding in beeld. Zonder deze maat kwam hij
  // bovenaan het venster, achter de navbar en de rij tabbladen.
  it('de melding komt onder de navbar en de rij tabbladen uit', () => {
    expect(opmaak).toMatch(
      /\.melding \{[^}]*scroll-margin-top: calc\(var\(--ifm-navbar-height\) \+ 6\.5rem\);/,
    );
  });

  // Een fout met een hele lijst in zijn tekst maakte de melding hoger dan het
  // vak van het spel, en dan was het veld niet meer even hoog.
  it('de fout in de melding is hooguit twee regels, en het vak wordt niet negatief', () => {
    expect(opmaak).toMatch(/\.kop \{[^}]*-webkit-line-clamp: 2;/);
    expect(lees('src/components/PygbagRunner/index.jsx')).toMatch(
      /Math\.max\(0, spel - meldingHoogte\)/,
    );
  });

  // De console schuift bij een fout naar het begin van de melding. Met een
  // regel uitvoer erboven (of "Dit is de oplossing van de les") schoof de
  // knop Hele melding dan uit beeld.
  it('de knop Hele melding blijft bovenaan staan als de console schuift', () => {
    expect(console_).toMatch(/\.knop \{[^}]*position: sticky;\s*top: 0;/);
  });

  // Start het spel niet (Pyodide laadt niet), dan stopt het veld meteen weer.
  // Op een smal scherm was de console er alleen zolang het spel liep: de
  // reden stond nergens.
  it('op een smal scherm blijft een console met tekst staan zonder spel', () => {
    const veld = lees('src/components/PygbagRunner/styles.module.css');
    const smal = veld.slice(0, veld.indexOf('@media (min-width: 997px)'));
    expect(smal).toMatch(
      /\.inTab:not\(\.loopt\) \.consolePanel\[data-console-leeg\] \{\s*display: none;/,
    );
    expect(smal).not.toMatch(/\.inTab:not\(\.loopt\) \.consolePanel \{/);
    const leeg = render(<SpelConsole inhoud={kortConsole([])} />);
    expect(leeg.container.querySelector('[data-console-leeg]')).not.toBeNull();
    leeg.unmount();
    const vol = render(
      <SpelConsole inhoud={kortConsole([{ text: 'Pyodide laadt niet\n', isError: true }])} />,
    );
    expect(vol.container.querySelector('[data-console-leeg]')).toBeNull();
  });

  it('een nieuwe run begint met de korte melding, ook als de oplossing speelt', () => {
    const fout = [
      { text: 'Traceback (most recent call last):\n', isError: true },
      {
        text: '  File "/lib/python313.zip/_pyodide/_base.py", line 597, in eval_code_async\n',
        isError: true,
      },
      { text: '  File "<jouw_code>", line 1, in <module>\n', isError: true },
      { text: "NameError: name 'scor' is not defined\n", isError: true },
    ];
    const { container, rerender } = render(
      <SpelConsole inhoud={kortConsole(fout, 'print(scor)')} />,
    );
    const knop = () => container.querySelector('button') as HTMLButtonElement;
    fireEvent.click(knop());
    expect(knop().textContent).toBe('Korte melding');
    // De oplossing speelt: de console begint met één regel, niet leeg.
    const oplossing = [{ text: 'Dit is de oplossing van de les\n', isError: false }];
    rerender(<SpelConsole inhoud={kortConsole(oplossing)} />);
    rerender(<SpelConsole inhoud={kortConsole([...oplossing, ...fout], 'print(scor)')} />);
    expect(knop().textContent).toBe('Hele melding');
    expect(container.textContent).not.toContain('_pyodide');
  });
});

describe('de losse speeltuin', () => {
  const bron = lees('src/pages/speeltuin.tsx');

  // De console stond onder het spel, en alleen zolang het spel liep. Een fout
  // bij het laden stopt het spel: de melding verdween dan samen met het
  // spel. Hij staat nu onder de editor, en altijd.
  it('de console staat onder de editor, ook als er geen spel loopt', () => {
    const editor = bron.slice(
      bron.indexOf('className={styles.editorPanel}'),
      bron.indexOf('className={styles.outputPanel}'),
    );
    expect(editor).toContain('<CodeEditor');
    expect(editor).toContain('<SpelConsole');
    expect(editor.indexOf('<SpelConsole')).toBeGreaterThan(editor.indexOf('<CodeEditor'));
    expect(editor).not.toContain('isRunning');
    const spel = bron.slice(bron.indexOf('className={styles.outputPanel}'));
    expect(spel).not.toContain('<SpelConsole');
  });

  // De console staat er altijd. Na een voorbeeld, Reset, een bewaard
  // programma of de andere bibliotheek stond "Fout in regel 7" boven code
  // die die regel niet heeft.
  it('andere code in de editor haalt de melding van de vorige run weg', () => {
    const wis =
      /const nieuweCode = useCallback\(\(\) => \{\s*handleStop\(\);\s*setConsoleLines\(\[\]\);/;
    expect(bron).toMatch(wis);
    expect(bron.match(/nieuweCode\(\);/g)?.length).toBe(4);
    // Stop zelf laat de melding staan: de code is dezelfde.
    expect(bron.match(/handleStop\(\);/g)?.length).toBe(1);
  });

  it('de melding staat boven de code en het spel', () => {
    const melding = bron.indexOf('<FoutMelding fout={consoleKort.laatste} />');
    expect(melding).toBeGreaterThan(-1);
    expect(melding).toBeLessThan(bron.indexOf('className={styles.splitView}'));
  });
});
