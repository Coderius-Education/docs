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
  /** De eerste decorator van een functie: zo zijn een GET en een POST met dezelfde naam twee. */
  deco?: string;
}

/**
 * Per regel: hoe diep de haakjes open staan aan het begin, en of de regel in
 * een string over meer regels begint. Strings gaan eruit vóór commentaar: een
 * `#` in "color:#c00" is geen commentaar, en telde eerst de rest van het
 * bestand als één deel.
 */
function regelsMetStand(code: string): { regel: string; diepte: number; inString: boolean }[] {
  const uit: { regel: string; diepte: number; inString: boolean }[] = [];
  let d = 0;
  let drie: string | null = null;
  for (const regel of code.replace(/\n$/, '').split('\n')) {
    uit.push({ regel, diepte: d, inString: drie !== null });
    let i = 0;
    while (i < regel.length) {
      if (drie) {
        const eind = regel.indexOf(drie, i);
        if (eind < 0) break;
        i = eind + 3;
        drie = null;
        continue;
      }
      const t = regel[i];
      if (t === '#') break;
      if (t === '"' || t === "'") {
        if (regel.startsWith(t.repeat(3), i)) {
          drie = t.repeat(3);
          i += 3;
          continue;
        }
        i++;
        while (i < regel.length && regel[i] !== t) i += regel[i] === '\\' ? 2 : 1;
        i++;
        continue;
      }
      if ('([{'.includes(t)) d++;
      else if (')]}'.includes(t)) d--;
      i++;
    }
  }
  return uit;
}

const DEF = /^(?:async\s+)?(?:def|class)\s+(\w+)/;

function sleutelVan(regels: string[]): { sleutel: string; isImport: boolean; deco?: string } {
  // De kop van een functie is de regel met def, ook na een decorator over meer
  // regels: daar was de eerste regel zonder @ de regel ")", en had elke zo'n
  // functie dezelfde sleutel.
  const metDef = regels.find((r) => DEF.test(r));
  const kop =
    metDef ??
    regels.find((r) => !r.startsWith('@') && !r.startsWith('#') && /^[^\s)\]}]/.test(r)) ??
    regels[0];
  const def = DEF.exec(kop);
  if (def) {
    const deco = regels.find((r) => r.startsWith('@'));
    return { sleutel: `def ${def[1]}`, isImport: false, ...(deco ? { deco } : {}) };
  }
  const van = /^from\s+([\w.]+)\s+import\b/.exec(kop);
  if (van) return { sleutel: `from ${van[1]}`, isImport: true };
  if (/^import\s/.test(kop)) return { sleutel: kop.trim(), isImport: true };
  const toewijzing = /^(\w+)\s*(?::[^=]+)?=/.exec(kop);
  if (toewijzing) return { sleutel: `= ${toewijzing[1]}`, isImport: false };
  if (kop.startsWith('#')) return { sleutel: 'commentaar', isImport: false };
  return { sleutel: `regel ${kop.trim()}`, isImport: false };
}

/** Regels op het hoogste niveau die bij het deel ervoor horen. */
const VERVOLG = /^(except|else|elif|finally)\b/;

/** De delen op het hoogste niveau: een functie met zijn decorators, een import, een toewijzing. */
export function delen(code: string): Deel[] {
  const uit: Deel[] = [];
  let huidig: string[] = [];
  const sluit = () => {
    while (huidig.length && huidig[huidig.length - 1].trim() === '') huidig.pop();
    if (huidig.length) uit.push({ regels: huidig, ...sleutelVan(huidig) });
    huidig = [];
  };
  // Zolang een deel alleen commentaar en decorators heeft, hoort de regel
  // erna erbij: een decorator over meer regels raakte anders los.
  const nogGeenKop = () =>
    huidig.length > 0 &&
    huidig.every((r) => r.trim() === '' || /^[@#]/.test(r) || /^\s/.test(r) || /^[)\]}]/.test(r));
  for (const { regel, diepte, inString } of regelsMetStand(code)) {
    const bovenaan =
      regel !== '' && !inString && diepte === 0 && !/^\s/.test(regel) && !/^[)\]}]/.test(regel);
    if (bovenaan && !VERVOLG.test(regel) && !nogGeenKop()) sluit();
    if (huidig.length || regel.trim() !== '') huidig.push(regel);
  }
  sluit();
  return uit;
}

/**
 * De namen achter `from x import`, ook tussen haakjes over meer regels, zonder
 * commentaar: `import FastAPI  # de app` gaf eerst `# de app, Form`, en Form
 * stond dan in het commentaar. Een naam met `as` blijft één naam.
 */
const namenVan = (regels: string[]) =>
  regels
    .map((r) => r.replace(/#.*$/, ''))
    .join(' ')
    .replace(/^from\s+\S+\s+import\s+/, '')
    .replace(/[()]/g, '')
    .split(',')
    .map((n) => n.trim().replace(/\s+/g, ' '))
    .filter(Boolean);

/**
 * Twee imports van dezelfde module samen. Heeft het stuk alle namen die er al
 * stonden, dan de regel van het stuk (zo staat hij in de les); anders komen de
 * nieuwe namen erbij. "from fastapi import Cookie" gooide eerst FastAPI weg.
 */
function samenImport(oud: Deel, nieuw: Deel): Deel {
  if (!oud.sleutel.startsWith('from ')) return nieuw;
  const oudeNamen = namenVan(oud.regels);
  const nieuweNamen = namenVan(nieuw.regels);
  if (oudeNamen.every((n) => nieuweNamen.includes(n))) return nieuw;
  const alle = [...oudeNamen, ...nieuweNamen.filter((n) => !oudeNamen.includes(n))];
  return { ...nieuw, regels: [`${oud.sleutel} import ${alle.join(', ')}`] };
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
    if (deel.sleutel === 'commentaar') continue;
    // Twee functies met dezelfde naam (een GET en een POST die allebei
    // `pagina` heten): de functie met dezelfde decorator gaat voor.
    const zelfde = hoofd.flatMap((h, k) => (h.sleutel === deel.sleutel ? [k] : []));
    const i = zelfde.find((k) => hoofd[k].deco === deel.deco) ?? zelfde[0] ?? -1;
    if (i >= 0) hoofd[i] = deel.isImport ? samenImport(hoofd[i], deel) : deel;
    else if (deel.isImport) {
      const laatste = hoofd.map((h) => h.isImport).lastIndexOf(true);
      hoofd.splice(laatste + 1, 0, deel);
    } else if (deel.sleutel.startsWith('def ')) {
      // Vóór een `if __name__ == "__main__":`, die hoort onderaan.
      const slot = hoofd.findIndex((h) => /^if\s+__name__\b/.test(h.regels[0]));
      hoofd.splice(slot < 0 ? hoofd.length : slot, 0, deel);
    } else {
      // Een toewijzing of een regel als app.state.x = …: vóór de eerste
      // endpoint, want een decorator als @limiter.limit heeft hem al nodig,
      // maar na wat ervoor al wordt toegewezen (app = FastAPI() kan na een
      // hulpfunctie staan, en app.state.limiter ervoor gaf een NameError).
      const eersteDeco = hoofd.findIndex((h) => h.regels[0].startsWith('@'));
      const tot =
        eersteDeco < 0 ? hoofd.findIndex((h) => h.sleutel.startsWith('def ')) : eersteDeco;
      const grens = tot < 0 ? hoofd.length : tot;
      let plek = grens;
      for (let k = grens - 1; k >= 0; k--) {
        if (hoofd[k].isImport || !hoofd[k].sleutel.startsWith('def ')) {
          plek = k + 1;
          break;
        }
      }
      hoofd.splice(plek, 0, deel);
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
  if (d.every((x) => x.sleutel === 'commentaar')) return false;
  return d.every(
    (x) =>
      x.sleutel === 'commentaar' ||
      x.isImport ||
      x.sleutel.startsWith('def ') ||
      x.sleutel.startsWith('= ') ||
      /^regel app\.\w/.test(x.sleutel),
  );
}
