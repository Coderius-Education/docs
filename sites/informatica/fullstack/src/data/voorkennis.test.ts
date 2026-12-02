import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { alleLesbestanden, lesBestaat, parseItems } from '@coderius/shared/voorkennis';
import { describe, expect, it } from 'vitest';

// Bewaakt de <Voorkennis>-blokken ("Hier bouw je op verder"): elk pad moet echt
// bestaan als lespagina op de doelsite, en elke gebruikte site moet in de
// registry staan. Zonder deze test breekt een hernoemde les in de python- of
// web-cursus de fullstack-links pas op in productie — cross-site links vallen
// buiten de linkcheck van `pnpm build`.
//
// Het zoekwerk zelf staat in packages/shared/voorkennis.js, samen met godot.
// Fullstack linkt naar drie sites (python, web, editor) en die hebben niet
// dezelfde mapconventie; die verschillen zitten in de gedeelde helper.

const FULLSTACK_DOCS = fileURLToPath(new URL('../../docs', import.meta.url));
// De repo-root: lesBestaat zoekt de map van een site zelf op in de registry.
const ROOT = fileURLToPath(new URL('../../../../..', import.meta.url));
const SITES_JS = fileURLToPath(new URL('../../../../../packages/shared/sites.js', import.meta.url));

type Item = { site: string; to: string; label: string };

function voorkennisPerLes(): Map<string, Item[]> {
  const perLes = new Map<string, Item[]>();
  for (const pad of alleLesbestanden(FULLSTACK_DOCS)) {
    const items = parseItems(readFileSync(pad, 'utf8'));
    if (items.length > 0) {
      perLes.set(
        pad
          .slice(FULLSTACK_DOCS.length + 1)
          .split('\\')
          .join('/'),
        items,
      );
    }
  }
  return perLes;
}

// Lessen die bewust géén blok hebben, met de reden erbij. Een eerdere versie
// van deze test somde alleen de lessen mét een blok op; een nieuwe les zonder
// blok viel daar buiten en bleef stil ongecontroleerd — zo kwam
// cookie-of-sessie.mdx erbij zonder dat iemand de keuze maakte. Daarom staan
// nu álle lesbestanden in een van de twee lijsten.
const ZONDER_BLOK: Record<string, string> = {
  'FastAPI/berichten-opslaan/naam-opslaan.mdx':
    'f-strings staan als voorkennis bij Een formulier versturen, waar ze voor het eerst in de code staan',
  'FastAPI/veel-paginas/query-parameters.mdx':
    'parameters en standaardwaarden staan als voorkennis bij path-parameters, de les ervoor; het type wordt hier zelf uitgelegd',
  'FastAPI/onthouden/cookie-of-sessie.mdx':
    'bouwt alleen op de twee lessen ervoor, in dezelfde cursus',
  'FastAPI/onthouden/cookies.mdx': 'nieuwe stof is server-side en wordt hier zelf uitgelegd',
  'FastAPI/sqlitedict/zoeken.mdx':
    '`in` staat al bij bekijken.mdx (11b), de les ervoor; `get` komt in de python-cursus niet voor en wordt hier zelf uitgelegd',
  'FastAPI/sqlitedict/verwijderen.mdx':
    '`del` komt in de python-cursus niet voor en wordt hier zelf uitgelegd; `in` staat bij bekijken.mdx',
  'FastAPI/sqlitedict/dictionary.mdx':
    'geneste dictionaries staan al bij templates.mdx; opslaan en ophalen van een dictionary is SqliteDict en wordt hier zelf uitgelegd',
  'FastAPI/eerste-server/devtools-netwerk.mdx':
    'de ontwikkelaarstools zelf, nergens anders behandeld',
  'FastAPI/in-de-browser/devtools-console.mdx':
    'console.log en de DOM staan al bij javascript.mdx, de les ervoor; niet herhalen',
  'FastAPI/afronden/foutpagina.mdx':
    'bouwt op de 404 uit niet-gevonden en op templates, allebei in deze cursus; de handler wordt in de les zelf uitgelegd',
  'FastAPI/afronden/hoe-een-verzoek-werkt.mdx': 'samenvatting van deze cursus, geen nieuwe stof',
  'FastAPI/index.mdx':
    'startpagina: noemt de drie cursussen zichtbaar met SiteLinks onder Wat je al moet kunnen; de lessen hebben elk hun eigen blok',
  'FastAPI/zonder-herladen/htmx-overzicht.mdx':
    'recepten die op de htmx-les ervoor en op de gastenboek-lessen bouwen, allemaal in deze cursus',
  'FastAPI/zonder-herladen/verzoek-htmx.mdx': 'diagram van de lessen ervoor, geen nieuwe stof',
  'FastAPI/eerste-server/verzoek-eerste.mdx': 'diagram van de les ervoor, geen nieuwe stof',
  'FastAPI/css-en-afbeeldingen/verzoek-static.mdx':
    'diagram van de lessen ervoor, geen nieuwe stof',
  'FastAPI/accounts/verzoek-get.mdx': 'diagram van de lessen ervoor, geen nieuwe stof',
  'FastAPI/onthouden/verzoek-sessie.mdx': 'diagram van de lessen ervoor, geen nieuwe stof',
  'FastAPI/paginas/html_bestanden.mdx': 'HTML-bestand en pad; HTML zelf staat al bij html_tonen',
  'FastAPI/accounts/inloggen.mdx':
    'het wachtwoordveld staat al bij registreren.mdx, de les ervoor; de controle is server-side en wordt hier zelf uitgelegd',
  'FastAPI/eerste-server/installatie.mdx':
    'controlelijst: elke check verwijst zelf met een SiteLink naar de editor-cursus',
  'FastAPI/afronden/laat-het-zien.mdx':
    'terminalcommando en netwerkadres, geen voorkennis uit een cursus',
  'FastAPI/projectstructuur.mdx': 'naslag over deze cursus zelf',
  'FastAPI/sqlitedict/op-een-rij.mdx': 'naslag over de zes SqliteDict-lessen, geen nieuwe stof',
  'FastAPI/eerste-server/endpoints-op-een-rij.mdx':
    'naslag over endpoints en hun antwoorden, geen nieuwe stof',
  'FastAPI/formulieren/post_met_templates.mdx':
    'bouwt op forms en templates, allebei in deze cursus',
  'FastAPI/berichten-verwijderen/verwijderen.mdx':
    'een formulier, del en een redirect staan al eerder in deze cursus; het verborgen veld wordt hier zelf uitgelegd',
  'FastAPI/berichten-opslaan/redirect.mdx': 'bouwt op forms en database, allebei in deze cursus',
  'cheatsheet.md': 'naslag',
  'starten.md': 'naslag: de vier stappen om te beginnen, verwijst per stap naar de editor-cursus',
  'troubleshooting.md': 'naslag',
  'voor-de-docent/schoolserver.mdx': 'naslag voor de docent, geen les',
  'unplugged/index.mdx': 'overzicht van de hand-outs',
  'unplugged/postbode.mdx': 'hand-out zonder computer; Verder op de site linkt naar de lessen',
  'unplugged/template-invullen.mdx':
    'hand-out zonder computer; Verder op de site linkt naar de lessen',
  'unplugged/verzoek-rollenspel.mdx':
    'hand-out zonder computer; Verder op de site linkt naar de lessen',
  'unplugged/vertrouw-de-bezoeker.mdx':
    'hand-out zonder computer; Verder op de site linkt naar de lessen',
  'unplugged/volg-de-naam.mdx': 'hand-out zonder computer; Verder op de site linkt naar de lessen',
  'unplugged/waar-langs.mdx': 'hand-out zonder computer; Verder op de site linkt naar de lessen',
  'unplugged/wat-blijft.mdx': 'hand-out zonder computer; Verder op de site linkt naar de lessen',
  'unplugged/welke-route.mdx': 'hand-out zonder computer; Verder op de site linkt naar de lessen',
  'unplugged/welke-taal-waar.mdx':
    'hand-out zonder computer; Verder op de site linkt naar de lessen',
  'veiligheid/dos/dos-en-ddos.mdx': 'begrippen, uitgelegd in de les zelf',
  'veiligheid/dos/limiet.mdx': 'slowapi wordt in de les zelf uitgelegd',
  'veiligheid/dos/praktijk.mdx': 'achtergrond bij de lessen ervoor, geen nieuwe voorkennis',
  'veiligheid/eigen-project.mdx': 'controlelijst over de lessen ervoor, geen nieuwe voorkennis',
  'veiligheid/index.mdx': 'startpagina van de route, verwijst naar de FastAPI-lessen zelf',
  'online/index.mdx':
    'startpagina van de route; de Linux-cursus staat er als geheel in, elke les linkt zijn eigen Linux-les',
  'online/docker/achtergrond.mdx': '-d, --name, logs en stop/start/rm worden hier zelf uitgelegd',
  'online/docker/compose.mdx': 'YAML en docker compose worden hier zelf uitgelegd',
  'online/docker/container.mdx': 'docker run en -p worden hier zelf uitgelegd',
  'online/docker/databases.mdx':
    'de map data, os.makedirs en docker exec worden hier zelf uitgelegd; git staat in de lessen ervoor',
  'online/docker/traefik.mdx':
    'labels en FORWARDED_ALLOW_IPS worden hier zelf uitgelegd; mkdir en nano staan in de les ervoor',
  'online/docker/volume.mdx': 'een volume wordt hier zelf uitgelegd, en bouwt op de lessen ervoor',
  'online/project/adres.mdx': '--host en --port worden hier zelf uitgelegd',
  'online/project/herstarten.mdx': 'herstarten met Ctrl+C wordt hier zelf uitgelegd',
  'online/project/repository.mdx':
    'een README en Markdown worden hier zelf uitgelegd; git staat in de les ervoor',
  'online/project/run.mdx': 'fastapi run wordt hier zelf uitgelegd',
  'online/server/bijwerken.mdx': '--pull en docker image prune worden hier zelf uitgelegd',
  'online/extra/nachtelijke-backup.mdx': 'cron en de crontab worden in de stap zelf uitgelegd',
  'online/extra/ophalen.mdx': 'scp staat in stap 32 en 37, en tar legt stap 41 zelf uit',
  'online/server/dichtzetten.mdx': 'ufw wordt in de stap zelf uitgelegd',
  'online/server/healthcheck.mdx': 'de healthcheck wordt in de stap zelf uitgelegd',
  'online/server/https.mdx':
    'Traefik en het A-record staan in de lessen ervoor; secure linkt in de tekst naar Cookies afschermen',
  'online/server/site.mdx':
    '.env linkt in de tekst naar de Linux-cursus; Traefik staat in stap 22, 23 en 32',
  'online/server/terugzetten.mdx': 'docker compose cp en chown worden in de stap zelf uitgelegd',
  'veiligheid/cookies/eigen-project.mdx': 'toepassen van de lessen ervoor op het eigen project',
  'veiligheid/cookies/httponly.mdx': 'bouwt op de les ervoor, in dezelfde map',
  'veiligheid/cookies/samesite.mdx': 'begrippen worden in de les zelf uitgelegd',
  'veiligheid/cookies/uitloggen.mdx': 'delete_cookie wordt in de les zelf uitgelegd',
  'veiligheid/cookies/verlopen.mdx':
    'time.time() en de verlooptijd worden in de les zelf uitgelegd',
  'veiligheid/cookies/praktijk.mdx': 'achtergrond bij de lessen ervoor, geen nieuwe voorkennis',
  'veiligheid/cookies/zwakheid.mdx': 'bouwt op sessies en de toegang-reeks, geen nieuwe voorkennis',
  'veiligheid/invoer/getallen.mdx': 'int, ge en le worden in de les zelf uitgelegd',
  'veiligheid/invoer/fouten-lezen.mdx':
    'geneste dictionaries staan al bij grenzen.mdx, de les ervoor; niet herhalen',
  'veiligheid/invoer/inhoud.mdx': 'strip() wordt in de les zelf uitgelegd',
  'veiligheid/invoer/paden.mdx':
    'FileResponse en query-parameters komen uit de FastAPI-lessen; .. wordt in de les zelf uitgelegd',
  'veiligheid/invoer/maxlength.mdx':
    'maxlength is fullstack-stof uit server-of-browser, geen nieuwe voorkennis',
  'veiligheid/invoer/praktijk.mdx':
    'achtergrond bij de twee stappen ervoor, geen nieuwe voorkennis',
  'veiligheid/toegang/controle.mdx': 'bouwt op de les ervoor, in dezelfde map',
  'veiligheid/toegang/eigen-project.mdx': 'toepassen van de lessen ervoor op het eigen project',
  'veiligheid/toegang/elk-endpoint.mdx': 'bouwt op de lessen ervoor, in dezelfde map',
  'veiligheid/toegang/server-weet.mdx':
    'bouwt op de lessen ervoor en op Cookies in de FastAPI-lessen',
  'veiligheid/toegang/praktijk.mdx':
    'achtergrond bij de twee stappen ervoor, geen nieuwe voorkennis',
  'veiligheid/xss/eigen-project.mdx': 'toepassen van de lessen ervoor op het eigen project',
  'veiligheid/xss/escape.mdx': 'escape wordt in de les zelf uitgelegd',
  'veiligheid/xss/safe.mdx': 'bouwt op de template-les ervoor, in dezelfde map',
  'veiligheid/xss/url.mdx':
    'query-parameters en escape komen uit eerdere lessen, waar ze gelinkt zijn',
  'veiligheid/xss/browser.mdx':
    'bouwt op JavaScript erbij uit de FastAPI-route, waar de voorkennis voor JavaScript staat',
  'veiligheid/toegang/gastenboek.mdx':
    'het startbestand komt uit Sessies en Accounts in de FastAPI-route, geen nieuwe voorkennis',
  'veiligheid/cookies/formulier.mdx':
    'de server komt uit Wie mag wat, het formulier en app.mount uit de FastAPI-route',
  'veiligheid/xss/gastenboek.mdx':
    'startbestand met stof uit de FastAPI-route (htmx, StaticFiles, SqliteDict); de f-string-voorkennis staat in de les erna',
  'veiligheid/xss/textcontent.mdx':
    'textContent komt uit JavaScript erbij, waar les 7 al naar linkt',
  'veiligheid/dos/server.mdx':
    'het kleinste endpoint uit Je eerste server, zonder nieuwe voorkennis',
  'veiligheid/xss/templates.mdx': 'templates komen uit de FastAPI-lessen, hier alleen het escapen',
  'veiligheid/xss/praktijk.mdx': 'achtergrond bij de twee stappen ervoor, geen nieuwe voorkennis',
  'veiligheid/client.mdx':
    'post, data en Client worden in de les zelf uitgelegd; importeren staat bij Een script als bezoeker',
  'veiligheid/zichtbaar/startbestand.mdx':
    'het startbestand komt uit Sessies in de FastAPI-route, waar het gelinkt is; geen nieuwe voorkennis',
  'veiligheid/invoer/startbestand.mdx':
    'formulieren en static files komen uit de FastAPI-lessen en zijn in de Regels gelinkt',
  'veiligheid/invoer/keuzes.mdx': 'not in met een lijst wordt in de les zelf uitgelegd',
  'veiligheid/zichtbaar/vergeten.mdx':
    'cookies meesturen met httpx staat in Een bezoeker die onthoudt, sessies in de FastAPI-lessen',
  'veiligheid/zichtbaar/uitzetten.mdx':
    'de instellingen van FastAPI() worden in de les zelf uitgelegd',
  'veiligheid/zichtbaar/bestanden.mdx':
    'SqliteDict en .items() kent de leerling uit de FastAPI-lessen en les 2',
  'veiligheid/zichtbaar/praktijk.mdx': 'achtergrond bij de lessen ervoor, geen nieuwe voorkennis',
  'veiligheid/wachtwoorden/gewone-tekst.mdx':
    'bekijkt de database uit les 1 met een script dat op bekijk_db.py uit de basis lijkt, en linkt daarnaar',
  'veiligheid/wachtwoorden/hash.mdx': 'hashlib en encode worden in de les zelf uitgelegd',
  'veiligheid/wachtwoorden/hash-opslaan.mdx':
    'zet de hash uit de les ervoor in de server, in dezelfde map',
  'veiligheid/wachtwoorden/praktijk.mdx':
    'achtergrond bij de lessen ervoor, geen nieuwe voorkennis',
  'veiligheid/wachtwoorden/registreren.mdx': 'bouwt op de lessen ervoor, in dezelfde map',
  'veiligheid/wachtwoorden/wijzigen.mdx': 'bouwt op registreren en inloggen, in dezelfde map',
  'veiligheid/wachtwoorden/rehash.mdx':
    'check_needs_rehash wordt in de les zelf uitgelegd, /inloggen komt uit les 6',
  'veiligheid/wachtwoorden/traag.mdx':
    'import kent de leerling uit de lessen ervoor; time.perf_counter en Argon2 worden in de les zelf uitgelegd',
  'veiligheid/wachtwoorden/pogingen.mdx':
    'slowapi komt uit Te veel verzoeken, de endpoints uit de lessen ervoor',
  'veiligheid/wachtwoorden/zout.mdx': 'bouwt op de hash-les ervoor, in dezelfde map',
};

const MET_BLOK = [
  'FastAPI/css-en-afbeeldingen/afbeeldingen.mdx',
  'FastAPI/sqlitedict/bekijken.mdx',
  'FastAPI/sqlitedict/aanpassen.mdx',
  'FastAPI/sqlitedict/database.mdx',
  'FastAPI/berichten-tonen/niet-gevonden.mdx',
  'FastAPI/berichten-opslaan/eigen-sleutel.mdx',
  'FastAPI/berichten-tonen/leeg.mdx',
  'FastAPI/berichten-tonen/detailpagina.mdx',
  'FastAPI/veel-paginas/path-parameters.mdx',
  'FastAPI/eerste-server/eerste_endpoint.mdx',
  'FastAPI/formulieren/forms.mdx',
  'FastAPI/paginas/html_tonen.mdx',
  'FastAPI/zonder-herladen/htmx.mdx',
  'FastAPI/in-de-browser/javascript.mdx',
  'FastAPI/berichten-tonen/lijst_tonen.mdx',
  'FastAPI/paginas/links.mdx',
  'FastAPI/accounts/registreren.mdx',
  'FastAPI/in-de-browser/server-of-browser.mdx',
  'FastAPI/onthouden/sessies.mdx',
  'FastAPI/css-en-afbeeldingen/static_files.mdx',
  'FastAPI/formulieren/templates.mdx',
  'veiligheid/dos/te-veel.mdx',
  'veiligheid/dos/verzoek.mdx',
  'veiligheid/dos/zelf-meten.mdx',
  'veiligheid/gereedschap.mdx',
  'veiligheid/invoer/grenzen.mdx',
  'veiligheid/toegang/zwakheid.mdx',
  'veiligheid/wachtwoorden/startbestand.mdx',
  'veiligheid/wachtwoorden/inloggen.mdx',
  'veiligheid/xss/zwakheid.mdx',
  'veiligheid/zichtbaar/gitignore.mdx',
  'veiligheid/zichtbaar/handleiding.mdx',
  'online/docker/image.mdx',
  'online/docker/installeren.mdx',
  'online/docker/niet-als-root.mdx',
  'online/docker/toegang.mdx',
  'online/docker/voordeur.mdx',
  'online/extra/portainer.mdx',
  'online/extra/script.mdx',
  'online/linux/git.mdx',
  'online/linux/klonen.mdx',
  'online/linux/pushen.mdx',
  'online/linux/run.mdx',
  'online/linux/sleutel.mdx',
  'online/linux/venv.mdx',
  'online/project/proef.mdx',
  'online/project/requirements.mdx',
  'online/server/backup.mdx',
  'online/server/docker.mdx',
  'online/server/gebruiker.mdx',
  'online/server/huren.mdx',
  'online/server/naam.mdx',
  'online/server/nieuwe-versie.mdx',
  'online/server/ophalen.mdx',
  'online/server/sleutel.mdx',
  'online/server/updates.mdx',
  'online/server/voordeur.mdx',
];

function relatievePaden(): string[] {
  return alleLesbestanden(FULLSTACK_DOCS)
    .map((pad) =>
      pad
        .slice(FULLSTACK_DOCS.length + 1)
        .split('\\')
        .join('/'),
    )
    .sort();
}

describe('fullstack Voorkennis-blokken', () => {
  it('precies de afgesproken lessen hebben een blok', () => {
    expect([...voorkennisPerLes().keys()].sort()).toEqual([...MET_BLOK].sort());
  });

  it('elke lespagina staat in een van de twee lijsten', () => {
    // Dit is wat de vorige test niet doet: een nieuwe les zonder blok
    // afdwingen als expliciete keuze in plaats van als stilzwijgen.
    const bekend = new Set([...MET_BLOK, ...Object.keys(ZONDER_BLOK)]);
    const onbesproken = relatievePaden().filter((p) => !bekend.has(p));

    expect(onbesproken).toEqual([]);
  });

  it('de twee lijsten spreken elkaar niet tegen', () => {
    // Een les die een blok krijgt moet uit ZONDER_BLOK verdwijnen, anders
    // blijft er een reden staan die niet meer klopt.
    const beide = MET_BLOK.filter((p) => p in ZONDER_BLOK);
    expect(beide).toEqual([]);

    const verdwenen = [...MET_BLOK, ...Object.keys(ZONDER_BLOK)].filter(
      (p) => !relatievePaden().includes(p),
    );
    expect(verdwenen).toEqual([]);

    const zonderReden = Object.entries(ZONDER_BLOK)
      .filter(([, reden]) => reden.trim() === '')
      .map(([p]) => p);
    expect(zonderReden).toEqual([]);
  });

  it('de regex vangt elk item, ook met een apostrof in het label', () => {
    // Telt alle label-voorkomens in de docs en vergelijkt dat met wat de
    // parser oplevert. Zonder deze check viel een label tussen dubbele quotes
    // stil buiten de controle.
    let inBron = 0;
    for (const pad of alleLesbestanden(FULLSTACK_DOCS)) {
      inBron += [...readFileSync(pad, 'utf8').matchAll(/\blabel: /g)].length;
    }
    const gevonden = [...voorkennisPerLes().values()].flat();
    expect(gevonden.length).toBe(inBron);
    expect(gevonden.map((i) => i.label)).toContain("Pagina's koppelen");
  });

  it('elk pad wijst naar een bestaande lespagina op de doelsite', () => {
    const kapot: string[] = [];
    for (const [les, items] of voorkennisPerLes()) {
      for (const item of items) {
        if (!lesBestaat(ROOT, item.site, item.to)) {
          kapot.push(`${les} -> ${item.site}:${item.to}`);
        }
      }
    }
    expect(kapot).toEqual([]);
  });

  it('de URL-vertaling herkent een niet-bestaande les als kapot', () => {
    // Zonder deze check zou een lesBestaat die altijd true geeft de hele
    // suite stil groen laten.
    expect(lesBestaat(ROOT, 'python', '/docs/basis/jij-als-variabele')).toBe(true);
    expect(lesBestaat(ROOT, 'web', '/docs/html-css/intro-html')).toBe(true);
    // De editor-cursus serveert zijn docs op de root: zónder /docs/.
    expect(lesBestaat(ROOT, 'editor', '/python/stap-4-venv')).toBe(true);
    expect(lesBestaat(ROOT, 'editor', '/docs/python/stap-4-venv')).toBe(false);
    expect(lesBestaat(ROOT, 'python', '/docs/basis/bestaat-niet')).toBe(false);
    expect(lesBestaat(ROOT, 'web', '/docs/bestaat-niet/intro-html')).toBe(false);
    expect(lesBestaat(ROOT, 'bestaat-niet', '/docs/x/y')).toBe(false);
  });

  it('elke gebruikte site staat in de registry', () => {
    expect(existsSync(SITES_JS)).toBe(true);
    const bron = readFileSync(SITES_JS, 'utf8');
    const bekend = new Set([...bron.matchAll(/id: '([\w-]+)'/g)].map((m) => m[1]));
    const gebruikt = new Set([...voorkennisPerLes().values()].flat().map((i) => i.site));
    expect([...gebruikt].filter((s) => !bekend.has(s))).toEqual([]);
  });

  it('geen hardcoded cursus-URL in de lespaginas', () => {
    // De registry is de bron van waarheid voor cross-site links.
    const kapot: string[] = [];
    for (const pad of alleLesbestanden(FULLSTACK_DOCS)) {
      if (/https:\/\/\w+\.coderius\.nl/.test(readFileSync(pad, 'utf8'))) {
        kapot.push(pad.slice(FULLSTACK_DOCS.length + 1));
      }
    }
    expect(kapot).toEqual([]);
  });
});
