const fs = require('node:fs');
const path = require('node:path');
const { themes: prismThemes } = require('prism-react-renderer');
const prismThema = require('../prism-thema');
const transpileShared = require('../plugins/transpile-shared');
const { plugin: mdxInspringing } = require('../plugins/mdx-inspringing');
const cursussenRoute = require('../plugins/cursussen-route');
const privacyRoute = require('../plugins/privacy-route');
const omleidingenPlugin = require('../plugins/omleidingen');
const matomoPlugin = require('../plugins/matomo');
const remarkSiteLinks = require('../plugins/site-links');
const {
  SITES,
  DOCENTEN_SITES,
  SITES_BY_ID,
  SUBJECTS_BY_ID,
  HOME,
  normalizeUrl,
  siteByUrl,
  sitesOfSubject,
} = require('../sites');
const { CURSUSSEN, DEELPLAATJE } = require('../huisstijl');
const { resolvePackageDir } = transpileShared;
const { loadSettings, applySettings, deepMerge } = require('./managed-settings');
const managedManifest = require('../plugins/managed-manifest');
const sidebarManifest = require('../plugins/sidebar-manifest');
const klasPlugin = require('../plugins/klas');
const geenEmojiPlugin = require('../plugins/geen-emoji');
const oudeOpslagPlugin = require('../plugins/oude-opslag');
const leerdoelenPlugin = require('../plugins/leerdoelen');
const { remarkLesTabs } = require('../plugins/les-tabs');
const begrippenPlugin = require('../plugins/begrippen');
const werkvormenPlugin = require('../plugins/werkvormen');
const { begrippenBestand } = require('../begrippen');
const { controleerRegels } = require('../oude-opslag');
const { gebruiktPyodide, pyodideStaticDir } = require('./pyodide-runtime');
const pyodideCachePlugin = require('../plugins/pyodide-cache');

/**
 * Welke site uit de registry bouwen we? De registry is de bron van waarheid
 * voor host en pad, dus een site noemt alleen zijn id (`siteId`). Voor oudere
 * configs (en docs-management) werkt ook een `url` die de oude of nieuwe URL
 * van een cursus is, en anders de mapnaam: docusaurus draait altijd vanuit de
 * map van de site, en die heet naar het id.
 */
function registrySite(siteId, url) {
  if (siteId) {
    const site = SITES_BY_ID[siteId];
    if (!site) throw new Error(`createConfig: onbekende siteId '${siteId}' (zie sites.js)`);
    return site;
  }
  const norm = normalizeUrl(url);
  if (norm) {
    const site =
      [...SITES, ...DOCENTEN_SITES].find((s) => normalizeUrl(s.legacyUrl) === norm) ||
      siteByUrl(norm) ||
      DOCENTEN_SITES.find((s) => norm === normalizeUrl(s.url));
    if (site) return site;
  }
  return SITES_BY_ID[path.basename(process.cwd())];
}

// De andere cursussen van hetzelfde vak. Voedt de navbar-dropdown, zodat
// cross-site links uit één registry komen; cursussen van een ander vak staan
// op coderius.nl ("Andere vakken").
function otherSites(site) {
  if (!site) return SITES;
  return sitesOfSubject(site.subject).filter((s) => s.id !== site.id);
}

// Absolute paths into deze package — robuust ongeacht waar de site staat.
const SHARED_STATIC = path.join(__dirname, '..', 'static');
const SHARED_CSS = path.join(__dirname, '..', 'css', 'custom.css');
const HUISSTIJL_CSS = path.join(__dirname, '..', 'css', 'huisstijl.css');
const cursusCss = (id) => path.join(__dirname, '..', 'css', 'cursus', `${id}.css`);

// Letters van de huisstijl, zelf gehost via fontsource: geen verzoek naar
// Google vanaf een schoolnetwerk, en ze werken ook offline in de PWA van play.
const LETTER_CSS = [
  require.resolve('@fontsource-variable/atkinson-hyperlegible-next'),
  require.resolve('@fontsource-variable/atkinson-hyperlegible-mono'),
  require.resolve('@fontsource-variable/literata'),
];

/** Het huisstijl-merk van een site uit de registry (cursussen én docentensites). */
function merkVoorSite(site) {
  return site ? CURSUSSEN.find((c) => c.id === site.id) : undefined;
}

// Sommige gedeelde packages (zoals @coderius/editor) brengen hun eigen
// static-assets mee (bijv. de self-hosted Monaco-distributie). Elke shared
// package met een `static`-map wordt automatisch geserveerd door de site.
// Resolutie vanuit de site (process.cwd(): docusaurus draait altijd vanuit de
// site-map), want met pnpm zijn workspace-packages alleen daar zichtbaar.
function packageStaticDirs(packages) {
  const dirs = [];
  for (const name of packages) {
    const pkgDir = resolvePackageDir(name, process.cwd());
    if (!pkgDir) continue;
    const staticDir = path.join(pkgDir, 'static');
    if (fs.existsSync(staticDir)) dirs.push(staticDir);
  }
  return dirs;
}

// Dedupliceer op realpath: SHARED_STATIC en de static-map van
// @coderius/shared (via packageStaticDirs) zijn hetzelfde pad via een symlink.
function uniqueDirs(dirs) {
  const seen = new Set();
  const result = [];
  for (const dir of dirs) {
    let key = dir;
    try {
      key = fs.realpathSync(dir);
    } catch {
      // niet-bestaand pad (zoals het relatieve 'static'): gebruik zoals-is
    }
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(dir);
  }
  return result;
}

// Zet de gedeelde merk-CSS vóór de eventuele site-eigen customCss in het classic
// preset: eerst de huisstijl, dan de gedeelde regels, dan de kleur van de cursus.
function withSharedCustomCss(presets, merk) {
  return (presets || []).map((entry) => {
    if (!Array.isArray(entry)) return entry;
    const [name, opts] = entry;
    if (name !== 'classic' || !opts) return entry;
    const theme = { ...opts.theme };
    const existing = theme.customCss;
    const local = existing == null ? [] : Array.isArray(existing) ? existing : [existing];
    theme.customCss = [HUISSTIJL_CSS, SHARED_CSS, ...(merk ? [cursusCss(merk.id)] : []), ...local];
    return [name, { ...opts, theme }];
  });
}

// Hangt de site:-linkplugin vooraan in beforeDefaultRemarkPlugins van elke
// content-plugin: docs, pages en blog van het classic preset, plus losse
// docs-instanties (robotica heeft er twee extra). Docusaurus kent geen globale
// remark-optie, en de plugin moet vóór de eigen linkverwerking draaien.
const CONTENT_PLUGIN = /(^|[/-])(plugin-)?content-(docs|pages|blog)$/;

function metSiteLinks(opts, siteId) {
  const eigen = opts?.beforeDefaultRemarkPlugins || [];
  return { ...opts, beforeDefaultRemarkPlugins: [[remarkSiteLinks, { siteId }], ...eigen] };
}

function withSiteLinks(presets, plugins, siteId) {
  return {
    presets: (presets || []).map((entry) => {
      if (!Array.isArray(entry)) return entry;
      const [name, opts] = entry;
      if (name !== 'classic' && !/preset-classic$/.test(name)) return entry;
      const next = { ...opts };
      for (const key of ['docs', 'pages', 'blog']) {
        if (next[key] === false) continue;
        next[key] = metSiteLinks(next[key], siteId);
      }
      return [name, next];
    }),
    plugins: (plugins || []).map((entry) => {
      const name = Array.isArray(entry) ? entry[0] : entry;
      if (typeof name !== 'string' || !CONTENT_PLUGIN.test(name)) return entry;
      return [name, metSiteLinks(Array.isArray(entry) ? entry[1] : {}, siteId)];
    }),
  };
}

// Begrippen (plugins/begrippen.js): bij een site met src/begrippen.json komt
// de remark-stap die een begrip een tooltip geeft achteraan in de docs van het
// classic preset. Achteraan, want Docusaurus heeft dan zijn eigen stappen
// gedaan (<details> heet dan <Details>, de links zijn omgezet).
function metBegrippen(presets, siteDir) {
  const bestand = begrippenBestand(siteDir);
  if (!fs.existsSync(bestand)) return presets;
  return presets.map((entry) => {
    if (!Array.isArray(entry)) return entry;
    const [name, opts] = entry;
    if ((name !== 'classic' && !/preset-classic$/.test(name)) || !opts?.docs) return entry;
    const docsDir = path.resolve(siteDir, opts.docs.path ?? 'docs');
    const remark = [begrippenPlugin.remarkBegrippen, { bestand, docsDir }];
    const docs = { ...opts.docs, remarkPlugins: [...(opts.docs.remarkPlugins || []), remark] };
    return [name, { ...opts, docs }];
  });
}

// Les-tabbladen (plugins/les-tabs.js): met `lesTabs: true` wikkelt een
// remark-stap elke `##`-sectie van een les in een tabblad. Helemaal achteraan
// in de docs van het classic preset, ook na de begrippen: die stap slaat een
// component over, en zou in een paneel dus geen begrip meer markeren.
//
// `lesTabs: { eenScherm: true }` zet ze ook aan, met de keuze dat een pagina
// die in haar geheel op één scherm past geen tabbladen krijgt (de
// editor-cursus, met stappen van tien regels).
const lesTabsOpties = (aan) => (aan && typeof aan === 'object' ? aan : {});
// Zonder opties de plugin zelf, zoals met `lesTabs: true` altijd al.
const metOpties = (plugin, aan) =>
  Object.keys(lesTabsOpties(aan)).length ? [plugin, lesTabsOpties(aan)] : plugin;
// Een cursus met tabbladen heeft geen link "Bewerk deze pagina": hij stond
// onder elk scherm, en elke pixel daar gaat van de les af. Een site kan hem
// niet terugzetten; de bron staat in de repo.
const zonderBewerken = ({ editUrl, ...opts }) => opts;
function metLesTabs(presets, aan) {
  if (!aan) return presets;
  return presets.map((entry) => {
    if (!Array.isArray(entry)) return entry;
    const [name, opts] = entry;
    if ((name !== 'classic' && !/preset-classic$/.test(name)) || !opts?.docs) return entry;
    const docs = {
      ...zonderBewerken(opts.docs),
      remarkPlugins: [...(opts.docs.remarkPlugins || []), metOpties(remarkLesTabs, aan)],
    };
    return [name, { ...opts, docs }];
  });
}

// Een site met meer dan één docs-plugin (robotica: de Lego-auto en de Golfbot
// naast de docs van het preset) heeft de lessen ook daar. Zonder deze stap
// kregen alleen de pagina's van het preset tabbladen.
const DOCS_PLUGIN = /(^|[/-])(plugin-)?content-docs$/;
function metLesTabsInPlugins(plugins, aan) {
  if (!aan) return plugins;
  return (plugins || []).map((entry) => {
    if (!Array.isArray(entry) || typeof entry[0] !== 'string' || !DOCS_PLUGIN.test(entry[0]))
      return entry;
    const [name, opts = {}] = entry;
    return [
      name,
      {
        ...zonderBewerken(opts),
        remarkPlugins: [...(opts.remarkPlugins || []), metOpties(remarkLesTabs, aan)],
      },
    ];
  });
}

/**
 * Docusaurus Faster, op twee onderdelen na:
 *  - swcHtmlMinimizer: die laat aanhalingstekens weg (`href=/python/…`), en
 *    de CI-controle op links tussen cursussen (controleer-cross-links.mjs)
 *    leest `href="…"`. Met die minifier controleerde hij stil niets meer.
 *  - rspackPersistentCache: een build uit de cache scheelt maar een paar
 *    seconden op een koude rspack-build, en geeft andere chunk-namen dan een
 *    koude build. Koud is elke build byte voor byte gelijk.
 * lightningcss houdt de volgorde van de CSS-regels uit de bron aan. De
 * minifier van webpack (clean-css met restructureRules) verplaatste regels:
 * zo verloor de actieve knop van de web-editor van zijn gewone stijl.
 */
const FASTER = {
  swcJsLoader: true,
  swcJsMinimizer: true,
  swcHtmlMinimizer: false,
  lightningCssMinimizer: true,
  mdxCrossCompilerCache: true,
  rspackBundler: true,
  rspackPersistentCache: false,
  ssgWorkerThreads: true,
};

/**
 * Bouwt een volledige Docusaurus-config uit de site-specifieke onderdelen plus
 * de gedeelde standaarden. Wat een site meegeeft wint; de factory zorgt voor:
 *  - gedeelde brand-assets via staticDirectories (img/merk/: merk, tegel en
 *    woordmerk per cursus, gegenereerd uit huisstijl/)
 *  - navbar-merk, naam en favicon van de cursus uit de huisstijl
 *  - gedeelde merk-CSS vóór de site-CSS
 *  - de footer op één regel: cursuslinks, de licentie (CC BY-NC 4.0), Coderius
 *  - transpilatie van @coderius/* workspace-componenten
 *  - static-mappen van sharedPackages worden automatisch mee-geserveerd
 *  - de Pyodide-runtime onder <baseUrl>pyodide/, uit node_modules, voor een
 *    site met `pyodide` als dependency (pyodide-runtime.js)
 *  - sensible defaults (i18n nl, onBrokenLinks throw, future.v4, prism-thema)
 *
 * Handige extra's: geef `description`/`keywords` mee i.p.v. zelf headTags te
 * schrijven, en `omleidingen` ([{ van, naar }]) als een les verhuist: op elk
 * oud adres komt dan na de build een pagina die doorstuurt. Bewaarde de
 * cursus op zijn oude subdomein iets in de browser, geef dan `oudeOpslag` mee
 * (zie oude-opslag.js): de leerling kan dat werk dan overzetten.
 */
/**
 * Heeft de site een eigen service worker (@docusaurus/plugin-pwa)? Uit zijn
 * plugins, ook als naam van een opgelost pad, of uit zijn package.json: wie
 * de PWA als dependency heeft, gebruikt hem (play).
 */
function heeftPwa(plugins, siteDir) {
  const naam = (p) => (Array.isArray(p) ? p[0] : p);
  if ((plugins || []).some((p) => typeof naam(p) === 'string' && naam(p).includes('plugin-pwa')))
    return true;
  const pad = path.join(siteDir, 'package.json');
  if (!fs.existsSync(pad)) return false;
  const pkg = JSON.parse(fs.readFileSync(pad, 'utf8'));
  return Boolean(
    pkg.dependencies?.['@docusaurus/plugin-pwa'] || pkg.devDependencies?.['@docusaurus/plugin-pwa'],
  );
}

function createConfig(course = {}) {
  const managed = loadSettings(process.cwd());
  const site = managed ? applySettings(course, managed, process.cwd()) : course;
  const {
    sharedPackages = ['@coderius/shared'],
    description,
    keywords,
    headTags,
    themeConfig: siteThemeConfig,
    presets,
    plugins,
    staticDirectories,
    future,
    matomoSiteId,
    omleidingen,
    oudeOpslag,
    lesTabs,
    siteId,
    ...rest
  } = site;

  // Host en pad uit de registry: https://informatica.coderius.nl + /python/.
  // Dat is niet overschrijfbaar; een cursus die ergens anders wil staan, past
  // sites.js aan, zodat links, scripts en hosting het eens blijven.
  const registry = registrySite(siteId, rest.url);
  const vak = registry && SUBJECTS_BY_ID[registry.subject];
  if (registry) {
    rest.url = vak.url;
    rest.baseUrl = `/${registry.path}/`;
  }

  if (oudeOpslag) {
    // Werk van het oude subdomein overzetten kan alleen als er een was.
    if (!registry?.legacyUrl) {
      throw new Error(`oudeOpslag: ${registry?.id ?? siteId} had geen eigen subdomein`);
    }
    controleerRegels(oudeOpslag);
  }

  // Leerdoelen (plugins/leerdoelen.js): elke site met src/leerdoelen.json
  // krijgt /leerdoelen (met de uitleg van Bloom), een pagina per niveau en een
  // link in de footer.
  const heeftLeerdoelen = fs.existsSync(leerdoelenPlugin.leerdoelenBestand(process.cwd()));

  const seoTags = [];
  if (description)
    seoTags.push({ tagName: 'meta', attributes: { name: 'description', content: description } });
  if (keywords)
    seoTags.push({ tagName: 'meta', attributes: { name: 'keywords', content: keywords } });

  const merk = merkVoorSite(registry);
  const themeConfig = deepMerge(
    {
      colorMode: { respectPrefersColorScheme: true },
      // Licht github, donker dracula met de getallen in dezelfde kleur (prism-thema.js).
      prism: { theme: prismThema.licht, darkTheme: prismThema.donker },
      // Rechter inhoudsopgave toont standaard alleen H2-koppen. Een site mag dit
      // overschrijven via themeConfig.tableOfContents.
      tableOfContents: { minHeadingLevel: 2, maxHeadingLevel: 2 },
      // De lijst met lessen links is in te klappen (de knop onderaan de
      // lijst). Op 1280 pixels neemt hij 300 van de breedte; ingeklapt blijft
      // er een strook van 30 over en is de les 1218 pixels breed in plaats
      // van 948. Standaard staat hij open: wie hem dichtklapt, kiest dat zelf.
      docs: { sidebar: { hideable: true } },
      // Het plaatje bij een gedeelde link (WhatsApp, Teams), uit de huisstijl.
      ...(merk ? { image: DEELPLAATJE } : {}),
    },
    siteThemeConfig || {},
  );
  // Validate only after shared defaults, course settings and managed overrides
  // have merged: a partial override must use the actual inherited other bound.
  const { minHeadingLevel, maxHeadingLevel } = themeConfig.tableOfContents || {};
  if (
    ![minHeadingLevel, maxHeadingLevel].every(
      (value) => Number.isInteger(value) && value >= 2 && value <= 6,
    )
  ) {
    throw new Error(
      'themeConfig.tableOfContents: minHeadingLevel and maxHeadingLevel must be integers between 2 and 6',
    );
  }
  if (minHeadingLevel > maxHeadingLevel) {
    throw new Error(
      `themeConfig.tableOfContents: effective minHeadingLevel (${minHeadingLevel}) must not exceed effective maxHeadingLevel (${maxHeadingLevel})`,
    );
  }
  for (const key of ['theme', 'darkTheme']) {
    const value = themeConfig.prism?.[key];
    if (typeof value === 'string') {
      if (!prismThemes[value]) throw new Error(`Unknown Prism theme ${value}`);
      themeConfig.prism[key] = prismThemes[value];
    }
  }
  const linkbaar = withSiteLinks(
    metLesTabs(metBegrippen(presets, process.cwd()), lesTabs),
    metLesTabsInPlugins(plugins, lesTabs),
    registry?.id,
  );
  const heeftBegrippen = fs.existsSync(begrippenBestand(process.cwd()));
  const others = otherSites(registry);

  // Footer: één regel op elke pagina (theme/Footer). Links de cursus: de
  // leerdoelen, de docentenhandleiding en wat de site zelf in zijn footer zet;
  // in het midden de licentie als klein plaatje; rechts Coderius. Twee kolommen
  // in de config, zodat Docusaurus hem valideert; de kolomtitels toont de
  // footer niet. Een site kan geen eigen copyright meer zetten: de licentie is
  // overal CC BY-NC 4.0 (zie org-handbook), en een bronvermelding hoort bij de
  // les die de bron gebruikt.
  const { copyright: _eigen, ...footer } = { style: 'dark', ...(themeConfig.footer ?? {}) };
  const vanSite = (footer.links ?? []).flatMap((kol) => kol.items ?? [kol]);
  const cursus = [
    ...(heeftLeerdoelen ? [{ label: 'Leerdoelen', to: '/leerdoelen' }] : []),
    { label: 'Docenten', to: '/docenten' },
    ...vanSite.filter(
      (item) =>
        item.href !== HOME.url && !['/privacy', '/leerdoelen', '/docenten'].includes(item.to),
    ),
  ];
  const coderius = [
    { label: 'coderius.nl', href: HOME.url },
    { label: 'Privacy', to: '/privacy' },
    // Werk van het oude subdomein ophalen, voor wie het zoekt.
    ...(oudeOpslag ? [{ label: 'Werk van het oude adres', to: '/overzetten' }] : []),
  ];
  footer.links = [
    { title: registry?.label ?? 'Cursus', items: cursus },
    { title: HOME.label, items: coderius },
  ];
  themeConfig.footer = footer;

  // Navbar: één "Cursussen"-dropdown (rechts) om naar een andere cursus van
  // hetzelfde vak te springen, plus het overzicht op /cursussen en een link
  // naar coderius.nl voor de andere vakken.
  const navbar = themeConfig.navbar ? { ...themeConfig.navbar } : {};
  // Merk en naam uit de huisstijl, tenzij de site (of docs-management) er
  // bewust een eigen zet.
  if (merk) {
    if (!navbar.logo) {
      navbar.logo = {
        alt: `Coderius ${merk.label}`,
        src: `img/merk/${merk.id}.svg`,
        srcDark: `img/merk/${merk.id}-donker.svg`,
        width: 32,
        height: 32,
      };
    }
    if (navbar.title === undefined) navbar.title = merk.label;
  }
  navbar.items = [
    ...(navbar.items || []).filter(
      (item) =>
        item.to !== '/docenten' && !(item.type === 'dropdown' && item.label === 'Cursussen'),
    ),
    // Elke site heeft een docentenhandleiding op /docenten (zie stijlgids §15).
    { to: '/docenten', label: 'Docenten', position: 'right' },
    {
      type: 'dropdown',
      label: 'Cursussen',
      position: 'right',
      items: [
        ...others.map((s) => ({ label: s.label, href: s.url })),
        { label: 'Alle cursussen', to: '/cursussen' },
        { label: 'Andere vakken', href: HOME.url },
      ],
    },
  ];
  themeConfig.navbar = navbar;

  return {
    // ---- gedeelde standaarden (site mag overschrijven via ...rest) ----
    favicon: merk ? `img/merk/${merk.id}-tegel.svg` : 'img/favicon.ico',
    baseUrl: '/',
    organizationName: 'Coderius-Education',
    onBrokenLinks: 'throw',
    // v4-compat aan, en Docusaurus Faster (rspack, swc, lightningcss): een
    // koude build is drie tot zeven keer zo snel als met webpack (robotica
    // 61 s tegen 13 s), en de pagina's zijn gelijk (de DOM van elke pagina
    // van alle veertien sites, op de namen van de assets na). Twee
    // onderdelen staan bewust uit, zie FASTER bovenaan. `faster` komt na
    // `...future`, zodat een site hem niet kan overschrijven: met
    // `faster: true` stond de html-minifier van swc weer aan, voor alleen die
    // site.
    future: { v4: true, ...future, faster: FASTER },
    i18n: { defaultLocale: 'nl', locales: ['nl'] },
    ...rest,
    // ---- door de factory beheerd (niet overschrijfbaar via ...rest) ----
    headTags: headTags || (seoTags.length ? seoTags : undefined),
    // De site-id uit de registry, voor componenten die per site opslaan
    // (storageKey in opslag.js): alle cursussen van een vak delen één origin.
    customFields: {
      ...(rest.customFields || {}),
      ...(registry ? { siteId: registry.id } : {}),
      ...(oudeOpslag ? { oudeOpslag } : {}),
    },
    // De Pyodide-runtime komt uit node_modules (pyodide-runtime.js), naast de
    // wheels in static/pyodide/ van de site; ook als een site eigen
    // staticDirectories meegeeft.
    staticDirectories: [
      ...(staticDirectories ||
        uniqueDirs(['static', SHARED_STATIC, ...packageStaticDirs(sharedPackages)])),
      ...[pyodideStaticDir(process.cwd())].filter(Boolean),
    ],
    presets: withSharedCustomCss(linkbaar.presets, merk),
    clientModules: [
      ...LETTER_CSS,
      // Code heel op één regel, ook op een pagina zonder tabbladen (de
      // cheatsheet): zie components/LesTabs/pasCode.ts.
      ...(lesTabs
        ? [path.join(__dirname, '..', 'components', 'LesTabs', 'codeOpElkePagina.ts')]
        : []),
      ...(rest.clientModules || []),
    ],
    plugins: [
      ...linkbaar.plugins,
      ...(managed ? [[managedManifest, { settings: managed }]] : []),
      // Klassen (docs-management): hoofdstukkenlijst voor docenten, en de
      // klasweergave in de sidebar voor leerlingen.
      sidebarManifest,
      klasPlugin,
      // De emoji-herkenning van Docusaurus draait niet op elke browser
      // die wij beloven (plugins/geen-emoji.js).
      geenEmojiPlugin,
      [transpileShared, { packages: sharedPackages }],
      mdxInspringing,
      cursussenRoute,
      privacyRoute,
      [matomoPlugin, { siteId: matomoSiteId }],
      ...(omleidingen?.length ? [[omleidingenPlugin, { omleidingen }]] : []),
      ...(oudeOpslag ? [[oudeOpslagPlugin, { siteId: registry?.id, regels: oudeOpslag }]] : []),
      ...(heeftLeerdoelen ? [[leerdoelenPlugin, { siteId: registry?.id }]] : []),
      ...(heeftBegrippen ? [begrippenPlugin] : []),
      // Bij les-tabbladen: per les de werkvormen, voor de docentenhandleiding
      // (plugins/werkvormen.js).
      ...(lesTabs ? [metOpties(werkvormenPlugin, lesTabs)] : []),
      // De Pyodide van de site in een eigen cache (plugins/pyodide-cache.js),
      // behalve waar een PWA dat al doet (play).
      ...(gebruiktPyodide(process.cwd()) && !heeftPwa(plugins, process.cwd())
        ? [pyodideCachePlugin]
        : []),
    ],
    themeConfig,
  };
}

module.exports = { createConfig, withSiteLinks, prismThemes, FASTER };
