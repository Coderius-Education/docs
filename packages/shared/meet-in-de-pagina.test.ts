// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  binnenHetScherm,
  dubbeleIdsOpPagina,
  maatVanScherm,
  maatZonderTabs,
  overDeRand,
  regelsTabrij,
  staatStil,
} from '../../scripts/meet/in-de-pagina.mjs';

// Wat het meetscript in de pagina uitrekent. jsdom heeft geen maten: een
// element krijgt ze hier uit `data-maat="links boven breed hoog"`, en de rest
// uit `data-<eigenschap>`. Of Chromium die maten zo geeft, ziet alleen het
// meetscript zelf.

/** Zoals Playwright het doet: de functie als tekst, los van dit bestand. */
const inDePagina = <A, R>(functie: (arg: A) => R, arg: A): R =>
  new Function(`return (${functie.toString()})`)()(arg);

const SCHERM = 720;
beforeEach(() => {
  vi.stubGlobal('CSS', { escape: (s: string) => s });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    const [x, y, b, h] = (this.getAttribute('data-maat') ?? '0 0 0 0').split(' ').map(Number);
    return new DOMRect(x, y, b, h);
  });
  vi.spyOn(Element.prototype, 'getClientRects').mockImplementation(function (this: Element) {
    const teZien = this.hasAttribute('data-maat') && !this.closest('[hidden]');
    return (teZien ? [this.getBoundingClientRect()] : []) as unknown as DOMRectList;
  });
  for (const naam of ['clientHeight', 'clientWidth', 'scrollHeight', 'scrollWidth'] as const)
    vi.spyOn(Element.prototype, naam, 'get').mockImplementation(function (this: Element) {
      if (this === document.documentElement) return naam.endsWith('Width') ? 1280 : SCHERM;
      return Number(this.getAttribute(`data-${naam.toLowerCase()}`) ?? 0);
    });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  document.body.innerHTML = '';
});

const les = (paneel: string, naast = '') => {
  document.body.innerHTML = `<div id="tab-a"><i data-werkvorm="uitleg"></i></div>
    <div data-les-tabs><section data-les-tab="a" data-maat="300 100 600 560">${paneel}</section>${naast}</div>`;
};
const maat = () => inDePagina(maatVanScherm, ['a', binnenHetScherm.toString()] as [string, string]);
const binnen = (html: string) => {
  document.body.innerHTML = `<main>${html}</main>`;
  return inDePagina(binnenHetScherm, document.querySelector('main') as HTMLElement);
};

describe('hoe ver een scherm over de rand gaat', () => {
  it('telt tot de onderkant van het paneel', () => {
    les('<p>tekst</p>');
    expect(inDePagina(overDeRand, 'a')).toBe(660 - SCHERM);
    expect(maat()).toMatchObject({ over: 660 - SCHERM, werkvorm: 'uitleg', naast: false });
  });

  it('of die van het veld ernaast, als dat lager komt', () => {
    les('', '<div data-les-naast data-maat="900 100 400 640"></div>');
    expect(inDePagina(overDeRand, 'a')).toBe(20);
    expect(maat()).toMatchObject({ over: 20, naast: true });
    // Onder de tekst (een smal scherm) hoort hij bij de rest van de pagina.
    les('', '<div data-les-naast data-maat="300 700 600 300"></div>');
    expect(inDePagina(overDeRand, 'a')).toBe(660 - SCHERM);
  });

  it('de inhoud is het paneel zonder de rij stappen en de rij Vorige en Volgende', () => {
    les(`<div data-les-stappen><div role="tablist" data-maat="0 0 600 40" style="margin:0 0 10px">
        <button data-stap="1" data-maat="0 0 9 9"></button><button data-stap="2" data-maat="0 40 9 9"></button>
      </div></div>
      <div data-les-verder data-maat="0 0 600 30" style="margin:20px 0 0"></div>`);
    expect(maat()).toMatchObject({ inhoud: 560 - 50 - 50, stapregels: 2 });
  });

  it('meldt de link naar de volgende les naast een knop Volgende', () => {
    les('<div data-les-verder><button data-les-volgende data-maat="0 0 9 9"></button></div>');
    const link = document.createElement('a');
    link.className = 'pagination-nav__link--next';
    document.body.append(link);
    for (const [plek, inBeeld] of [
      ['0 700 90 30', true],
      ['0 900 90 30', false],
    ] as const) {
      link.setAttribute('data-maat', plek);
      expect(maat().volgendeLes, plek).toBe(inBeeld);
    }
  });

  it('een pagina zonder tabbladen is één scherm', () => {
    document.body.innerHTML = '<div class="theme-doc-markdown" data-maat="0 100 600 700"></div>';
    expect(inDePagina(maatZonderTabs, binnenHetScherm.toString())).toMatchObject({
      over: 80,
      zijwaarts: 0,
      afgesneden: 0,
    });
  });
});

describe('wat "past" niet ziet', () => {
  const pre = (extra: string, regels = '', klasse = 'language-python') =>
    `<pre class="${klasse}" style="font-size:15px;line-height:20px" data-maat="0 0 500 200" ${extra}>${regels}</pre>`;
  const regel = (hoog: number) => `<div class="token-line" data-maat="0 0 500 ${hoog}">x</div>`;

  it('code die zijwaarts is afgesneden, met een paar pixels speling', () => {
    expect(binnen(pre('data-scrollwidth="530" data-clientwidth="500"')).afgesneden).toBe(30);
    expect(binnen(pre('data-scrollwidth="505" data-clientwidth="500"')).afgesneden).toBe(0);
  });

  it('een regel die afbreekt; in uitvoer van de terminal mag dat', () => {
    expect(binnen(pre('', regel(20) + regel(40)))).toMatchObject({
      afgebroken: 1,
      afgebrokenCode: 1,
    });
    expect(binnen(pre('', regel(40), 'language-text'))).toMatchObject({
      afgebroken: 1,
      afgebrokenCode: 0,
    });
  });

  it('een programma dat in zijn vak schuift, en hoeveel ervan te zien is', () => {
    const vak = pre('data-scrollheight="400" data-clientheight="100"', regel(20).repeat(20));
    expect(binnen(vak).schuift).toEqual([{ regels: 20, zichtbaar: 5 }]);
  });

  it('niets in een uitklapblok dat dicht is', () => {
    const vak = pre('data-scrollwidth="900" data-clientwidth="500"');
    expect(binnen(`<details>${vak}</details>`).afgesneden).toBe(0);
    expect(binnen(`<details open>${vak}</details>`).afgesneden).toBe(400);
  });

  it('een plaatje onder een derde van zijn grootte, en of het te vergroten is', () => {
    const img = (breed: number, extra = '') => `<img data-maat="0 0 1 1" data-clientwidth="${breed}"
        data-clientheight="${breed}" ${extra}>`;
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(900);
    vi.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockReturnValue(900);
    expect(binnen(img(200) + img(200, 'data-vergroot') + img(400))).toMatchObject({
      klein: 2,
      kleinZonderVergroting: 1,
    });
    expect(binnen(`<button>${img(100)}</button>`).klein).toBe(0);
  });

  it('hoeveel regels een Python-editor laat zien, zonder de editor die alleen-lezen is', () => {
    const veld = (extra = '') =>
      `<textarea placeholder="Schrijf hier je Python" style="line-height:20px" data-maat="0 0 9 9"
        data-clientheight="88" ${extra}>${'x\n'.repeat(11)}x</textarea>`;
    expect(binnen(veld() + veld('readonly')).editors).toEqual([{ regels: 12, zichtbaar: 3 }]);
  });
});

describe('de pagina als geheel', () => {
  it('noemt een dubbele id een keer, en alleen in de tekst van de les', () => {
    document.body.innerHTML = `<i id="menu"></i><i id="menu"></i><div class="theme-doc-markdown">
      <h3 id="uitleg"></h3><h3 id="uitleg"></h3><h3 id="uitleg"></h3><h3 id="een"></h3></div>`;
    expect(inDePagina(dubbeleIdsOpPagina, undefined as never)).toEqual(['uitleg']);
  });

  it('telt op hoeveel regels de rij tabbladen staat', () => {
    document.body.innerHTML = [60, 60.3, 100]
      .map((y) => `<button data-tab="x" data-maat="0 ${y} 90 40"></button>`)
      .join('');
    expect(inDePagina(regelsTabrij, undefined as never)).toBe(2);
  });
});

describe('wachten tot een scherm stilstaat', () => {
  const wacht = async (tijdens: () => void, max = 400) => {
    Object.defineProperty(document, 'fonts', { configurable: true, value: { status: 'loaded' } });
    const begin = performance.now();
    const klaar = inDePagina(staatStil, ['a', 60, max, 1000, 300] as never) as Promise<void>;
    tijdens();
    await klaar;
    return performance.now() - begin;
  };

  it('wacht op iets dat nog verandert, maar niet voor altijd', async () => {
    les('<pre data-maat="0 0 100 10"></pre>');
    const pre = document.querySelector('pre') as HTMLElement;
    let hoog = 10;
    const groei = setInterval(() => pre.setAttribute('data-maat', `0 0 100 ${++hoog}`), 10);
    setTimeout(() => clearInterval(groei), 150);
    expect(await wacht(() => {}, 5000)).toBeGreaterThan(200);
    const altijd = setInterval(() => pre.setAttribute('data-maat', `0 0 100 ${++hoog}`), 10);
    const duur = await wacht(() => {}, 150);
    clearInterval(altijd);
    expect(duur).toBeGreaterThanOrEqual(150);
  });

  it('wacht langer op een onderdeel dat zelf zegt dat het laadt', async () => {
    les('<div data-status="laden" data-maat="0 0 9 9"></div>');
    expect(await wacht(() => {}, 100)).toBeGreaterThanOrEqual(290);
  });
});
