// Leerdoelen per cursus en de beoordeling volgens Bloom (zie README.md).
//
// Elke cursus met leerdoelen heeft één bestand, `src/leerdoelen.json`: per
// concept één rij, met per niveau de moeilijkheid (basis, gevorderd, expert)
// naast elkaar. De niveaus zijn voor elke cursus dezelfde vier (niveaus.json),
// Niveau 1 tot en met Niveau 4; een cursus noemt welke hij heeft. Dat bestand is de
// enige bron voor de pagina /leerdoelen, de nakijker en coderius.nl.
// `bloom.json` hiernaast is voor alle cursussen gelijk: de denkvaardigheden,
// de cijfertabel, het sjabloon en de vuistregels uit het beoordelingsblad.
//
// Hier staat de logica die de plugin, de pagina's en de nakijker delen, zodat
// ze hetzelfde lezen en hetzelfde rekenen.

const BLOOM = require('./bloom.json');
const NIVEAUS = require('./niveaus.json');

/** De moeilijkheden die een concept kan hebben, van makkelijk naar moeilijk. */
const CONCEPT_MOEILIJKHEDEN = ['basis', 'gevorderd', 'expert'];

/** Velden van een rij die geen niveau zijn. */
const VELDEN = ['id', 'onderwerp', 'concept', 'bloom', 'groep', 'toelichting', 'les', 'gebruiktIn'];

const BLOOM_IDS = BLOOM.denkvaardigheden.map((d) => d.id);

/** Een les: een doc-id, eventueel met de docs-plugin ervoor, of een site:-link. */
function isLes(l) {
  return (
    typeof l === 'string' &&
    (/^(?!site:)([\w-]+:)?[\w-]+(\/[\w-]+)*$/.test(l) ||
      /^site:[\w-]+(\/[\w.-]+)+(#[\w-]+)?$/.test(l))
  );
}

function isLijstMetIds(waarde) {
  return (
    Array.isArray(waarde) &&
    waarde.every((x) => x && typeof x.id === 'string' && x.id !== '' && typeof x.label === 'string')
  );
}

/**
 * Lees en controleer een leerdoelen.json. Geeft de rijen terug met de
 * niveaus bij elkaar in `niveau`, of gooit een fout met alle problemen.
 *
 * @param {any} data de inhoud van het bestand
 * @param {string} [bron] de naam van het bestand, voor de foutmelding
 */
function leesLeerdoelen(data, bron = 'leerdoelen.json') {
  const fouten = [];
  if (!data || typeof data !== 'object') throw new Error(`${bron}: geen object`);
  const { niveaus, onderwerpen, concepten } = data;
  for (const sleutel of Object.keys(data)) {
    if (
      ![
        'niveaus',
        'onderwerpen',
        'concepten',
        'tentamen',
        'gevorderdInGroepen',
        'projecten',
      ].includes(sleutel)
    ) {
      fouten.push(
        `onbekend veld '${sleutel}' (wel: niveaus, onderwerpen, concepten, tentamen, gevorderdInGroepen, projecten)`,
      );
    }
  }
  const bekend = NIVEAUS.map((n) => n.id);
  if (!Array.isArray(niveaus) || niveaus.length === 0) {
    fouten.push(`niveaus moet een lijst zijn met minstens één niveau (${bekend.join(', ')})`);
  } else {
    for (const n of niveaus) {
      if (!bekend.includes(n)) {
        fouten.push(`onbekend niveau ${JSON.stringify(n)} (wel: ${bekend.join(', ')})`);
      }
    }
    const opVolgorde = [...niveaus].sort((a, b) => bekend.indexOf(a) - bekend.indexOf(b));
    if (niveaus.join() !== opVolgorde.join()) {
      fouten.push(`zet de niveaus op volgorde: ${opVolgorde.join(', ')}`);
    }
  }
  if (!isLijstMetIds(onderwerpen) || onderwerpen.length === 0) {
    fouten.push(
      'onderwerpen moet een lijst zijn van { "id", "label" }, met minstens één onderwerp',
    );
  }
  if (!Array.isArray(concepten) || concepten.length === 0) {
    fouten.push('concepten moet een lijst zijn met minstens één concept');
  }
  if (fouten.length) throw new Error(`${bron}:\n- ${fouten.join('\n- ')}`);

  const niveauIds = niveaus;
  const onderwerpIds = new Set(onderwerpen.map((o) => o.id));
  const tentamen = data.tentamen === undefined ? undefined : leesTentamen(data.tentamen);
  const manierIds = new Set((tentamen?.manieren ?? []).map((m) => m.id));
  for (const [soort, lijst] of [
    ['niveau', niveauIds],
    ['onderwerp', onderwerpen.map((o) => o.id)],
  ]) {
    const dubbel = lijst.filter((id, i) => lijst.indexOf(id) !== i);
    for (const id of new Set(dubbel)) fouten.push(`${soort} '${id}' staat er twee keer`);
  }

  const gezien = new Set();
  // Rijen waarvan gebruiktIn al een fout gaf: die krijgen er geen tweede bij.
  const ongeldigGebruiktIn = new Set();
  const rijen = concepten.map((rij, i) => {
    const waar = rij && typeof rij.id === 'string' ? `concept '${rij.id}'` : `concept ${i + 1}`;
    if (!rij || typeof rij !== 'object') {
      fouten.push(`${waar}: geen object`);
      return null;
    }
    if (typeof rij.id !== 'string' || !/^[a-z0-9][a-z0-9-]*$/.test(rij.id)) {
      fouten.push(`${waar}: id moet kleine letters, cijfers en streepjes zijn`);
    } else if (gezien.has(rij.id)) {
      fouten.push(`${waar} staat er twee keer`);
    }
    gezien.add(rij.id);
    if (!onderwerpIds.has(rij.onderwerp)) {
      fouten.push(`${waar}: onbekend onderwerp '${rij.onderwerp}'`);
    }
    if (typeof rij.concept !== 'string' || rij.concept.trim() === '') {
      fouten.push(`${waar}: concept (de tekst) ontbreekt`);
    }
    if (rij.bloom !== undefined && !BLOOM_IDS.includes(rij.bloom)) {
      fouten.push(
        `${waar}: onbekende denkvaardigheid '${rij.bloom}' (wel: ${BLOOM_IDS.join(', ')})`,
      );
    }
    for (const veld of ['groep', 'toelichting']) {
      if (rij[veld] !== undefined && typeof rij[veld] !== 'string') {
        fouten.push(`${waar}: ${veld} moet tekst zijn`);
      }
    }
    // De les waar je het concept leert: een doc-id van de eigen cursus
    // ("html-css/koppen-lijsten"), of een lijst als het in meer lessen zit.
    // De plugin zoekt titel en adres op en stopt de build bij een onbekende.
    let lessen;
    if (rij.les !== undefined) {
      lessen = Array.isArray(rij.les) ? rij.les : [rij.les];
      if (lessen.length === 0 || !lessen.every(isLes)) {
        fouten.push(
          `${waar}: les moet een doc-id zijn ("html-css/koppen-lijsten", of met de docs-plugin ervoor: "lego_auto:intro"), een site:-link naar een andere cursus, of een lijst daarvan`,
        );
      }
    }
    const niveau = {};
    /** @type {string[] | undefined} */
    let manieren = undefined;
    for (const n of niveauIds) {
      const m = rij[n];
      if (m === undefined) fouten.push(`${waar}: niveau '${n}' ontbreekt`);
      // null: dit concept hoort niet bij dit niveau. Expliciet, zodat een
      // vergeten niveau een fout blijft.
      else if (m === null) niveau[n] = null;
      else if (tentamen && n === tentamen.niveau) {
        // Op het tentamen-niveau: welke manieren van kennen voor dit concept
        // gelden. Leeg mag: dan is het concept zelf de vaardigheid.
        if (!Array.isArray(m) || !m.every((x) => manierIds.has(x))) {
          fouten.push(
            `${waar}: bij ${n} (het tentamen) een lijst manieren (wel: ${[...manierIds].join(', ')})`,
          );
        } else if (new Set(m).size !== m.length) {
          fouten.push(`${waar}: bij ${n} staat een manier twee keer`);
        } else manieren = m;
      } else if (!CONCEPT_MOEILIJKHEDEN.includes(m)) {
        fouten.push(`${waar}: '${m}' bij ${n} (wel: ${CONCEPT_MOEILIJKHEDEN.join(', ')})`);
      } else niveau[n] = m;
    }
    for (const sleutel of Object.keys(rij)) {
      if (!VELDEN.includes(sleutel) && !niveauIds.includes(sleutel)) {
        fouten.push(`${waar}: onbekend veld '${sleutel}' (geen veld en geen niveau)`);
      }
    }
    const uit = { id: rij.id, onderwerp: rij.onderwerp, concept: rij.concept, niveau };
    for (const veld of ['bloom', 'groep', 'toelichting']) {
      if (rij[veld] !== undefined) uit[veld] = rij[veld];
    }
    if (lessen) uit.lessen = lessen.map((id) => ({ id }));
    if (manieren) uit.manieren = manieren;
    // Op een niveau met projecten: in welke projecten je een concept gebruikt
    // dat zelf bij geen project hoort (Python). leesProjecten legt de lijst
    // naast de projecten.
    if (rij.gebruiktIn !== undefined) {
      const g = rij.gebruiktIn;
      if (!Array.isArray(g) || g.length === 0 || !g.every((x) => typeof x === 'string')) {
        fouten.push(`${waar}: gebruiktIn is een lijst projecten (onderwerp-id's)`);
        ongeldigGebruiktIn.add(rij.id);
      } else if (new Set(g).size !== g.length) {
        fouten.push(`${waar}: in gebruiktIn staat een project twee keer`);
        ongeldigGebruiktIn.add(rij.id);
      } else uit.gebruiktIn = g;
    }
    if (manieren?.length && !lessen?.some((l) => !l.startsWith('site:'))) {
      fouten.push(
        `${waar}: met manieren hoort een les uit de eigen cursus, in de map waar de lessen per manier staan`,
      );
    }
    return uit;
  });
  // Op een niveau kan gevorderd bij een onderwerp een gevorderd concept in
  // meer groepen vragen: { "2": { "play": 2 } }. Zo vraagt niveau 2 van play
  // iets gevorderds in twee hoofdstukken, waar niveau 1 er één vraagt.
  const gevorderdInGroepen = data.gevorderdInGroepen;
  if (gevorderdInGroepen !== undefined) {
    if (!gevorderdInGroepen || typeof gevorderdInGroepen !== 'object') {
      fouten.push(
        'gevorderdInGroepen moet een object zijn: { "<niveau>": { "<onderwerp>": <aantal> } }',
      );
    } else {
      for (const [n, perOnderwerp] of Object.entries(gevorderdInGroepen)) {
        if (!niveauIds.includes(n)) fouten.push(`gevorderdInGroepen: onbekend niveau '${n}'`);
        // { "2": 2 } in plaats van { "2": { "play": 2 } } ging er eerst stil
        // doorheen, en dan deed de regel niets.
        if (!perOnderwerp || typeof perOnderwerp !== 'object' || Array.isArray(perOnderwerp)) {
          fouten.push(
            `gevorderdInGroepen: bij niveau ${n} een object per onderwerp, zoals { "${n}": { "<onderwerp>": 2 } }`,
          );
          continue;
        }
        const opNiveau = rijen.filter((r) => r && r.niveau[n] != null);
        const onderwerpenOpNiveau = new Set(opNiveau.map((r) => r.onderwerp));
        for (const [o, aantal] of Object.entries(perOnderwerp)) {
          const vanOnderwerp = opNiveau.filter((r) => r.onderwerp === o);
          const groepen = new Set(
            vanOnderwerp
              .filter((r) => ['gevorderd', 'expert'].includes(r.niveau[n]))
              .map((r) => r.groep),
          );
          if (!onderwerpIds.has(o)) fouten.push(`gevorderdInGroepen: onbekend onderwerp '${o}'`);
          else if (!Number.isInteger(aantal) || aantal < 2) {
            fouten.push(`gevorderdInGroepen: bij ${n}/${o} een geheel getal van 2 of meer`);
          } else if (vanOnderwerp.some((r) => !r.groep)) {
            // Zonder groep krijgt een concept in de nakijker de moeilijkheid
            // als kop: dan telt de regel iets anders dan hier.
            fouten.push(`gevorderdInGroepen: bij ${n}/${o} heeft niet elke rij een groep`);
          } else if (onderwerpenOpNiveau.size === 1) {
            // Met één onderwerp gaat het voorstel al per groep en eist het
            // gevorderd in élke groep: de regel zou dan niets doen.
            fouten.push(
              `gevorderdInGroepen: niveau ${n} heeft alleen ${o}; dan vraagt gevorderd al een concept in elke groep`,
            );
          } else if (aantal > groepen.size) {
            fouten.push(
              `gevorderdInGroepen: bij ${n}/${o} ${aantal} groepen, maar er zijn er maar ${groepen.size} met een gevorderd concept`,
            );
          }
        }
      }
    }
  }
  const projecten = data.projecten === undefined ? undefined : leesProjecten(data.projecten);
  if (data.projecten === undefined) {
    for (const r of rijen) {
      if (r?.gebruiktIn) fouten.push(`concept '${r.id}': gebruiktIn kan alleen met projecten`);
    }
  }
  if (fouten.length) throw new Error(`${bron}:\n- ${fouten.join('\n- ')}`);

  return {
    ...(gevorderdInGroepen ? { gevorderdInGroepen } : {}),
    niveaus: niveauIds.map((id) => NIVEAUS.find((n) => n.id === id)),
    onderwerpen: onderwerpen.map(({ id, label }) => ({ id, label })),
    concepten: rijen,
    ...(tentamen ? { tentamen } : {}),
    ...(projecten ? { projecten } : {}),
  };

  /**
   * Een niveau waarop de onderwerpen projecten zijn (Algoritmiek, niveau 1:
   * de projecten van CS50 AI). Een project maakt iedereen (`basis`), of je
   * kiest het (`keuze`): een aantal van de keuzeprojecten hoort bij basis,
   * en voor gevorderd maak je er nog een aantal bij. De moeilijkheid van een
   * rij volgt het project: een rij van een project dat iedereen maakt is
   * basis, een rij van een keuzeproject gevorderd of expert. Zo telt wie
   * alleen de rijen leest (coderius.nl) als basis wat van iedereen gevraagd
   * wordt.
   */
  function leesProjecten(p) {
    const waar = 'projecten';
    if (!p || typeof p !== 'object' || Array.isArray(p)) {
      fouten.push(`${waar}: geen object`);
      return undefined;
    }
    const VELDEN_PROJECTEN = ['niveau', 'inleiding', 'hulp', 'route', 'basis', 'keuze', 'start'];
    for (const sleutel of Object.keys(p)) {
      if (!VELDEN_PROJECTEN.includes(sleutel)) {
        fouten.push(`${waar}: onbekend veld '${sleutel}' (wel: ${VELDEN_PROJECTEN.join(', ')})`);
      }
    }
    if (!niveauIds.includes(p.niveau)) {
      fouten.push(`${waar}: niveau '${p.niveau}' staat niet in niveaus`);
    } else if (tentamen?.niveau === p.niveau) {
      fouten.push(`${waar}: niveau ${p.niveau} is het tentamen; daar maak je geen projecten`);
    }
    if (p.inleiding !== undefined && (typeof p.inleiding !== 'string' || !p.inleiding.trim())) {
      fouten.push(`${waar}: inleiding moet tekst zijn`);
    }
    // Wat de leerling naar een project helpt, als deel van een zin ("de
    // lessen van fase A tot en met F"): de pagina zet er een hoofdletter voor
    // en een punt achter. Een eigennaam vooraan mag dus (CS50).
    if (p.hulp !== undefined) {
      if (typeof p.hulp !== 'string' || !p.hulp.trim()) {
        fouten.push(`${waar}: hulp moet tekst zijn`);
      } else if (/[.!?:;,]$/.test(p.hulp.trim())) {
        fouten.push(
          `${waar}: hulp is een deel van een zin ("de lessen van fase A tot en met F"): zonder leesteken aan het eind`,
        );
      }
    }
    // De pagina waar de route naar de projecten staat: een les, zoals start.
    if (p.route !== undefined && !isLes(p.route)) {
      fouten.push(`${waar}: route is een les (een doc-id): de pagina met de weg naar de projecten`);
    }
    const isIds = (lijst) =>
      Array.isArray(lijst) && lijst.length > 0 && lijst.every((x) => typeof x === 'string');
    if (!isIds(p.basis)) {
      fouten.push(`${waar}: basis is een lijst onderwerpen: de projecten die iedereen maakt`);
    }
    // De projecten waaruit je kiest: `basis` daarvan maak je voor basis
    // (naast de projecten die iedereen maakt), en `gevorderd` nog erbij voor
    // gevorderd. Algoritmiek: één naar keuze bij Shopping en Tic-Tac-Toe, en
    // voor gevorderd nog één.
    const g = p.keuze;
    if (g !== undefined) {
      if (!g || typeof g !== 'object' || !isIds(g.onderwerpen)) {
        fouten.push(
          `${waar}: keuze is { "onderwerpen": [...], "basis": 1, "gevorderd": 1 }, met de projecten waaruit je kiest`,
        );
      } else {
        for (const sleutel of Object.keys(g)) {
          if (!['onderwerpen', 'basis', 'gevorderd', 'dubbel'].includes(sleutel)) {
            fouten.push(
              `${waar}: keuze: onbekend veld '${sleutel}' (wel: onderwerpen, basis, gevorderd, dubbel)`,
            );
          }
        }
        const dubbel = g.dubbel ?? [];
        if (!Array.isArray(dubbel) || !dubbel.every((x) => g.onderwerpen.includes(x))) {
          fouten.push(`${waar}: keuze: dubbel noemt projecten uit onderwerpen`);
        }
        const bijBasis = g.basis ?? 0;
        if (!Number.isInteger(bijBasis) || bijBasis < 0) {
          fouten.push(`${waar}: keuze: basis is een geheel getal vanaf 0`);
        }
        // Een project dat dubbel telt, is er twee waard: zoveel kun je er
        // hoogstens kiezen, voor basis en gevorderd samen.
        const hoogstens =
          g.onderwerpen.length +
          (Array.isArray(dubbel) ? dubbel.length : 0) -
          (Number.isInteger(bijBasis) ? bijBasis : 0);
        if (!Number.isInteger(g.gevorderd) || g.gevorderd < 1 || g.gevorderd > hoogstens) {
          fouten.push(
            hoogstens < 1
              ? `${waar}: keuze: na ${bijBasis} voor basis blijft er geen project over voor gevorderd`
              : `${waar}: keuze: gevorderd is een geheel getal van 1 tot en met ${hoogstens}`,
          );
        }
      }
    }
    const basis = isIds(p.basis) ? p.basis : [];
    const keuze = g && isIds(g.onderwerpen) ? g.onderwerpen : [];
    const alle = [...basis, ...keuze];
    // Een concept dat bij geen project hoort (Python), zegt in welke
    // projecten je het gebruikt. Zonder die lijst stond er op de pagina één
    // blok "Python" voor alle projecten, en wist een leerling niet wat bij
    // zijn project hoorde.
    // Alleen als de projecten zelf kloppen: met een fout in basis of keuze
    // is `alle` half, en kreeg elke rij een melding die niet waar was.
    const projectenKloppen =
      isIds(p.basis) &&
      (g === undefined || (g && typeof g === 'object' && isIds(g.onderwerpen))) &&
      niveauIds.includes(p.niveau);
    for (const r of projectenKloppen ? rijen : []) {
      if (!r) continue;
      const opNiveau = r.niveau[p.niveau] != null;
      const isProject = alle.includes(r.onderwerp);
      if (r.gebruiktIn) {
        if (isProject) {
          fouten.push(`concept '${r.id}': gebruiktIn hoort niet bij een concept van een project`);
        } else if (!opNiveau) {
          fouten.push(`concept '${r.id}': gebruiktIn zonder niveau ${p.niveau}`);
        }
        for (const id of r.gebruiktIn) {
          if (!alle.includes(id)) {
            fouten.push(`concept '${r.id}': gebruiktIn noemt '${id}', en dat is geen project`);
          }
        }
      } else if (opNiveau && !isProject && !ongeldigGebruiktIn.has(r.id)) {
        fouten.push(
          `concept '${r.id}': gebruiktIn ontbreekt (in welke projecten van niveau ${p.niveau} gebruik je dit?)`,
        );
      }
    }
    for (const id of new Set(alle.filter((x, i) => alle.indexOf(x) !== i))) {
      fouten.push(`${waar}: project '${id}' staat er twee keer`);
    }
    for (const [soort, ids, mag] of [
      ['basis', basis, ['basis']],
      // Een rij van een keuzeproject is gevorderd (of expert), ook als je er
      // één van voor basis maakt: geen ervan is voor iedereen verplicht, en
      // basis zou zeggen van wel.
      ['keuze', keuze, ['gevorderd', 'expert']],
    ]) {
      for (const id of ids) {
        if (!onderwerpIds.has(id)) {
          fouten.push(`${waar}: onbekend onderwerp '${id}'`);
          continue;
        }
        const vanProject = rijen.filter(
          (r) => r && r.onderwerp === id && r.niveau[p.niveau] != null,
        );
        if (vanProject.length === 0) {
          fouten.push(`${waar}: project '${id}' heeft geen concept op niveau ${p.niveau}`);
        }
        for (const r of vanProject) {
          if (!mag.includes(r.niveau[p.niveau])) {
            fouten.push(
              `${waar}: concept '${r.id}' hoort bij het ${soort}project '${id}', maar is ${r.niveau[p.niveau]} op niveau ${p.niveau}`,
            );
          }
        }
      }
    }
    // Waar je met een project begint: een les, zoals `les` van een rij.
    const start = {};
    if (p.start !== undefined) {
      if (!p.start || typeof p.start !== 'object' || Array.isArray(p.start)) {
        fouten.push(`${waar}: start is een object: per project de les waar je begint`);
      } else {
        for (const [id, les] of Object.entries(p.start)) {
          if (projectenKloppen && !alle.includes(id)) {
            fouten.push(`${waar}: start: '${id}' is geen project`);
          } else if (!isLes(les)) fouten.push(`${waar}: start: bij '${id}' een les (een doc-id)`);
          else start[id] = { id: les };
        }
      }
    }
    return {
      niveau: p.niveau,
      ...(p.inleiding ? { inleiding: p.inleiding } : {}),
      ...(typeof p.hulp === 'string' && p.hulp.trim() ? { hulp: p.hulp.trim() } : {}),
      ...(isLes(p.route) ? { route: { id: p.route } } : {}),
      basis,
      ...(g && keuze.length
        ? {
            keuze: {
              onderwerpen: keuze,
              basis: g.basis ?? 0,
              gevorderd: g.gevorderd,
              dubbel: g.dubbel ?? [],
            },
          }
        : {}),
      start,
    };
  }

  /**
   * Een niveau dat met een tentamen wordt getoetst, in plaats van met een
   * project: de vorm, de bron, de manieren waarop je een concept kunt kennen
   * en per onderwerp een inleiding.
   */
  function leesTentamen(t) {
    const waar = 'tentamen';
    if (!t || typeof t !== 'object') {
      fouten.push(`${waar}: geen object`);
      return undefined;
    }
    for (const sleutel of Object.keys(t)) {
      if (!['niveau', 'vorm', 'bron', 'manieren', 'onderwerpen'].includes(sleutel)) {
        fouten.push(
          `${waar}: onbekend veld '${sleutel}' (wel: niveau, vorm, bron, manieren, onderwerpen)`,
        );
      }
    }
    if (!niveauIds.includes(t.niveau)) {
      fouten.push(`${waar}: niveau '${t.niveau}' staat niet in niveaus`);
    }
    for (const veld of ['vorm', 'bron']) {
      if (typeof t[veld] !== 'string' || t[veld].trim() === '') {
        fouten.push(`${waar}: ${veld} moet tekst zijn`);
      }
    }
    if (typeof t.bron === 'string' && !/^\/bronnen\/[\w-]+$/.test(t.bron)) {
      fouten.push(`${waar}: bron is het pad van een pagina bij vakdidactiek (/bronnen/<slug>)`);
    }
    const manieren = Array.isArray(t.manieren) ? t.manieren : [];
    if (manieren.length === 0)
      fouten.push(`${waar}: manieren moet een lijst zijn met minstens één manier`);
    const ids = [];
    for (const [i, m] of manieren.entries()) {
      const w = `${waar}: manier ${m?.id ?? i + 1}`;
      if (!m || typeof m.id !== 'string' || !/^[a-z][a-z0-9-]*$/.test(m.id)) {
        fouten.push(`${w}: id moet kleine letters, cijfers en streepjes zijn`);
        continue;
      }
      if (ids.includes(m.id)) fouten.push(`${w} staat er twee keer`);
      ids.push(m.id);
      for (const veld of ['label', 'uitleg', 'vraagtype']) {
        if (typeof m[veld] !== 'string' || m[veld].trim() === '') {
          fouten.push(`${w}: ${veld} moet tekst zijn`);
        }
      }
      if (
        !Array.isArray(m.lessen) ||
        m.lessen.length === 0 ||
        !m.lessen.every((l) => typeof l === 'string' && /^[\w-]+\/?$/.test(l))
      ) {
        fouten.push(
          `${w}: lessen is een lijst lesnamen in de map van het concept ("stellingen", of "bouwen/" voor de eerste les in die submap)`,
        );
      }
      for (const sleutel of Object.keys(m)) {
        if (!['id', 'label', 'uitleg', 'vraagtype', 'lessen'].includes(sleutel)) {
          fouten.push(`${w}: onbekend veld '${sleutel}'`);
        }
      }
    }
    const inleidingen = t.onderwerpen ?? {};
    if (typeof inleidingen !== 'object' || Array.isArray(inleidingen)) {
      fouten.push(`${waar}: onderwerpen is een object van onderwerp-id naar een inleiding`);
    } else {
      for (const [id, tekst] of Object.entries(inleidingen)) {
        if (!onderwerpIds.has(id)) fouten.push(`${waar}: onbekend onderwerp '${id}'`);
        if (typeof tekst !== 'string' || tekst.trim() === '') {
          fouten.push(`${waar}: de inleiding bij '${id}' moet tekst zijn`);
        }
      }
    }
    return {
      niveau: t.niveau,
      vorm: t.vorm,
      bron: t.bron,
      manieren: manieren
        .filter((m) => m && typeof m.id === 'string')
        .map(({ id, label, uitleg, vraagtype, lessen }) => ({
          id,
          label,
          uitleg,
          vraagtype,
          lessen,
        })),
      onderwerpen: { ...inleidingen },
    };
  }
}

/**
 * De niveaus die met een project worden beoordeeld: alle niveaus, behalve
 * dat van het tentamen. Alleen deze hebben per concept een moeilijkheid.
 */
function projectNiveaus(leerdoelen) {
  return leerdoelen.niveaus.filter((n) => n.id !== leerdoelen.tentamen?.niveau);
}

/**
 * De onderwerpen van één niveau, elk met zijn concepten op dat niveau. Een
 * onderwerp zonder concept op dat niveau (overal null) staat er niet in: bij
 * fullstack gaf niveau 3 anders een lege tabel FastAPI, en niveau 1 drie lege
 * tabellen voor Linux, Veiligheid en Online zetten.
 *
 * Op het niveau van een tentamen heeft een concept geen moeilijkheid maar
 * manieren (zijn niveau staat dan niet in `niveau`); daar valt alleen een
 * concept met null af. Zonder die uitzondering stonden bij algoritmes de
 * projecten van niveau 1 op de tentamenpagina van niveau 2.
 *
 * @param {{onderwerpen: {id: string}[], concepten: {onderwerp: string, niveau: Record<string, unknown>}[], tentamen?: {niveau: string}}} leerdoelen
 * @param {string} niveau
 */
function onderwerpenOpNiveau(leerdoelen, niveau) {
  const opTentamen = leerdoelen.tentamen?.niveau === niveau;
  const hoortErbij = (c) => (opTentamen ? c.niveau[niveau] !== null : c.niveau[niveau] != null);
  return leerdoelen.onderwerpen
    .map((onderwerp) => ({
      onderwerp,
      concepten: leerdoelen.concepten.filter((c) => c.onderwerp === onderwerp.id && hoortErbij(c)),
    }))
    .filter((o) => o.concepten.length > 0);
}

/** "één project", "twee projecten": een aantal in woorden, tot en met tien. */
function aantalProjecten(n) {
  return `${telwoord(n)} ${n === 1 ? 'project' : 'projecten'}`;
}

/** "één", "twee", "drie": een aantal als woord. */
function telwoord(n) {
  const woord = [
    'nul',
    'één',
    'twee',
    'drie',
    'vier',
    'vijf',
    'zes',
    'zeven',
    'acht',
    'negen',
    'tien',
  ];
  return woord[n] ?? String(n);
}

/**
 * Een niveau met projecten (zie leesProjecten), zoals de pagina het toont:
 * de projecten die iedereen maakt, de projecten waaruit je kiest (met hoeveel
 * je er voor basis maakt en hoeveel nog voor gevorderd), en de onderwerpen
 * die geen project zijn (Python). Geeft null als het niveau geen projecten
 * heeft.
 *
 * @param {object} leerdoelen uit leesLeerdoelen
 * @param {string} niveau
 */
function projectenOpNiveau(leerdoelen, niveau) {
  const p = leerdoelen.projecten;
  if (!p || p.niveau !== niveau) return null;
  const opNiveau = onderwerpenOpNiveau(leerdoelen, niveau);
  const project = (id) => {
    const gevonden = opNiveau.find((o) => o.onderwerp.id === id);
    return gevonden
      ? {
          ...gevonden,
          start: p.start?.[id] ?? null,
          dubbel: Boolean(p.keuze?.dubbel.includes(id)),
          // Wat je in dit project gebruikt zonder dat het van het project
          // is (Python), in de volgorde van het bestand.
          gedeeld: leerdoelen.concepten.filter(
            (c) => c.niveau[niveau] != null && c.gebruiktIn?.includes(id),
          ),
        }
      : null;
  };
  const basis = p.basis.map(project).filter(Boolean);
  const keuze = (p.keuze?.onderwerpen ?? []).map(project).filter(Boolean);
  const projectIds = new Set([...p.basis, ...(p.keuze?.onderwerpen ?? [])]);
  return {
    inleiding: p.inleiding ?? null,
    hulp: p.hulp ?? null,
    route: p.route ?? null,
    basis,
    // Waaruit je kiest: `basis` ervan voor basis, `gevorderd` nog erbij.
    keuze: p.keuze
      ? { basis: p.keuze.basis, gevorderd: p.keuze.gevorderd, projecten: keuze }
      : null,
    overig: opNiveau.filter((o) => !projectIds.has(o.onderwerp.id)),
  };
}

/**
 * De kolommen van de tabel van één onderwerp op een niveau. Basis en
 * gevorderd staan er zodra het niveau ze heeft, ook als dit onderwerp er geen
 * concept in heeft: een lege kolom gevorderd zegt de leerling iets. Expert
 * staat er alleen als dit onderwerp een expert-concept heeft. Bij algoritmes
 * is Traffic van CS50 het enige expert-concept, en zonder die regel stond er
 * bij Python een lege kolom Expert.
 *
 * @param {{concepten: {niveau: Record<string, unknown>}[]}} leerdoelen
 * @param {string} niveau
 * @param {{niveau: Record<string, unknown>}[]} rijen de concepten van het onderwerp
 */
function kolommenVoorOnderwerp(leerdoelen, niveau, rijen) {
  return CONCEPT_MOEILIJKHEDEN.filter((m) => {
    const bron = m === 'expert' ? rijen : leerdoelen.concepten;
    return bron.some((c) => c.niveau[niveau] === m);
  });
}

/**
 * Hoe een concept verandert van het ene niveau naar het volgende:
 * 'moeilijker' (basis wordt gevorderd), 'makkelijker', 'nieuw' (hoorde er
 * eerst niet bij), 'weg' (hoort er niet meer bij) of null (gelijk). Een
 * tentamen-niveau heeft geen moeilijkheid; geef dat hier niet mee.
 *
 * @param {{niveau: Record<string, string | null>}} concept
 * @param {string} van niveau-id
 * @param {string} naar niveau-id
 * @returns {'moeilijker' | 'makkelijker' | 'nieuw' | 'weg' | null}
 */
function overgang(concept, van, naar) {
  const a = concept.niveau[van] ?? null;
  const b = concept.niveau[naar] ?? null;
  if (a === b) return null;
  if (a === null) return 'nieuw';
  if (b === null) return 'weg';
  return CONCEPT_MOEILIJKHEDEN.indexOf(b) > CONCEPT_MOEILIJKHEDEN.indexOf(a)
    ? 'moeilijker'
    : 'makkelijker';
}

/**
 * Per overgang tussen twee opeenvolgende niveaus (zonder het tentamen) de
 * concepten die veranderen, gegroepeerd naar wat ze worden: erbij (hoorde er
 * eerst niet bij), nu basis, nu gevorderd, nu expert, of valt af. Zo zegt de
 * vergelijking bovenaan wáár de niveaus verschillen, in plaats van dat je het
 * in een tabel vol gelijke rijen moet zoeken. "Makkelijker" zou misleiden: een
 * concept dat op een hoger niveau basis wordt, verwacht je juist van iedereen.
 *
 * @param {import('.').Leerdoelen} leerdoelen uit leesLeerdoelen
 * @returns {{van: object, naar: object, aantal: number, groepen: {soort: string, concepten: {concept: object, was: string | null, eerder: {niveau: object, moeilijkheid: string} | null}[]}[]}[]}
 */
function verschillen(leerdoelen) {
  const niveaus = projectNiveaus(leerdoelen);
  const SOORTEN = ['erbij', ...CONCEPT_MOEILIJKHEDEN, 'valt-af'];
  return niveaus.slice(1).map((naar, i) => {
    const van = niveaus[i];
    /** @type {Record<string, object[]>} */
    const per = Object.fromEntries(SOORTEN.map((s) => [s, []]));
    for (const c of leerdoelen.concepten) {
      const soort = overgang(c, van.id, naar.id);
      if (!soort) continue;
      const was = c.niveau[van.id] ?? null;
      const wordt = c.niveau[naar.id] ?? null;
      const groep = wordt === null ? 'valt-af' : soort === 'nieuw' ? 'erbij' : wordt;
      // Erbij, maar het stond al op een niveau eerder (robotica: continue op
      // 1 en 4, niet op 3): dan is het "weer erbij", niet nieuw.
      const eerdereNiveau =
        soort === 'nieuw'
          ? niveaus
              .slice(0, i)
              .reverse()
              .find((v) => c.niveau[v.id] != null)
          : undefined;
      const eerder = eerdereNiveau
        ? { niveau: eerdereNiveau, moeilijkheid: c.niveau[eerdereNiveau.id] }
        : null;
      per[groep].push({ concept: c, was, eerder });
    }
    const groepen = SOORTEN.filter((s) => per[s].length > 0).map((s) => ({
      soort: s,
      concepten: per[s],
    }));
    return { van, naar, aantal: groepen.reduce((n, g) => n + g.concepten.length, 0), groepen };
  });
}

/**
 * Voor de pagina van een niveau: hoeveel concepten anders zijn dan het niveau
 * ervoor en op deze pagina staan, en hoeveel er afvallen (die staan er niet
 * op). Eerst telde de pagina beide samen: fullstack niveau 3 zei 53, terwijl
 * er 29 een labeltje hadden. Null bij het eerste niveau en bij het tentamen.
 *
 * Een onderwerp dat op het niveau ervoor nog geen enkel concept had, is een
 * nieuw onderwerp, en een onderwerp dat hier geen concept meer heeft, valt
 * af. Hun concepten tellen niet apart mee: op fullstack niveau 3 stond bij
 * elke rij "nieuw", omdat Linux, Veiligheid en Online zetten daar beginnen.
 * Een concept dat terugkomt (`eerder`) telt wel, ook in een nieuw onderwerp.
 *
 * @param {object} leerdoelen uit leesLeerdoelen
 * @param {string} niveau
 * @returns {{van: object, opPagina: number, afgevallen: number, nieuweOnderwerpen: object[], weggevallenOnderwerpen: object[]} | null}
 */
function verschilTelling(leerdoelen, niveau) {
  const v = verschillen(leerdoelen).find((x) => x.naar.id === niveau);
  if (!v) return null;
  const heeft = (o, n) => leerdoelen.concepten.some((c) => c.onderwerp === o.id && c.niveau[n]);
  const nieuweOnderwerpen = leerdoelen.onderwerpen.filter(
    (o) => heeft(o, niveau) && !heeft(o, v.van.id),
  );
  const weggevallenOnderwerpen = leerdoelen.onderwerpen.filter(
    (o) => !heeft(o, niveau) && heeft(o, v.van.id),
  );
  const in_ = (lijst, c) => lijst.some((o) => o.id === c.onderwerp);
  let opPagina = 0;
  let afgevallen = 0;
  for (const { soort, concepten } of v.groepen) {
    for (const { concept, eerder } of concepten) {
      if (soort === 'valt-af') {
        if (!in_(weggevallenOnderwerpen, concept)) afgevallen++;
      } else if (!(soort === 'erbij' && !eerder && in_(nieuweOnderwerpen, concept))) {
        opPagina++;
      }
    }
  }
  return { van: v.van, opPagina, afgevallen, nieuweOnderwerpen, weggevallenOnderwerpen };
}

/** Een opsomming: "Linux", "Linux en Veiligheid", "Linux, Veiligheid en Online zetten". */
function opsomming(namen) {
  return namen.length <= 1 ? namen.join('') : `${namen.slice(0, -1).join(', ')} en ${namen.at(-1)}`;
}

/**
 * De moeilijkheden die een cursus echt gebruikt, als tekst: "basis of
 * gevorderd", of "basis, gevorderd of expert". Een cursus zonder expert
 * noemt hem niet.
 */
function moeilijkhedenTekst(leerdoelen) {
  const gebruikt = CONCEPT_MOEILIJKHEDEN.filter((m) =>
    leerdoelen.concepten.some((c) => Object.values(c.niveau).includes(m)),
  );
  return gebruikt.length <= 1
    ? gebruikt.join('')
    : `${gebruikt.slice(0, -1).join(', ')} of ${gebruikt.at(-1)}`;
}

/**
 * Of een cursus concepten op expert heeft, of met `niveau` alleen op dat
 * niveau. Zo'n niveau zegt op zijn pagina waar expert voor is.
 */
function heeftExpert(leerdoelen, niveau) {
  return leerdoelen.concepten.some((c) =>
    niveau === undefined
      ? Object.values(c.niveau).includes('expert')
      : c.niveau[niveau] === 'expert',
  );
}

/**
 * De kolommen van de cijfertabel: niet aan basis voldaan, basis en gevorderd.
 * Expert heeft geen eigen kolom: het telt voor het cijfer als gevorderd, en
 * dient vooral om te laten zien dat je meer kunt dan het lesmateriaal. Een
 * kolom met dezelfde cijfers als gevorderd suggereerde dat expert een hoger
 * cijfer gaf.
 */
function cijferKolommen(_leerdoelen) {
  return BLOOM.moeilijkheden.filter((m) => m.id !== 'expert');
}

function denkvaardigheid(id) {
  const d = BLOOM.denkvaardigheden.find((x) => x.id === id);
  if (!d) throw new Error(`onbekende denkvaardigheid '${id}'`);
  return d;
}

function moeilijkheid(id) {
  const m = BLOOM.moeilijkheden.find((x) => x.id === id);
  if (!m) throw new Error(`onbekende moeilijkheid '${id}'`);
  return m;
}

/** Het cijfer uit het beoordelingsblad. Expert telt als gevorderd. */
function cijferVoor(bloom, moeilijkheidId) {
  denkvaardigheid(bloom);
  const m = moeilijkheid(moeilijkheidId);
  return BLOOM.cijfers[bloom][m.cijferAls ?? m.id];
}

/** Een cijfer zoals op een rapport: 6,5 en 5,0. */
function cijferTekst(cijfer) {
  return cijfer.toFixed(1).replace('.', ',');
}

/** De zin uit het sjabloon van het beoordelingsblad, ingevuld. */
function sjabloonZin(bloom, moeilijkheidId) {
  const cijfer = cijferVoor(bloom, moeilijkheidId);
  // "voor de moeilijkheid niet aan basis voldaan" is geen zin.
  if (moeilijkheidId === 'niet-aan-basis') {
    return `Ik heb bij jou Bloom niveau ${denkvaardigheid(bloom).label.toLowerCase()} gezien, maar je voldoet nog niet aan basis, en daarbij hoort het cijfer ${cijferTekst(cijfer)}.`;
  }
  return BLOOM.sjabloon
    .replace('$BLOOM_NIVEAU', denkvaardigheid(bloom).label.toLowerCase())
    .replace('$MOEILIJKHEIDSNIVEAU', moeilijkheid(moeilijkheidId).label.toLowerCase())
    .replace('$CIJFER', cijferTekst(cijfer));
}

/**
 * Een voorstel voor de moeilijkheid, volgens de vuistregels van het
 * beoordelingsblad. Een onderwerp haalt een moeilijkheid als er minstens één
 * concept van die moeilijkheid of moeilijker is toegepast; hoe vaak telt
 * niet. Een moeilijkheid is gehaald als elk onderwerp dat er concepten voor
 * heeft hem haalt: gevorderd vraagt gevorderd in HTML én CSS én JavaScript.
 *
 * @param {import('.').OnderwerpTelling[]} perOnderwerp
 * @returns {{moeilijkheid: string, reden: string}}
 */
function moeilijkheidVoorstel(perOnderwerp) {
  const vanaf = (o, i) =>
    CONCEPT_MOEILIJKHEDEN.slice(i).reduce(
      (acc, m) => ({
        used: acc.used + (o[m]?.used ?? 0),
        total: acc.total + (o[m]?.total ?? 0),
      }),
      { used: 0, total: 0 },
    );
  // De namen tussen aanhalingstekens: een groep als Gegevens opslaan of
  // Online zetten liep anders door de zin heen ("bij Online zetten geen
  // concept op expert").
  const lijst = (namen) => opsomming(namen.map((n) => `"${n}"`));

  // Een onderdeel kan voor gevorderd meer groepen vragen (gevorderdInGroepen):
  // dan telt hoeveel groepen een gevorderd concept hebben, niet of er één is.
  const iGevorderd = CONCEPT_MOEILIJKHEDEN.indexOf('gevorderd');
  const teWeinigGroepen = (o, i) => {
    const groepen = o.gevorderdGroepen;
    return i === iGevorderd && groepen && groepen.gehaald < groepen.nodig;
  };
  let gehaald = 'niet-aan-basis';
  let mist = [];
  let groepenMist = [];
  // De onderwerpen die voor de gehaalde moeilijkheid meetelden: een onderwerp
  // zonder concepten op die moeilijkheid telt daar niet mee.
  let geteld = [];
  for (let i = 0; i < CONCEPT_MOEILIJKHEDEN.length; i++) {
    // Voor elke moeilijkheid telt een onderwerp met concepten op precies die
    // moeilijkheid; toegepast mag ook een moeilijker concept zijn (vanaf). Een
    // groep met alleen gevorderde concepten (Accounts bij fullstack) hoeft
    // voor basis dus niets te hebben, en een groep met alleen expert
    // (Uitbreidingen op fullstack niveau 1) telt voor gevorderd niet mee.
    // Eerst telde die daar wel, en vroeg gevorderd op niveau 1 een concept op
    // expert: het nagedane project bleef basis, en één htmx-verzoek maakte
    // het meteen expert.
    const telt = perOnderwerp.filter((o) => (o[CONCEPT_MOEILIJKHEDEN[i]]?.total ?? 0) > 0);
    const zonder = telt.filter((o) => vanaf(o, i).used === 0).map((o) => o.label);
    const teWeinig = telt.filter((o) => vanaf(o, i).used > 0 && teWeinigGroepen(o, i));
    if (telt.length === 0 || zonder.length > 0 || teWeinig.length > 0) {
      mist = zonder;
      groepenMist = teWeinig.flatMap(({ label, gevorderdGroepen: groepen }) =>
        groepen
          ? `bij "${label}" in ${groepen.gehaald} van de ${groepen.nodig} groepen die nodig zijn een concept op gevorderd`
          : [],
      );
      break;
    }
    gehaald = CONCEPT_MOEILIJKHEDEN[i];
    geteld = telt.map((o) => o.label);
    mist = [];
  }

  const volgende = CONCEPT_MOEILIJKHEDEN[CONCEPT_MOEILIJKHEDEN.indexOf(gehaald) + 1];
  const label = (id) => moeilijkheid(id).label.toLowerCase();
  // "Bij elk onderwerp", of bij welke als er niet alle meetelden. Fullstack
  // niveau 3 heeft alleen bij Online zetten expert; "bij elk onderwerp een
  // concept op expert" klopte daar niet.
  const alle = perOnderwerp.filter((o) => vanaf(o, 0).total > 0).length;
  const bijElk = geteld.length < alle ? `Bij ${lijst(geteld)}` : 'Bij elk onderwerp';
  let reden;
  if (gehaald === 'niet-aan-basis') {
    reden =
      mist.length > 0
        ? `Geen concept toegepast bij ${lijst(mist)}.`
        : 'Er zijn geen concepten voor dit niveau.';
  } else if (!volgende) {
    reden = `${bijElk} een concept op expert.`;
  } else if (mist.length > 0 || groepenMist.length > 0) {
    const delen = [
      ...(mist.length > 0 ? [`bij ${lijst(mist)} geen concept op ${label(volgende)}`] : []),
      ...groepenMist,
    ];
    reden = `${bijElk} een concept op ${label(gehaald)}, maar ${opsomming(delen)}.`;
  } else {
    reden = `${bijElk} een concept op ${label(gehaald)}.`;
  }
  return { moeilijkheid: gehaald, reden };
}

module.exports = {
  projectNiveaus,
  onderwerpenOpNiveau,
  projectenOpNiveau,
  aantalProjecten,
  telwoord,
  kolommenVoorOnderwerp,
  overgang,
  verschillen,
  verschilTelling,
  opsomming,
  BLOOM,
  NIVEAUS,
  CONCEPT_MOEILIJKHEDEN,
  VELDEN,
  leesLeerdoelen,
  cijferVoor,
  cijferTekst,
  sjabloonZin,
  moeilijkheidVoorstel,
  moeilijkhedenTekst,
  cijferKolommen,
  heeftExpert,
  denkvaardigheid,
  moeilijkheid,
};
