// Een stuk code in main.py zetten, zoals een les het laat doen: "vervang je
// /zoek door", "zet deze import bovenaan", "verander de regel met FastAPI(…)".
// Een link onder een script in Veiligheid heeft main.py nodig zoals de
// leerling hem op dat moment heeft: de stand van de les ervoor, met wat de les
// tot het script liet veranderen. De stand na de les had de reparatie al
// (escape in /zoek), en dan zag de leerling de zwakheid nooit.

interface Deel {
  sleutel: string;
  regels: string[];
  isImport: boolean;
}

const diepte = (regel: string) => {
  let d = 0;
  for (const t of regel.replace(/#.*$/, '').replace(/(["'])(?:\\.|(?!\1).)*\1/g, '')) {
    if ('([{'.includes(t)) d++;
    else if (')]}'.includes(t)) d--;
  }
  return d;
};

function sleutelVan(regels: string[]): { sleutel: string; isImport: boolean } {
  const kop = regels.find((r) => !r.startsWith('@')) ?? regels[0];
  const def = /^(?:async\s+)?(?:def|class)\s+(\w+)/.exec(kop);
  if (def) return { sleutel: `def ${def[1]}`, isImport: false };
  const van = /^from\s+([\w.]+)\s+import\b/.exec(kop);
  if (van) return { sleutel: `from ${van[1]}`, isImport: true };
  if (/^import\s/.test(kop)) return { sleutel: kop.trim(), isImport: true };
  const toewijzing = /^(\w+)\s*(?::[^=]+)?=/.exec(kop);
  if (toewijzing) return { sleutel: `= ${toewijzing[1]}`, isImport: false };
  return { sleutel: `regel ${kop.trim()}`, isImport: false };
}

/** De delen op het hoogste niveau: een functie met zijn decorators, een import, een toewijzing. */
export function delen(code: string): Deel[] {
  const uit: Deel[] = [];
  let huidig: string[] = [];
  let d = 0;
  const sluit = () => {
    while (huidig.length && huidig[huidig.length - 1].trim() === '') huidig.pop();
    if (huidig.length) uit.push({ regels: huidig, ...sleutelVan(huidig) });
    huidig = [];
  };
  for (const regel of code.replace(/\n$/, '').split('\n')) {
    const bovenaan = regel !== '' && !/^\s/.test(regel) && !/^[)\]}]/.test(regel);
    const naDecorator = huidig.length > 0 && huidig[huidig.length - 1].startsWith('@');
    if (bovenaan && d === 0 && !naDecorator) sluit();
    if (huidig.length || regel.trim() !== '') huidig.push(regel);
    d += diepte(regel);
  }
  sluit();
  return uit;
}

/**
 * main.py met het stuk erin. Een functie of toewijzing met dezelfde naam
 * wordt vervangen, een import van dezelfde module ook; wat nieuw is, komt
 * achteraan (een import na de laatste import). Een stuk dat ingesprongen
 * begint (een regel uit een functie), verandert niets.
 */
export function voegIn(main: string, stuk: string): string {
  const eerste = stuk.split('\n').find((r) => r.trim() !== '') ?? '';
  if (/^\s/.test(eerste)) return main;
  const hoofd = delen(main);
  for (const deel of delen(stuk)) {
    const i = hoofd.findIndex((h) => h.sleutel === deel.sleutel);
    if (i >= 0) hoofd[i] = deel;
    else if (deel.isImport) {
      const laatste = hoofd.map((h) => h.isImport).lastIndexOf(true);
      hoofd.splice(laatste + 1, 0, deel);
    } else if (deel.sleutel.startsWith('def ')) hoofd.push(deel);
    else {
      // Een toewijzing of een regel als app.state.x = …: vóór de eerste functie,
      // want een decorator als @limiter.limit heeft hem al nodig.
      const eersteDef = hoofd.findIndex((h) => h.sleutel.startsWith('def '));
      hoofd.splice(eersteDef < 0 ? hoofd.length : eersteDef, 0, deel);
    }
  }
  // Imports onder elkaar, de rest met een lege regel ertussen, zoals in de lessen.
  let tekst = '';
  hoofd.forEach((h, i) => {
    if (i > 0) tekst += h.isImport && hoofd[i - 1].isImport ? '\n' : '\n\n';
    tekst += h.regels.join('\n');
  });
  return `${tekst}\n`;
}

/**
 * Of een los python-blok uit een les een stuk van main.py kan zijn: alleen
 * imports, toewijzingen, functies en regels als app.state.x = … of
 * app.mount(…). Een print of een lus (een voorbeeld, een script zonder naam)
 * is het niet: achteraan in main.py zou hij bij elke start draaien.
 */
export function isStukVanMain(code: string): boolean {
  const d = delen(code);
  if (d.length === 0) return false;
  return d.every(
    (x) =>
      x.isImport ||
      x.sleutel.startsWith('def ') ||
      x.sleutel.startsWith('= ') ||
      /^regel app\.\w/.test(x.sleutel),
  );
}
