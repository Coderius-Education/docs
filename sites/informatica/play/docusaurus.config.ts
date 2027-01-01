import { createConfig } from '@coderius/shared/config';
import { repoEditUrl } from '@coderius/shared/sites';

const projectName = 'play-docs';

export default createConfig({
  title: 'Coderius Play',
  tagline: 'Leer nog beter Python door het maken van games',
  siteId: 'play',
  // Elke ##-sectie van een les is een tabblad (zie de root-CLAUDE.md).
  // Een tabblad `## Stap 2: De batjes` heet in de rij "De batjes" (zoals Godot).
  lesTabs: { stapNaam: true },
  projectName,
  matomoSiteId: 5,
  // @coderius/shared is de standaard; @coderius/checker levert de nakijker.
  sharedPackages: ['@coderius/shared', '@coderius/checker'],
  trailingSlash: false,
  clientModules: ['./src/sitebasis-setup.js'],

  description:
    'Leer nog beter Python door het maken van games met pygame. Gratis cursus met speloefeningen direct in je browser.',
  keywords:
    'python games, pygame leren, python spel maken, coderius play, game development python beginners',

  markdown: { hooks: { onBrokenMarkdownLinks: 'throw' } },

  presets: [
    [
      'classic',
      {
        docs: {
          sidebarPath: './sidebars.js',
          editUrl: repoEditUrl('play'),
        },
        blog: false,
        theme: { customCss: './src/css/custom.css' },
      },
    ],
  ],

  plugins: [
    [
      '@docusaurus/plugin-pwa',
      {
        debug: false,
        offlineModeActivationStrategies: ['appInstalled', 'standalone', 'queryString'],
        swCustom: require.resolve('./src/sw.js'),
        // Geen pyodide/ in de precache. De speeltuin vraagt die bestanden met
        // ?v=<versie> (wielen.js), en src/sw.js cachet ze zo per versie. Stonden
        // pyodide.js, pyodide.asm.js en het lock-bestand ook in de precache,
        // dan haalde een geïnstalleerde app daar 1,2 MB van op die nooit werd
        // gebruikt, en antwoordde de fetch-handler van de PWA (die de ?v=
        // weglaat) nog eens op een verzoek waar de route van sw.js al op
        // antwoordde: een InvalidStateError per bestand. De standaard
        // (**/node_modules/**/*) blijft erbij.
        //
        // Ook niet de twee manifesten voor docs-management: daar staat de
        // commit van de build in, dus hun revisie in sw.js was bij elke
        // commit anders. Zo kreeg elke leerling bij elke deploy een nieuwe
        // service worker, ook als er aan de cursus niets veranderde, en was
        // geen build van play gelijk aan een vorige (build-hash.js). Een
        // leerling heeft ze offline niet nodig.
        injectManifestConfig: {
          globIgnores: [
            '**/node_modules/**/*',
            'pyodide/**',
            'effective-settings.json',
            'sidebar-manifest.json',
          ],
        },
        pwaHead: [
          { tagName: 'link', rel: 'icon', href: '/img/merk/play-tegel.svg' },
          { tagName: 'meta', name: 'theme-color', content: '#1a1a2e' },
        ],
      },
    ],
  ],

  themeConfig: {
    navbar: {
      items: [
        { type: 'doc', docId: 'eerste-keer-python/IA', position: 'left', label: 'Begin hier!' },
        { to: '/docs/pygame-ce/je_eerste_programma', label: 'pygame-ce', position: 'left' },
        { to: '/speeltuin', label: 'Speeltuin', position: 'left' },
        { to: '/spel-checken', label: 'Spel checken', position: 'left' },
        // Naslag staat samen onder Hulp. Met negen losse items stonden er op
        // 1280 en 1366 pixels drie op twee regels, en viel de naam van de
        // cursus weg (packages/shared/navbar-breedte.test.ts).
        {
          type: 'dropdown',
          label: 'Hulp',
          position: 'left',
          items: [
            { to: '/docs/cheatsheet', label: 'Cheatsheet' },
            { to: '/er_gaat_iets_mis', label: 'Foutmeldingen' },
            {
              to: '/docs/cheatsheet#play-package',
              label: 'Nieuw: v3.5',
              // Anders lichten op de cheatsheet twee regels op als "hier ben je".
              activeBaseRegex: '^$',
            },
            { to: '/docs/voor-de-docent/bug', label: 'Foutje gevonden?' },
          ],
        },
        {
          // Bewust de play-library en niet de docs-monorepo: op deze site is de
          // software zelf wat een lezer op GitHub zoekt. Zie ook
          // /docs/voor-de-docent/bug, dat de twee repo's uit elkaar houdt.
          href: 'https://github.com/Coderius-Education/play',
          label: 'GitHub',
          position: 'right',
        },
      ],
    },
    footer: {
      style: 'dark',
      links: [],
    },
  },
});
