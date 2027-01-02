// Wat het meetscript in de pagina zelf uitrekent (meet-les-tabs.mjs).
//
// Playwright stuurt zo'n functie als tekst naar Chromium. Hij kan daarom niets
// gebruiken van buiten zichzelf: geen import, geen constante, geen andere
// functie uit dit bestand. Wat hij nodig heeft, komt als argument mee;
// `binnenHetScherm` gaat als tekst mee met de functies die hem gebruiken.
// packages/shared/meet-in-de-pagina.test.ts draait ze in jsdom, met maten
// die de test bepaalt.

// Wat "past" niet ziet: een scherm past ook als de code zijwaarts is
// afgesneden, als een programma in een vak van twaalf regels schuift, of als
// een schema op een tiende van zijn grootte staat. Voor een paneel, en voor
// de tekst van een pagina zonder tabbladen (`.theme-doc-markdown`).
export function binnenHetScherm(wortel) {
  const teZien = (el) =>
    el.getClientRects().length > 0 && !el.closest('[hidden], details:not([open])');
  const vakken = [...wortel.querySelectorAll('pre')].filter(teZien);
  const afgesneden = Math.max(0, ...vakken.map((v) => v.scrollWidth - v.clientWidth));
  // Een regel die naar een volgende regel afbreekt: hij is hoger dan één
  // regel van het blok. En hoe klein de letters zijn geworden om de langste
  // regel te laten passen (pasCode.ts).
  const breekt = vakken.filter((v) => {
    const stijl = getComputedStyle(v);
    const regel = Number.parseFloat(stijl.lineHeight) || Number.parseFloat(stijl.fontSize) * 1.45;
    return [...v.querySelectorAll('.token-line')].some(
      (r) => r.getBoundingClientRect().height > regel * 1.5,
    );
  });
  // Alleen een blok zonder taal (een foutmelding, uitvoer van de terminal)
  // mag afbreken, zoals in een terminal (pasCode.ts); code niet.
  const afgebrokenCode = breekt.filter((v) => !v.classList.contains('language-text')).length;
  const letters = Math.min(
    16,
    ...vakken.map((v) => Number.parseFloat(getComputedStyle(v).fontSize)),
  );
  const schuift = vakken
    .filter((v) => v.scrollHeight - v.clientHeight > 6)
    .map((v) => {
      const regels = v.querySelectorAll('.token-line').length;
      return { regels, zichtbaar: Math.round((regels * v.clientHeight) / v.scrollHeight) };
    });
  // De schaal waarop een plaatje staat; naast zijn tekst staat het passend
  // in een vak (object-fit: contain).
  const plaatjes = [...wortel.querySelectorAll('img')]
    .filter((img) => teZien(img) && img.naturalWidth > 0 && !img.closest('button, a'))
    .map((img) => ({
      schaal: Math.min(img.clientWidth / img.naturalWidth, img.clientHeight / img.naturalHeight),
      groter: img.hasAttribute('data-vergroot'),
    }))
    .filter((p) => p.schaal < 1 / 3);
  // Hoeveel regels een Python-editor laat zien (HighlightedEditor van
  // python-runner, ook de PyRunner van algoritmes): een veld dat past maar
  // twee regels toont, is niet te gebruiken. In algoritmes waren dat er 18.
  const editors = [...wortel.querySelectorAll('textarea[placeholder^="Schrijf hier je Python"]')]
    .filter((t) => teZien(t) && !t.readOnly)
    .map((t) => {
      const regel = Number.parseFloat(getComputedStyle(t).lineHeight) || 21.6;
      const regels = t.value.split('\n').length;
      return { regels, zichtbaar: Math.min(regels, Math.floor((t.clientHeight - 28) / regel)) };
    });
  // De speeltuin van play: de code staat in een CodeMirror naast het spel, en
  // schuift in haar kolom. De hoogte van die kolom volgt het spel; een spel
  // op zijn kleinst mag de code niet tot een paar regels terugbrengen.
  for (const vak of wortel.querySelectorAll('[data-play-veld] [class*="codeSection"]')) {
    const eerste = vak.querySelector('.cm-line');
    if (!teZien(vak) || !eerste) continue;
    const regel = Number.parseFloat(getComputedStyle(eerste).lineHeight) || 21;
    const regels = Math.round(vak.scrollHeight / regel);
    editors.push({ regels, zichtbaar: Math.min(regels, Math.floor(vak.clientHeight / regel)) });
  }
  return {
    editors,
    afgesneden: afgesneden > 6 ? afgesneden : 0,
    afgebroken: breekt.length,
    afgebrokenCode,
    letters: Math.round(letters * 10) / 10,
    schuift,
    klein: plaatjes.length,
    kleinZonderVergroting: plaatjes.filter((p) => !p.groter).length,
  };
}

// Een kop is ook een adres: twee keer hetzelfde id geeft twee schermen
// waarvan een link er maar één opent.
export function dubbeleIdsOpPagina() {
  const aantal = new Map();
  for (const el of document.querySelectorAll('.theme-doc-markdown [id]'))
    aantal.set(el.id, (aantal.get(el.id) ?? 0) + 1);
  return [...aantal].filter(([, n]) => n > 1).map(([id]) => id);
}

/**
 * Hoeveel pixels een scherm onder de rand valt. De onderkant is die van het
 * paneel, of die van het oefenveld dat naast de les staat (<LesNaast>, de
 * oefenterminal van Linux) als dat lager komt.
 */
export function overDeRand(id) {
  const paneel = document.querySelector(`[data-les-tab="${CSS.escape(id)}"]`);
  const r = paneel.getBoundingClientRect();
  const naast = [...paneel.parentElement.children].find((k) => k.hasAttribute('data-les-naast'));
  const n = naast?.getBoundingClientRect();
  const onder =
    n && n.height > 0 && n.left >= r.right - 1 ? Math.max(r.bottom, n.bottom) : r.bottom;
  return Math.round(onder - document.documentElement.clientHeight);
}

/** Alle maten van het scherm dat open staat; `binnen` is binnenHetScherm als tekst. */
export function maatVanScherm([id, binnen]) {
  const paneel = document.querySelector(`[data-les-tab="${CSS.escape(id)}"]`);
  const r = paneel.getBoundingClientRect();
  // Een oefenveld naast de les telt mee (zie overDeRand).
  const naast = [...paneel.parentElement.children].find((k) => k.hasAttribute('data-les-naast'));
  const n = naast?.getBoundingClientRect();
  const onder =
    n && n.height > 0 && n.left >= r.right - 1 ? Math.max(r.bottom, n.bottom) : r.bottom;
  // Wat het scherm zelf inneemt: het paneel zonder de rij Vorige
  // en Volgende en zonder de rij stappen. Daarmee rekent
  // `versplinterd` uit of twee schermen samen passen.
  const metMarge = (el) => {
    if (!el || el.getClientRects().length === 0) return 0;
    const stijl = getComputedStyle(el);
    return (
      el.getBoundingClientRect().height +
      Number.parseFloat(stijl.marginTop) +
      Number.parseFloat(stijl.marginBottom)
    );
  };
  const verder = [...paneel.children].find((k) => k.hasAttribute('data-les-verder'));
  const stappenrij = [...paneel.querySelectorAll('[data-les-stappen] > [role=tablist]')]
    .filter((rij) => !rij.closest('details:not([open])'))
    .find((rij) => rij.getClientRects().length > 0);
  return {
    over: Math.round(onder - document.documentElement.clientHeight),
    inhoud: Math.round(r.height - metMarge(verder) - metMarge(stappenrij)),
    werkvorm:
      document
        .getElementById(`tab-${id}`)
        ?.querySelector('[data-werkvorm]')
        ?.getAttribute('data-werkvorm') ?? '',
    naast: !!n && n.height > 0,
    boven: Math.round(r.top),
    pagina: document.documentElement.scrollHeight - document.documentElement.clientHeight,
    // Niet innerWidth: daar hoort de schuifbalk van de pagina bij, en
    // op een telefoon groeit hij mee met een pagina die te breed is.
    zijwaarts: Math.max(
      0,
      document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
    velden: paneel.querySelectorAll('[data-zaad], [data-play-veld]').length,
    volgendeLes: volgendeLesInBeeld(paneel),
    // Op hoeveel regels de rij stappen staat: een tweede regel kost
    // elk scherm van dat tabblad veertig pixels.
    stapregels: new Set(
      [...paneel.querySelectorAll('[data-stap]')]
        .filter((s) => s.getClientRects().length > 0 && !s.closest('details:not([open])'))
        .map((s) => Math.round(s.getBoundingClientRect().top)),
    ).size,
    ...new Function(`return ${binnen}`)()(paneel),
  };

  // De link naar de volgende les terwijl dit scherm zelf een knop
  // Volgende heeft: die zegt hetzelfde en slaat de rest van de les
  // over.
  function volgendeLesInBeeld(paneel) {
    const knop = [...paneel.querySelectorAll('[data-les-verder] [data-les-volgende]')].some(
      (k) => k.getClientRects().length > 0,
    );
    const link = document.querySelector('.pagination-nav__link--next');
    if (!knop || !link || link.getClientRects().length === 0) return false;
    return link.getBoundingClientRect().top < document.documentElement.clientHeight;
  }
}

/** De maten van een pagina zonder tabbladen, die als geheel op het scherm hoort te passen. */
export function maatZonderTabs(binnen) {
  const tekst = document.querySelector('.theme-doc-markdown');
  return {
    over: Math.round(tekst.getBoundingClientRect().bottom - document.documentElement.clientHeight),
    zijwaarts: Math.max(
      0,
      document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
    ...new Function(`return ${binnen}`)()(tekst),
  };
}

/**
 * Klaar als het scherm `stil` ms stilstaat (zie wachtOpRust in wachten.mjs),
 * en na `max` ms hoe dan ook.
 */
export function staatStil([id, stil, max, langBeeld, ladenMax]) {
  return new Promise((klaar) => {
    const paneel = document.querySelector(`[data-les-tab="${CSS.escape(id)}"]`);
    const DELEN =
      'pre, img, svg, iframe, canvas, video, textarea, table, details, [data-zaad], [data-play-veld], [data-les-veld], .cm-editor';
    const stand = () => {
      const d = document.documentElement;
      const r = paneel.getBoundingClientRect();
      const delen = [];
      for (const el of paneel.querySelectorAll(DELEN)) {
        const maat = el.getBoundingClientRect();
        if (maat.width === 0 && maat.height === 0) continue;
        delen.push(Math.round(maat.width), Math.round(maat.height), el.scrollWidth);
        if (el.tagName === 'PRE') delen.push(getComputedStyle(el).fontSize);
      }
      return [
        d.scrollHeight,
        d.scrollWidth,
        Math.round(r.bottom),
        Math.round(r.width),
        ...delen,
      ].join('|');
    };
    const geladen = () =>
      document.fonts.status === 'loaded' &&
      [...paneel.querySelectorAll('img')].every(
        (img) => img.complete || img.getClientRects().length === 0,
      );
    const laadt = () =>
      [...paneel.querySelectorAll('[data-status="laden"]')].some(
        (el) => el.getClientRects().length > 0,
      );
    const begin = performance.now();
    let vorige = stand();
    let sinds = begin;
    let laatste = begin;
    const kijk = () => {
      const nu = performance.now();
      const s = stand();
      // Iets veranderd, of de pagina was zo druk dat dit beeld op zich
      // liet wachten: dan is het niet stil geweest.
      if (s !== vorige || nu - laatste > langBeeld) {
        vorige = s;
        sinds = nu;
      }
      laatste = nu;
      const bezig = laadt();
      if (bezig) sinds = nu;
      if ((nu - sinds >= stil && geladen()) || nu - begin >= (bezig ? ladenMax : max)) klaar();
      else requestAnimationFrame(kijk);
    };
    requestAnimationFrame(kijk);
  });
}

/** Op hoeveel regels de rij tabbladen staat. */
export function regelsTabrij() {
  const boven = [...document.querySelectorAll('[data-tab]')].map((t) =>
    Math.round(t.getBoundingClientRect().top),
  );
  return new Set(boven).size;
}

/** Hoeveel procent van de breedte naast de lessenlijst de les gebruikt. */
export function breedteVanDeLes() {
  const kolom = document.querySelector('[class*="docItemCol"]');
  return kolom ? Math.round((100 * kolom.clientWidth) / kolom.parentElement.clientWidth) : null;
}
