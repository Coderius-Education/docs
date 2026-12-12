import { describe, expect, it } from 'vitest';
import { inhoudNaarBytes } from './bestanden';
import { bestandenVan, haalBron } from './bron';

// Een startproject met een bron (de CS50-projecten van de IDE) haalt zijn
// bestanden pas op als de leerling hem kiest.

function server(bestanden: Record<string, string | Uint8Array>) {
  const gevraagd: string[] = [];
  const haal = async (adres: string) => {
    gevraagd.push(adres);
    const inhoud = bestanden[adres];
    return inhoud === undefined
      ? new Response('weg', { status: 404 })
      : new Response(inhoud as BodyInit);
  };
  return { gevraagd, haal };
}

describe('haalBron', () => {
  it('haalt elk pad onder de baseUrl, en houdt tekst als tekst', async () => {
    const { gevraagd, haal } = server({
      '/ide/cs50/pagerank/pagerank.py': 'import os\n',
      '/ide/cs50/pagerank/corpus0/1.html': '<a href="2.html">2</a>',
    });
    const bestanden = await haalBron(
      '/ide/',
      { map: 'cs50/pagerank', paden: ['pagerank.py', 'corpus0/1.html'] },
      haal,
    );
    expect(gevraagd).toEqual([
      '/ide/cs50/pagerank/pagerank.py',
      '/ide/cs50/pagerank/corpus0/1.html',
    ]);
    expect(bestanden).toEqual({
      'pagerank.py': 'import os\n',
      'corpus0/1.html': '<a href="2.html">2</a>',
    });
  });

  it('maakt van een lettertype een data:-URL met dezelfde bytes', async () => {
    const bytes = new Uint8Array([0, 1, 2, 250, 255]);
    const { haal } = server({ '/cs50/t/OpenSans-Regular.ttf': bytes });
    const { 'OpenSans-Regular.ttf': font } = await haalBron(
      '/',
      { map: 'cs50/t', paden: ['OpenSans-Regular.ttf'] },
      haal,
    );
    expect(font.startsWith('data:font/ttf;base64,')).toBe(true);
    expect([...inhoudNaarBytes(font)]).toEqual([...bytes]);
  });

  it('gooit als één bestand niet aankomt: geen half project', async () => {
    const { haal } = server({ '/cs50/s/shopping.py': 'x' });
    await expect(
      haalBron('/', { map: 'cs50/s', paden: ['shopping.py', 'shopping.csv'] }, haal),
    ).rejects.toThrow('shopping.csv: 404');
  });
});

describe('bestandenVan', () => {
  const basis = {
    id: 't',
    runnerId: 'python' as const,
    name: 'T',
    description: '',
    entry: 'main.py',
    files: {},
  };

  it('voegt de vaste bestanden en de opgehaalde samen', async () => {
    const { haal } = server({ '/cs50/s/main.py': 'print(1)\n' });
    const files = await bestandenVan(
      { ...basis, files: { 'leesmij.txt': 'hoi' }, bron: { map: 'cs50/s', paden: ['main.py'] } },
      '/',
      haal,
    );
    expect(files).toEqual({ 'leesmij.txt': 'hoi', 'main.py': 'print(1)\n' });
  });

  it('haalt niets op zonder bron', async () => {
    const { gevraagd, haal } = server({});
    await bestandenVan({ ...basis, files: { 'main.py': '' } }, '/', haal);
    expect(gevraagd).toEqual([]);
  });

  it('weigert een project zonder zijn startbestand', async () => {
    const { haal } = server({ '/cs50/s/hulp.py': '' });
    await expect(
      bestandenVan({ ...basis, bron: { map: 'cs50/s', paden: ['hulp.py'] } }, '/', haal),
    ).rejects.toThrow('main.py ontbreekt');
  });
});
