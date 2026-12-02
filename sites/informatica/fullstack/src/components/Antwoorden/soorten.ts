// Wat een endpoint kan teruggeven: de soorten antwoord die de cursus leert, in
// de volgorde waarin de lessen ze invoeren.
//
// Leerlingen liepen vast op het kernidee van de cursus: wat `@app.get` en
// `@app.post` zijn, en wat je terug kunt geven. Elke soort antwoord kwam in
// een eigen les binnen, zonder dat ergens stond welke er zijn en wanneer je
// welke kiest. Daarom staat de lijst hier op één plek: de tabel in een les
// (`<Antwoorden tot="template" />`) toont de soorten tot en met die les, met
// de nieuwe gemarkeerd, en Endpoints op een rij toont ze allemaal.
//
// Wat hier staat over wat de browser krijgt, is nagedraaid met TestClient
// (fastapi 0.165, starlette 1.10). antwoorden.test.ts eist dat elke soort in
// zijn les staat en dat de volgorde die van de sidebar is.

export type Soort = {
  /** De naam in `<Antwoorden tot="…" />`. */
  id: string;
  /**
   * Wat je in je endpoint schrijft, hooguit 50 tekens: de regel breekt niet
   * af, en een langere maakt de andere kolommen zo smal dat de tabel met zes
   * rijen niet meer op een scherm past (antwoorden.test.ts).
   */
  code: string;
  /** Wat er verder bij moet, als dat niet in de regel zelf staat. */
  erbij?: string;
  /** De naam uit de code waaraan een les deze soort herkent. */
  kenmerk: string;
  /** Wat de browser dan krijgt. */
  krijgt: string;
  /** Waar je deze soort voor kiest. */
  kies: string;
  /** Het doc-id van de les die hem uitlegt. */
  les: string;
  /** De titel van die les, voor de link in het overzicht. */
  titel: string;
  /**
   * De les die de tabel tot en met deze soort toont, als dat een andere is
   * dan `les`. Templates met Jinja2 heeft al acht stappen uitleg: met een
   * negende viel de uitleg uiteen in losse tabbladen, en die pasten niet meer
   * op één regel. De tabel staat daarom een les verder, waar een formulier met
   * een template antwoordt en de twee soorten verzoek erbij komen.
   */
  tabelIn?: string;
};

export const SOORTEN: Soort[] = [
  {
    id: 'json',
    code: 'return {"naam": "Sam"}',
    kenmerk: 'return {',
    krijgt: 'JSON: de gegevens als tekst',
    kies: 'gegevens zonder opmaak, of een snelle test van je endpoint',
    les: 'FastAPI/eerste-server/eerste_endpoint',
    titel: 'Je eerste endpoint',
  },
  {
    id: 'html',
    code: 'return "<h1>Hallo</h1>"',
    erbij: 'met response_class=HTMLResponse in de @app-regel',
    kenmerk: 'response_class=HTMLResponse',
    krijgt: 'een pagina, gemaakt van de HTML in je string',
    kies: 'een klein stuk HTML dat je in Python schrijft',
    les: 'FastAPI/paginas/html_tonen',
    titel: 'HTML tonen',
  },
  {
    id: 'bestand',
    code: 'return FileResponse("static/pages/home.html")',
    kenmerk: 'FileResponse(',
    krijgt: 'het bestand, precies zoals het op je schijf staat',
    kies: 'een hele pagina die voor iedereen hetzelfde is',
    les: 'FastAPI/paginas/html_bestanden',
    titel: 'HTML in bestanden',
  },
  {
    id: 'template',
    code: 'return templates.TemplateResponse(…)',
    kenmerk: 'templates.TemplateResponse(',
    krijgt: 'een pagina met de open plekken ingevuld door Python',
    kies: 'een pagina met een waarde uit Python of uit een formulier',
    les: 'FastAPI/formulieren/templates',
    titel: 'Templates met Jinja2',
    tabelIn: 'FastAPI/formulieren/post_met_templates',
  },
  {
    id: 'omleiding',
    code: 'return RedirectResponse(url="/", status_code=303)',
    kenmerk: 'RedirectResponse(',
    krijgt: 'geen pagina, maar de opdracht: ga naar dit adres',
    kies: 'de bezoeker doorsturen nadat je een formulier opsloeg',
    les: 'FastAPI/berichten-opslaan/redirect',
    titel: 'Doorsturen na opslaan (redirect)',
  },
  {
    id: 'fout',
    code: 'raise HTTPException(status_code=404, detail="…")',
    kenmerk: 'raise HTTPException(',
    krijgt: 'een statuscode met een melding, zoals 404',
    kies: 'zeggen dat wat de bezoeker vraagt niet bestaat of niet mag',
    les: 'FastAPI/berichten-tonen/niet-gevonden',
    titel: 'Een 404 sturen: als het item niet bestaat',
  },
];

/**
 * De soorten tot en met `tot`, in de volgorde van de lessen. Zonder `tot`
 * allemaal. Een onbekende naam is een fout: een tikfout in een les liet anders
 * stil de hele tabel zien, of niets.
 */
export function totEnMet(tot?: string): Soort[] {
  if (tot === undefined) return SOORTEN;
  const plek = SOORTEN.findIndex((s) => s.id === tot);
  if (plek === -1) {
    const namen = SOORTEN.map((s) => s.id).join(', ');
    throw new Error(`<Antwoorden tot="${tot}">: onbekende soort. Kies uit: ${namen}.`);
  }
  return SOORTEN.slice(0, plek + 1);
}
