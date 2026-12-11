// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Paneel, { type Stand } from './Paneel';
import type { Antwoord, Api, Verzoek } from './verzoek';

// Het paneel API zoals een leerling het gebruikt: Uitvoeren, een endpoint
// kiezen, Verstuur, het antwoord lezen. De app is hier nagemaakt; de echte
// staat in fastapi-in-pyodide.test.ts.

afterEach(cleanup);

const API: Api = {
  naam: 'app',
  endpoints: [
    { methode: 'GET', pad: '/', titel: 'Root', parameters: [], body: null, bodySoort: null },
    {
      methode: 'GET',
      pad: '/boeken',
      titel: 'Alle Boeken',
      parameters: [
        { naam: 'gelezen', plek: 'query', verplicht: false, soort: 'bool', voorbeeld: 'true' },
      ],
      body: null,
      bodySoort: null,
    },
    {
      methode: 'POST',
      pad: '/boeken',
      titel: 'Nieuw Boek',
      parameters: [],
      body: '{\n  "titel": "tekst"\n}',
      bodySoort: 'json',
    },
    {
      methode: 'POST',
      pad: '/bericht',
      titel: 'Nieuw Bericht',
      parameters: [],
      body: 'naam=tekst\ntekst=tekst',
      bodySoort: 'formulier',
    },
    {
      methode: 'POST',
      pad: '/upload',
      titel: 'Upload',
      parameters: [],
      body: null,
      bodySoort: 'bestand',
    },
  ],
};

const json = (status: number, waarde: unknown, extra: [string, string][] = []): Antwoord => {
  const tekst = JSON.stringify(waarde);
  return {
    status,
    headers: [['content-type', 'application/json'], ...extra],
    ms: 2,
    bytes: tekst.length,
    tekst,
  };
};

function app(antwoorden: Record<string, Antwoord>) {
  const verzoeken: Verzoek[] = [];
  const stuur = vi.fn(async (v: Verzoek) => {
    verzoeken.push(v);
    return antwoorden[`${v.methode} ${v.pad}`] ?? json(404, { detail: 'Not Found' });
  });
  return { stuur, verzoeken };
}

const stand = (versie: number, api: Api | null = API, melding: string | null = null): Stand => ({
  versie,
  api,
  melding,
});

describe('het paneel API', () => {
  it('zegt vóór de eerste run wat de leerling doet', () => {
    render(<Paneel stand={undefined} stuur={vi.fn()} meld={vi.fn()} />);
    expect(screen.getByText(/Druk op Uitvoeren om je app te starten/)).toBeTruthy();
  });

  it('toont de melding als de app niet startte', () => {
    render(<Paneel stand={stand(1, null, 'Geen app gevonden.')} stuur={vi.fn()} meld={vi.fn()} />);
    expect(screen.getByText('Geen app gevonden.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Verstuur' })).toBeNull();
  });

  it('na de eerste run staat het eerste endpoint klaar en is zijn antwoord te zien', async () => {
    const { stuur, verzoeken } = app({ 'GET /': json(200, { bericht: 'Hallo' }) });
    render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('200 OK')).toBeTruthy());
    expect(verzoeken).toEqual([{ methode: 'GET', pad: '/' }]);
    expect(screen.getByText(/"bericht": "Hallo"/)).toBeTruthy();
    expect((screen.getByLabelText('Adres') as HTMLInputElement).value).toBe('/');
  });

  it('een app met een limiet krijgt na Uitvoeren niets vanzelf', async () => {
    // Het verzoek vanzelf telde mee voor @limiter.limit: de les beloofde
    // "Gelukt: 5 van de 20", de editor gaf 4.
    const { stuur, verzoeken } = app({ 'GET /': json(200, {}) });
    const { rerender } = render(
      <Paneel stand={stand(1, { ...API, beperkt: true })} stuur={stuur} meld={vi.fn()} />,
    );
    rerender(<Paneel stand={stand(2, { ...API, beperkt: true })} stuur={stuur} meld={vi.fn()} />);
    await new Promise((r) => setTimeout(r, 20));
    expect(verzoeken).toEqual([]);
    expect((screen.getByLabelText('Adres') as HTMLInputElement).value).toBe('/');
  });

  it('een app met een limiet houdt na Uitvoeren het adres waar je was', async () => {
    // Het paneel zette de balk terug op het eerste endpoint van de nieuwe app:
    // wie op /boeken stond, stond na een reparatie op /.
    const { stuur, verzoeken } = app({ 'GET /': json(200, {}), 'GET /boeken': json(200, []) });
    const eerst = { ...API, endpoints: [API.endpoints[1], API.endpoints[0]] };
    const { rerender } = render(<Paneel stand={stand(1, eerst)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(verzoeken).toHaveLength(1));
    expect(verzoeken[0].pad).toBe('/boeken');
    rerender(<Paneel stand={stand(2, { ...API, beperkt: true })} stuur={stuur} meld={vi.fn()} />);
    await new Promise((r) => setTimeout(r, 20));
    expect(verzoeken).toHaveLength(1);
    expect((screen.getByLabelText('Adres') as HTMLInputElement).value).toBe('/boeken');
  });

  it('een app zonder handleiding (openapi_url=None) toont zijn endpoints niet', async () => {
    // De les Handleiding uitzetten zegt dat er niets meer te vinden is; het
    // paneel liet de lijst gewoon staan.
    const { stuur } = app({ 'GET /': json(200, {}) });
    render(<Paneel stand={stand(1, { ...API, verborgen: true })} stuur={stuur} meld={vi.fn()} />);
    expect(screen.queryByRole('list', { name: 'Endpoints' })).toBeNull();
    expect(screen.getByText(/openapi_url=None/)).toBeTruthy();
    // Alleen de voorpagina staat klaar, zoals in een browser.
    await waitFor(() =>
      expect((screen.getByLabelText('Adres') as HTMLInputElement).value).toBe('/'),
    );
  });

  it('zonder lijst zegt het paneel niet dat je een endpoint kiest', async () => {
    // Doorloop als leerling (Handleiding uitzetten): onder "Typ zelf een adres"
    // stond nog "Kies een endpoint en druk op Verstuur".
    const zonderVoorpagina: Api = { ...API, endpoints: API.endpoints.slice(1), verborgen: true };
    render(<Paneel stand={stand(1, zonderVoorpagina)} stuur={vi.fn()} meld={vi.fn()} />);
    expect(screen.getByText('Typ een adres en druk op Verstuur.')).toBeTruthy();
    expect(screen.queryByText('Kies een endpoint en druk op Verstuur.')).toBeNull();
  });

  it('een endpoint kiezen vult de methode, het adres en de body', async () => {
    const { stuur } = app({ 'GET /': json(200, {}) });
    render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('200 OK')).toBeTruthy());

    fireEvent.click(screen.getByRole('button', { name: /POST\s*\/boeken/ }));
    expect(screen.getByLabelText('Methode').textContent).toBe('POST');
    expect((screen.getByLabelText('Body (JSON)') as HTMLTextAreaElement).value).toContain(
      '"titel"',
    );
    // Kiezen stuurt nog niets: dat doet Verstuur.
    expect(stuur).toHaveBeenCalledTimes(1);
  });

  it('Verstuur stuurt de body als JSON en toont de statuscode met zijn naam', async () => {
    const { stuur, verzoeken } = app({
      'GET /': json(200, {}),
      'POST /boeken': json(201, { nummer: 3 }),
    });
    render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('200 OK')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /POST\s*\/boeken/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Verstuur' }));
    await waitFor(() => expect(screen.getByText('201 Created')).toBeTruthy());
    expect(verzoeken[1]).toEqual({
      methode: 'POST',
      pad: '/boeken',
      headers: [['content-type', 'application/json']],
      body: '{\n  "titel": "tekst"\n}',
    });
  });

  it('een body die geen JSON is, gaat niet naar de app', async () => {
    const { stuur } = app({ 'GET /': json(200, {}) });
    render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('200 OK')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /POST\s*\/boeken/ }));
    fireEvent.change(screen.getByLabelText('Body (JSON)'), { target: { value: '{titel: x}' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verstuur' }));
    expect(screen.getByRole('alert').textContent).toMatch(/geen geldige JSON/);
    expect(stuur).toHaveBeenCalledTimes(1);
  });

  it('een endpoint met Form stuurt de velden zoals een formulier', async () => {
    const { stuur, verzoeken } = app({
      'GET /': json(200, {}),
      'POST /bericht': json(200, { ok: true }),
    });
    render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('200 OK')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /POST\s*\/bericht/ }));
    const veld = screen.getByLabelText('Body (formulier, een veld per regel)');
    fireEvent.change(veld, { target: { value: 'naam=Sam\ntekst=Hallo daar & tot ziens' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verstuur' }));
    await waitFor(() => expect(verzoeken.length).toBe(2));
    expect(verzoeken[1]).toEqual({
      methode: 'POST',
      pad: '/bericht',
      headers: [['content-type', 'application/x-www-form-urlencoded']],
      body: 'naam=Sam&tekst=Hallo+daar+%26+tot+ziens',
    });
  });

  it('een endpoint dat een bestand verwacht, zegt dat het paneel dat niet kan', async () => {
    const { stuur } = app({ 'GET /': json(200, {}) });
    render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('200 OK')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /POST\s*\/upload/ }));
    expect(screen.getByText(/Een bestand uploaden kan vanuit dit paneel niet/)).toBeTruthy();
    expect(screen.queryByLabelText(/^Body/)).toBeNull();
  });

  it('Zet erbij voegt een query-parameter aan het adres toe', async () => {
    const { stuur } = app({ 'GET /': json(200, {}) });
    render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('200 OK')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /GET\s*\/boeken/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Zet erbij' }));
    expect((screen.getByLabelText('Adres') as HTMLInputElement).value).toBe('/boeken?gelezen=true');
    // Hij staat er nu: de knop is weg.
    expect(screen.queryByRole('button', { name: 'Zet erbij' })).toBeNull();
  });

  it('een 404 krijgt een zin erbij', async () => {
    const { stuur } = app({});
    render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('404 Not Found')).toBeTruthy());
    expect(screen.getByText(/Op dit adres staat geen endpoint/)).toBeTruthy();
  });

  it('Verstuur laat een redirect zien, en Ga erheen volgt hem', async () => {
    const { stuur, verzoeken } = app({
      'GET /': json(200, {}),
      'GET /boeken/': json(307, null, [['location', 'http://localhost:8000/boeken']]),
      'GET /boeken': json(200, { 1: 'x' }),
    });
    render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('200 OK')).toBeTruthy());
    fireEvent.change(screen.getByLabelText('Adres'), { target: { value: '/boeken/' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verstuur' }));
    await waitFor(() => expect(screen.getByText('307 Temporary Redirect')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Ga erheen' }));
    await waitFor(() =>
      expect((screen.getByLabelText('Adres') as HTMLInputElement).value).toBe('/boeken'),
    );
    expect(verzoeken.at(-1)).toEqual({ methode: 'GET', pad: '/boeken' });
  });

  it('opnieuw uitvoeren herhaalt een GET, zoals een pagina herladen', async () => {
    const { stuur, verzoeken } = app({ 'GET /': json(200, { n: 1 }) });
    const { rerender } = render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(verzoeken.length).toBe(1));
    await waitFor(() => expect(screen.getByText('200 OK')).toBeTruthy());
    rerender(<Paneel stand={stand(2)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(verzoeken.length).toBe(2));
    expect(verzoeken[1]).toEqual({ methode: 'GET', pad: '/' });
  });

  it('opnieuw uitvoeren laat staan wat de leerling klaarzette, ook na een GET', async () => {
    // Eerste run toont GET /; de leerling kiest POST /boeken, vult de body
    // in, past zijn code aan en drukt op Uitvoeren. De balk sprong dan terug
    // naar GET / en de body was weg.
    const { stuur, verzoeken } = app({ 'GET /': json(200, {}) });
    const { rerender } = render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('200 OK')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /POST\s*\/boeken/ }));
    fireEvent.change(screen.getByLabelText('Body (JSON)'), {
      target: { value: '{"titel": "Mijn boek"}' },
    });
    rerender(<Paneel stand={stand(2)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(verzoeken.length).toBe(2));
    await waitFor(() => expect(screen.getByText('200 OK')).toBeTruthy());
    expect(screen.getByLabelText('Methode').textContent).toBe('POST');
    expect((screen.getByLabelText('Adres') as HTMLInputElement).value).toBe('/boeken');
    expect((screen.getByLabelText('Body (JSON)') as HTMLTextAreaElement).value).toBe(
      '{"titel": "Mijn boek"}',
    );
  });

  it('opnieuw uitvoeren laadt de pagina opnieuw, ook als de HTML gelijk bleef', async () => {
    // Een pagina die haar gegevens met fetch haalt, heeft na een wijziging in
    // het endpoint dezelfde HTML. Zonder nieuw iframe bleven de gegevens van
    // de vorige server staan.
    const html = '<h1>Boeken</h1>';
    const pagina: Antwoord = {
      status: 200,
      headers: [['content-type', 'text/html; charset=utf-8']],
      ms: 1,
      bytes: html.length,
      tekst: html,
    };
    const { stuur } = app({ 'GET /': pagina });
    const { rerender } = render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
    const eerste = await waitFor(() => screen.getByTitle('De pagina van je app'));
    rerender(<Paneel stand={stand(2)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByTitle('De pagina van je app')).not.toBe(eerste));
  });

  it('een parameter met vreemde tekens in zijn naam breekt het paneel niet', async () => {
    const vreemd: Api = {
      naam: 'app',
      endpoints: [
        {
          methode: 'GET',
          pad: '/zoek',
          titel: '',
          parameters: [
            { naam: 'a(b', plek: 'query', verplicht: false, soort: 'str', voorbeeld: 'x' },
          ],
          body: null,
          bodySoort: null,
        },
      ],
    };
    const { stuur } = app({ 'GET /zoek': json(200, {}) });
    render(<Paneel stand={stand(1, vreemd)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('200 OK')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Zet erbij' }));
    expect((screen.getByLabelText('Adres') as HTMLInputElement).value).toBe('/zoek?a(b=x');
    expect(screen.queryByRole('button', { name: 'Zet erbij' })).toBeNull();
  });

  it('opnieuw uitvoeren herhaalt een POST niet: het antwoord is van de vorige server', async () => {
    const { stuur, verzoeken } = app({
      'GET /': json(200, {}),
      'POST /boeken': json(201, { nummer: 3 }),
    });
    const { rerender } = render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('200 OK')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /POST\s*\/boeken/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Verstuur' }));
    await waitFor(() => expect(screen.getByText('201 Created')).toBeTruthy());
    rerender(<Paneel stand={stand(2)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.queryByText('201 Created')).toBeNull());
    expect(verzoeken.length).toBe(2);
    // Wat de leerling had ingevuld, staat er nog.
    expect(screen.getByLabelText('Methode').textContent).toBe('POST');
  });

  it('een HTML-antwoord is een pagina, met de stylesheet van de app erin', async () => {
    const html = '<link rel="stylesheet" href="/static/stijl.css"><h1>Boeken</h1>';
    const { stuur, verzoeken } = app({
      'GET /': {
        status: 200,
        headers: [['content-type', 'text/html; charset=utf-8']],
        ms: 1,
        bytes: html.length,
        tekst: html,
      },
      'GET /static/stijl.css': {
        status: 200,
        headers: [['content-type', 'text/css']],
        ms: 1,
        bytes: 5,
        tekst: 'h1{}',
      },
    });
    render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
    const iframe = (await waitFor(() =>
      screen.getByTitle('De pagina van je app'),
    )) as HTMLIFrameElement;
    expect(verzoeken.map((v) => v.pad)).toEqual(['/', '/static/stijl.css']);
    expect(iframe.getAttribute('srcdoc')).toContain('<style>h1{}</style>');
    // De pagina blijft van de editor af.
    expect(iframe.getAttribute('sandbox')).not.toContain('allow-same-origin');

    fireEvent.click(screen.getByRole('button', { name: 'Toon de HTML' }));
    expect(screen.getByText(/<h1>Boeken<\/h1>/)).toBeTruthy();
  });

  it('Headers toont de headers van het antwoord', async () => {
    const { stuur } = app({ 'GET /': json(200, {}, [['x-teller', '7']]) });
    render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('200 OK')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Headers' }));
    expect(screen.getByText('x-teller')).toBeTruthy();
    expect(screen.getByText('7')).toBeTruthy();
  });

  it('zegt dat een wijziging nog niet draait', async () => {
    // Na een wijziging zonder Uitvoeren gaf /nieuw een 404 met "Op dit adres
    // staat geen endpoint", en niets zei dat de oude versie nog draaide.
    const { stuur } = app({ 'GET /': json(200, {}) });
    const { rerender } = render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('200 OK')).toBeTruthy());
    expect(screen.queryByText(/Je code is veranderd/)).toBeNull();
    rerender(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} verouderd />);
    expect(screen.getByText(/Je code is veranderd\. Druk op Uitvoeren/)).toBeTruthy();
  });

  it('zegt bij welk verzoek het antwoord hoort als de balk iets anders toont', async () => {
    const { stuur } = app({ 'GET /': json(200, {}) });
    render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('200 OK')).toBeTruthy());
    expect(screen.queryByText(/Dit is het antwoord op/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /POST\s*\/boeken/ }));
    expect(screen.getByText(/Dit is het antwoord op/).textContent).toContain('GET /');
  });

  it('na een run met andere endpoints staat het eerste klaar, geen 404 van het oude adres', async () => {
    const { stuur, verzoeken } = app({
      'GET /': json(200, {}),
      'GET /boeken': json(200, {}),
      'GET /dieren': json(200, ['kat']),
    });
    const { rerender } = render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('200 OK')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /GET\s*\/boeken/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Verstuur' }));
    await waitFor(() => expect(verzoeken.length).toBe(2));
    const ander: Api = {
      naam: 'app',
      endpoints: [
        { methode: 'GET', pad: '/dieren', titel: '', parameters: [], body: null, bodySoort: null },
      ],
    };
    rerender(<Paneel stand={stand(2, ander)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(verzoeken.at(-1)).toEqual({ methode: 'GET', pad: '/dieren' }));
    expect((screen.getByLabelText('Adres') as HTMLInputElement).value).toBe('/dieren');
  });

  it('na een eerste run die mislukte, staat bij de run die lukt het eerste endpoint klaar', async () => {
    const { stuur, verzoeken } = app({ 'GET /': json(200, { ok: true }) });
    const { rerender } = render(
      <Paneel stand={stand(1, null, 'Je app is niet gestart.')} stuur={stuur} meld={vi.fn()} />,
    );
    rerender(<Paneel stand={stand(2)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('200 OK')).toBeTruthy());
    expect(verzoeken).toEqual([{ methode: 'GET', pad: '/' }]);
  });

  it('toont de databases van het project, met Gooi weg', async () => {
    // De bestandenlijst toont geen database, en Wachtwoorden laat de leerling
    // gebruikers.db weggooien.
    let lijst = ['gastenboek.db', 'gebruikers.db'];
    const databases = {
      lijst: vi.fn(async () => lijst),
      weg: vi.fn(async (naam: string) => {
        lijst = lijst.filter((n) => n !== naam);
      }),
    };
    const { stuur } = app({ 'GET /': json(200, {}) });
    render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} databases={databases} />);
    const vak = await screen.findByRole('region', { name: 'Databases' });
    expect(vak.textContent).toContain('gebruikers.db');
    const knoppen = screen.getAllByRole('button', { name: 'Gooi weg' });
    fireEvent.click(knoppen[1]);
    await waitFor(() => expect(databases.weg).toHaveBeenCalledWith('gebruikers.db'));
    await waitFor(() =>
      expect(screen.getByRole('region', { name: 'Databases' }).textContent).not.toContain(
        'gebruikers.db',
      ),
    );
  });

  it('ververst de databases na een script', async () => {
    // Doorloop als leerling: na een script zei de uitvoer "Weggooien kan
    // onderaan het paneel API", en daar stond niets.
    let namen: string[] = [];
    let gemeld = () => {};
    const databases = {
      lijst: async () => namen,
      weg: async () => {},
      luister: (f: () => void) => {
        gemeld = f;
        return () => {};
      },
    };
    const { stuur } = app({ 'GET /': json(200, {}) });
    render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} databases={databases} />);
    await waitFor(() => expect(stuur).toHaveBeenCalled());
    expect(screen.queryByRole('region', { name: 'Databases' })).toBeNull();
    namen = ['gastenboek.db'];
    act(() => gemeld());
    const vak = await screen.findByRole('region', { name: 'Databases' });
    expect(vak.textContent).toContain('gastenboek.db');
  });

  it('zonder databases staat er niets', async () => {
    const { stuur } = app({ 'GET /': json(200, {}) });
    render(
      <Paneel
        stand={stand(1)}
        stuur={stuur}
        meld={vi.fn()}
        databases={{ lijst: async () => [], weg: async () => {} }}
      />,
    );
    await waitFor(() => expect(stuur).toHaveBeenCalled());
    expect(screen.queryByRole('region', { name: 'Databases' })).toBeNull();
  });

  it('een adres dat geen endpoint is, is een GET, zoals in een adresbalk', async () => {
    // Doorloop als leerling: in een project dat met een POST begint, gaf
    // "open /static/formulier.html" een melding over JSON, en ging er niets.
    const { stuur, verzoeken } = app({ 'GET /static/formulier.html': json(200, {}) });
    render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(stuur).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: /POST\s*\/bericht/ }));
    fireEvent.change(screen.getByLabelText('Adres'), {
      target: { value: '/static/formulier.html' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Verstuur' }));
    await waitFor(() => expect(stuur).toHaveBeenCalledTimes(2));
    expect(verzoeken[1]).toMatchObject({ methode: 'GET', pad: '/static/formulier.html' });
    expect(screen.queryByRole('alert')).toBeNull();
    // Een methode die de leerling zelf in de lijst kiest, blijft: zo ziet hij een 405.
    Element.prototype.scrollIntoView ??= () => {};
    fireEvent.click(screen.getByRole('button', { name: /POST\s*\/boeken/ }));
    for (const m of ['GET', 'POST']) {
      fireEvent.click(screen.getByRole('combobox', { name: 'Methode' }));
      fireEvent.click(screen.getByRole('option', { name: m }));
    }
    fireEvent.change(screen.getByLabelText('Adres'), { target: { value: '/' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verstuur' }));
    await waitFor(() => expect(stuur).toHaveBeenCalledTimes(3));
    expect(verzoeken[2]).toMatchObject({ methode: 'POST', pad: '/' });
  });

  it('een getypt adres in een app die met een POST begint, is een GET', async () => {
    // Doorloop als leerling (Wie mag wat): na Uitvoeren stond POST /bericht
    // klaar, en "open /berichten" gaf een melding over JSON; "open /bericht in
    // je browser" een 422 waar de les 405 belooft.
    const metPost: Api = {
      naam: 'app',
      endpoints: API.endpoints.slice(3, 4).concat(API.endpoints[1]),
    };
    const { stuur, verzoeken } = app({
      'GET /boeken': json(200, {}),
      'GET /bericht': json(405, { detail: 'Method Not Allowed' }),
    });
    render(<Paneel stand={stand(1, metPost)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByLabelText('Adres')).toHaveProperty('value', '/bericht'));
    expect(stuur).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText('Adres'), { target: { value: '/boeken' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verstuur' }));
    await waitFor(() => expect(stuur).toHaveBeenCalledTimes(1));
    expect(verzoeken[0]).toMatchObject({ methode: 'GET', pad: '/boeken' });
    expect(screen.queryByRole('alert')).toBeNull();
    fireEvent.change(screen.getByLabelText('Adres'), { target: { value: '/bericht' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verstuur' }));
    await waitFor(() => expect(stuur).toHaveBeenCalledTimes(2));
    expect(verzoeken[1]).toMatchObject({ methode: 'GET', pad: '/bericht' });
  });

  it('een adres bij het endpoint dat klaarstaat, houdt zijn methode', async () => {
    // Review: wie in POST /bericht/{sleutel} de sleutel invulde, stuurde een
    // GET; en na een klik op een POST bleef een getypt /boeken een POST.
    const met: Api = {
      naam: 'app',
      endpoints: [
        {
          methode: 'DELETE',
          pad: '/bericht/{sleutel}',
          titel: 'Weg',
          parameters: [
            { naam: 'sleutel', plek: 'path', verplicht: true, soort: 'str', voorbeeld: 'tekst' },
          ],
          body: null,
          bodySoort: null,
        },
        API.endpoints[1],
        API.endpoints[3],
      ],
    };
    const { stuur, verzoeken } = app({
      'DELETE /bericht/17': json(200, {}),
      'GET /boeken': json(200, []),
    });
    render(<Paneel stand={stand(1, met)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() =>
      expect(screen.getByLabelText('Adres')).toHaveProperty('value', '/bericht/tekst'),
    );
    fireEvent.change(screen.getByLabelText('Adres'), { target: { value: '/bericht/17' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verstuur' }));
    await waitFor(() => expect(stuur).toHaveBeenCalledTimes(1));
    expect(verzoeken[0]).toMatchObject({ methode: 'DELETE', pad: '/bericht/17' });
    fireEvent.click(screen.getByRole('button', { name: /POST\s*\/bericht/ }));
    fireEvent.change(screen.getByLabelText('Adres'), { target: { value: '/boeken' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verstuur' }));
    await waitFor(() => expect(stuur).toHaveBeenCalledTimes(2));
    expect(verzoeken[1]).toMatchObject({ methode: 'GET', pad: '/boeken' });
  });

  it('wat na Uitvoeren klaarstaat, gaat zoals het staat', async () => {
    const metPost: Api = { naam: 'app', endpoints: API.endpoints.slice(3, 4) };
    const { stuur, verzoeken } = app({ 'POST /bericht': json(200, {}) });
    render(<Paneel stand={stand(1, metPost)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByLabelText('Adres')).toHaveProperty('value', '/bericht'));
    fireEvent.click(screen.getByRole('button', { name: 'Verstuur' }));
    await waitFor(() => expect(stuur).toHaveBeenCalledTimes(1));
    expect(verzoeken[0]).toMatchObject({ methode: 'POST', pad: '/bericht' });
  });

  it('een adres van een andere site gaat niet naar de app', async () => {
    const { stuur } = app({ 'GET /': json(200, {}) });
    render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('200 OK')).toBeTruthy());
    fireEvent.change(screen.getByLabelText('Adres'), { target: { value: 'www.google.nl' } });
    fireEvent.click(screen.getByRole('button', { name: 'Verstuur' }));
    expect(screen.getByRole('alert').textContent).toMatch(/bereikt alleen je eigen app/);
    expect(stuur).toHaveBeenCalledTimes(1);
  });

  it('een pad zonder schuine streep krijgt er een, en een zin erbij', async () => {
    // @app.get("hallo") gaf na Uitvoeren 200 en na een klik op het endpoint
    // 404: het eerste verzoek ging zonder streep naar de app.
    const zonder: Api = {
      naam: 'app',
      endpoints: [
        { methode: 'GET', pad: 'hallo', titel: '', parameters: [], body: null, bodySoort: null },
      ],
    };
    const { stuur, verzoeken } = app({});
    render(<Paneel stand={stand(1, zonder)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(verzoeken).toEqual([{ methode: 'GET', pad: '/hallo' }]));
    expect(screen.getByText(/Een pad begint met een schuine streep/)).toBeTruthy();
  });

  it('een GET in beeld die er niet meer is, gooit niet weg wat de leerling klaarzette', async () => {
    // GET / in beeld; de leerling zet POST /boeken met zijn body klaar,
    // hernoemt in zijn code / naar /hallo en voert uit. De balk werd GET
    // /hallo en de body was leeg, terwijl POST /boeken nog bestond.
    const { stuur } = app({ 'GET /': json(200, {}) });
    const { rerender } = render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('200 OK')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /POST\s*\/boeken/ }));
    fireEvent.change(screen.getByLabelText('Body (JSON)'), {
      target: { value: '{"titel": "Mijn boek"}' },
    });
    const hernoemd: Api = {
      naam: 'app',
      endpoints: [{ ...API.endpoints[0], pad: '/hallo' }, ...API.endpoints.slice(1)],
    };
    rerender(<Paneel stand={stand(2, hernoemd)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.queryByText('200 OK')).toBeNull());
    expect(screen.getByLabelText('Methode').textContent).toBe('POST');
    expect((screen.getByLabelText('Adres') as HTMLInputElement).value).toBe('/boeken');
    expect((screen.getByLabelText('Body (JSON)') as HTMLTextAreaElement).value).toBe(
      '{"titel": "Mijn boek"}',
    );
    expect(stuur).toHaveBeenCalledTimes(1);
  });

  it('een body die de leerling typte, overleeft Uitvoeren, ook zonder antwoord in beeld', async () => {
    // Het eerste endpoint is een POST: er gaat niets vanzelf, en er is dus
    // geen antwoord in beeld. De body sprong bij elke run terug naar het
    // voorbeeld, en een andere methode ook.
    const alleenPost: Api = { naam: 'app', endpoints: [API.endpoints[2], API.endpoints[0]] };
    const { stuur } = app({});
    const { rerender } = render(
      <Paneel stand={stand(1, alleenPost)} stuur={stuur} meld={vi.fn()} />,
    );
    fireEvent.change(screen.getByLabelText('Body (JSON)'), {
      target: { value: '{"titel": "Mijn eigen lange tekst"}' },
    });
    rerender(<Paneel stand={stand(2, alleenPost)} stuur={stuur} meld={vi.fn()} />);
    expect((screen.getByLabelText('Body (JSON)') as HTMLTextAreaElement).value).toBe(
      '{"titel": "Mijn eigen lange tekst"}',
    );
    expect(stuur).not.toHaveBeenCalled();
  });

  it('een ander project begint leeg, ook als het paneel blijft staan', async () => {
    // Twee FastAPI-projecten delen de runner en dus het paneel. Na de wissel
    // (de sessie is leeg: geen stand) en Uitvoeren in project B ging de GET
    // /boeken van project A naar de app van B: een 404 van een app die goed
    // draait.
    const { stuur, verzoeken } = app({ 'GET /': json(200, {}), 'GET /boeken': json(200, []) });
    const { rerender } = render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('200 OK')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /GET\s*\/boeken/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Verstuur' }));
    await waitFor(() => expect(verzoeken.length).toBe(2));

    rerender(<Paneel stand={undefined} stuur={stuur} meld={vi.fn()} />);
    expect(screen.getByText(/Druk op Uitvoeren om je app te starten/)).toBeTruthy();
    const projectB: Api = {
      naam: 'app',
      endpoints: [
        { methode: 'GET', pad: '/dieren', titel: '', parameters: [], body: null, bodySoort: null },
      ],
    };
    rerender(<Paneel stand={stand(2, projectB)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(verzoeken.length).toBe(3));
    expect(verzoeken[2]).toEqual({ methode: 'GET', pad: '/dieren' });
    expect((screen.getByLabelText('Adres') as HTMLInputElement).value).toBe('/dieren');
  });

  describe('berichten van de pagina', () => {
    const html = '<form action="https://www.google.com/search"><input name="q"></form>';
    const pagina: Antwoord = {
      status: 200,
      headers: [['content-type', 'text/html; charset=utf-8']],
      ms: 1,
      bytes: html.length,
      tekst: html,
    };
    /** Een bericht zoals het script in de pagina het stuurt. */
    const uitPagina = (iframe: HTMLIFrameElement, bericht: Record<string, unknown>) => {
      const token = /T = "([a-z0-9]+)"/.exec(iframe.getAttribute('srcdoc') ?? '')?.[1];
      window.dispatchEvent(
        new MessageEvent('message', {
          data: { source: 'coderius-fastapi', token, ...bericht },
          source: iframe.contentWindow,
        }),
      );
    };

    it('een formulier naar een andere site gaat niet naar de eigen app', async () => {
      // <form action="https://www.google.com/search"> stuurde GET /?q=kat
      // naar de app van de leerling, zonder melding.
      const { stuur, verzoeken } = app({ 'GET /': pagina });
      const meld = vi.fn();
      render(<Paneel stand={stand(1)} stuur={stuur} meld={meld} />);
      const iframe = (await waitFor(() =>
        screen.getByTitle('De pagina van je app'),
      )) as HTMLIFrameElement;
      uitPagina(iframe, {
        type: 'formulier',
        href: 'https://www.google.com/search',
        methode: 'GET',
        data: 'q=kat',
      });
      expect(verzoeken.length).toBe(1);
      expect(meld).toHaveBeenCalledWith({
        kind: 'system',
        text: 'Een formulier naar een andere site verstuurt hier niet: https://www.google.com/search\n',
      });
      // Een formulier zonder action gaat naar de pagina zelf.
      uitPagina(iframe, { type: 'formulier', href: '', methode: 'GET', data: 'q=kat' });
      await waitFor(() => expect(verzoeken.at(-1)).toEqual({ methode: 'GET', pad: '/?q=kat' }));
    });

    it('na een formulier in de pagina is de balk een adresbalk: het adres, en een GET', async () => {
      // Het formulier zette de balk op POST /groet. "Ga naar /groet" uit de
      // les gaf daarna 422 (het adres stond er al, en Verstuur stuurde de
      // POST opnieuw, zonder body), en een endpoint met alleen GET 405.
      const { stuur, verzoeken } = app({ 'GET /': pagina, 'POST /groet': pagina });
      render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
      const iframe = (await waitFor(() =>
        screen.getByTitle('De pagina van je app'),
      )) as HTMLIFrameElement;
      uitPagina(iframe, { type: 'formulier', href: '/groet', methode: 'POST', data: 'naam=Sam' });
      await waitFor(() => expect(verzoeken.at(-1)?.methode).toBe('POST'));
      await waitFor(() =>
        expect((screen.getByLabelText('Adres') as HTMLInputElement).value).toBe('/groet'),
      );
      expect(screen.getByLabelText('Methode').textContent).toBe('GET');
      // Van welk verzoek het antwoord in beeld is, staat erbij.
      expect(screen.getByText(/Dit is het antwoord op/).textContent).toContain('POST /groet');
      fireEvent.click(screen.getByRole('button', { name: 'Verstuur' }));
      await waitFor(() => expect(verzoeken.at(-1)).toEqual({ methode: 'GET', pad: '/groet' }));
    });

    it('na een formulier en Uitvoeren staat de pagina met het formulier er weer', async () => {
      // De gewoonste lus van de formulierlessen: versturen, de template
      // herstellen, Uitvoeren. Er stond POST /groet met een lege body en "Kies
      // een endpoint"; wie op Verstuur drukte, kreeg 422.
      const { stuur, verzoeken } = app({ 'GET /': pagina, 'POST /groet': pagina });
      const { rerender } = render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
      const iframe = (await waitFor(() =>
        screen.getByTitle('De pagina van je app'),
      )) as HTMLIFrameElement;
      uitPagina(iframe, { type: 'formulier', href: '/groet', methode: 'POST', data: 'naam=Sam' });
      await waitFor(() => expect(verzoeken.at(-1)?.methode).toBe('POST'));
      await waitFor(() =>
        expect((screen.getByLabelText('Adres') as HTMLInputElement).value).toBe('/groet'),
      );
      rerender(<Paneel stand={stand(2)} stuur={stuur} meld={vi.fn()} />);
      await waitFor(() => expect(verzoeken.at(-1)).toEqual({ methode: 'GET', pad: '/' }));
      await waitFor(() =>
        expect((screen.getByLabelText('Adres') as HTMLInputElement).value).toBe('/'),
      );
    });

    it('een bericht zonder adres breekt het paneel niet', async () => {
      const { stuur, verzoeken } = app({ 'GET /': pagina });
      render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
      const iframe = (await waitFor(() =>
        screen.getByTitle('De pagina van je app'),
      )) as HTMLIFrameElement;
      expect(() => uitPagina(iframe, { type: 'ga' })).not.toThrow();
      await waitFor(() => expect(verzoeken.length).toBe(2));
    });

    it('Headers en Toon de HTML laten de pagina staan', async () => {
      // Een nieuw iframe is een pagina die opnieuw laadt: wat de leerling in
      // een formulier had getypt, was na een blik op de headers weg.
      const { stuur } = app({ 'GET /': pagina });
      render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
      const iframe = await waitFor(() => screen.getByTitle('De pagina van je app'));
      fireEvent.click(screen.getByRole('button', { name: 'Headers' }));
      expect(screen.getByText('content-type')).toBeTruthy();
      expect(iframe.isConnected).toBe(true);
      expect(iframe.hidden).toBe(true);
      fireEvent.click(screen.getByRole('button', { name: 'Headers' }));
      fireEvent.click(screen.getByRole('button', { name: 'Toon de HTML' }));
      expect(iframe.hidden).toBe(true);
      fireEvent.click(screen.getByRole('button', { name: 'Toon de HTML' }));
      expect(screen.getByTitle('De pagina van je app')).toBe(iframe);
      expect(iframe.hidden).toBe(false);
    });
  });

  it('een cookie die de app zet, gaat bij het volgende verzoek mee', async () => {
    // Inloggen uit de cursus: POST /inloggen zet een cookie en stuurt door
    // naar /, en / leest de cookie. De cookie kwam nooit terug bij de app:
    // na het inloggen stond er "niet ingelogd".
    const verzoeken: Verzoek[] = [];
    const stuur = vi.fn(async (v: Verzoek) => {
      verzoeken.push(v);
      if (v.methode === 'POST') {
        return {
          status: 303,
          headers: [
            ['location', '/'],
            ['set-cookie', 'naam=Sam; Max-Age=2592000; Path=/'],
          ] as [string, string][],
          ms: 1,
          bytes: 0,
          tekst: '',
        };
      }
      return json(200, {
        ingelogd: v.headers?.some(([n, w]) => n === 'cookie' && w === 'naam=Sam') ?? false,
      });
    });
    const inloggen: Api = {
      naam: 'app',
      endpoints: [API.endpoints[0], { ...API.endpoints[3], pad: '/inloggen', body: 'naam=Sam' }],
    };
    render(<Paneel stand={stand(1, inloggen)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByText(/"ingelogd": false/)).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /POST\s*\/inloggen/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Verstuur' }));
    await waitFor(() => expect(screen.getByText('303 See Other')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: 'Ga erheen' }));
    await waitFor(() => expect(screen.getByText(/"ingelogd": true/)).toBeTruthy());
    expect(verzoeken.at(-1)?.headers).toEqual([['cookie', 'naam=Sam']]);
  });

  it('een schema dat niet lukte, is geen app zonder endpoints', () => {
    const zonder: Api = { naam: 'app', endpoints: [], zonderSchema: true };
    render(<Paneel stand={stand(1, zonder)} stuur={vi.fn()} meld={vi.fn()} />);
    expect(screen.getByText(/de lijst met endpoints kon niet gemaakt worden/)).toBeTruthy();
    expect(screen.queryByText(/heeft nog geen endpoints/)).toBeNull();
  });

  it('na een run die mislukte en de reparatie staat hetzelfde antwoord er weer', async () => {
    // Een tikfout in main.py: de app start niet. Na de reparatie stond er
    // "Kies een endpoint en druk op Verstuur", terwijl de leerling net naar
    // /boeken keek.
    const { stuur, verzoeken } = app({ 'GET /': json(200, {}), 'GET /boeken': json(200, [1]) });
    const { rerender } = render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('200 OK')).toBeTruthy());
    fireEvent.click(screen.getByRole('button', { name: /GET\s*\/boeken/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Verstuur' }));
    await waitFor(() => expect(verzoeken.length).toBe(2));
    rerender(
      <Paneel stand={stand(2, null, 'Je app is niet gestart.')} stuur={stuur} meld={vi.fn()} />,
    );
    expect(screen.getByText('Je app is niet gestart.')).toBeTruthy();
    rerender(<Paneel stand={stand(3)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(verzoeken.length).toBe(3));
    expect(verzoeken[2]).toEqual({ methode: 'GET', pad: '/boeken' });
    await waitFor(() => expect(screen.getByText('200 OK')).toBeTruthy());
  });

  it('een schermlezer hoort de status, niet de hele body', async () => {
    const { stuur } = app({ 'GET /': json(200, { bericht: 'Hallo' }) });
    render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByText('200 OK')).toBeTruthy());
    const live = screen.getAllByRole('status').map((el) => el.textContent);
    expect(live).toContain('Antwoord: 200 OK');
    expect(screen.getByLabelText('Antwoord').getAttribute('aria-live')).toBeNull();
  });

  it('zegt het als de app er niet meer is', async () => {
    const stuur = vi.fn(async () => null);
    render(<Paneel stand={stand(1)} stuur={stuur} meld={vi.fn()} />);
    await waitFor(() => expect(screen.getByRole('alert').textContent).toMatch(/draait niet/));
  });
});
