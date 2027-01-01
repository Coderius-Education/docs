import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { createConfig } from '@coderius/shared/config';
import { REPO_URL } from '@coderius/shared/sites';
import sidebars from './sidebars';
import { omleidingen } from './src/data/omleidingen';
import { remarkEditorLinks } from './src/editorlink/remark';

// <Routekaart> leest de sidebar met useDocsSidebar() uit
// '@docusaurus/plugin-content-docs/client'. pnpm heeft meerdere kopieën van dat
// package; vanuit src/ kwam een andere kopie dan die van theme-classic, en dan
// zit de hook buiten de <DocsSidebarProvider> van het thema en faalt de build.
// Deze alias stuurt elke import naar de kopie die theme-classic gebruikt.
const require = createRequire(import.meta.url);
const themeClassic = require.resolve('@docusaurus/theme-classic', {
  paths: [require.resolve('@docusaurus/preset-classic')],
});
const docsClient = require.resolve('@docusaurus/plugin-content-docs/client', {
  paths: [themeClassic],
});
const eenDocsClient = () => ({
  name: 'een-docs-client',
  configureWebpack: () => ({
    resolve: { alias: { '@docusaurus/plugin-content-docs/client$': docsClient } },
  }),
});

export default createConfig({
  title: 'Fullstack met FastAPI — Coderius',
  tagline: 'Leer hier een Python back-end toe te voegen aan je website',
  siteId: 'fullstack',
  projectName: 'fullstack-docs',
  matomoSiteId: 11,

  description:
    'Leer een back-end bouwen met FastAPI (Python). Van frontend naar database, direct in je browser.',
  keywords: 'fastapi leren, fullstack python, backend leren beginners, sqlite database python',

  // Elke ##-sectie van een les is een tabblad, elke ### in een sectie een stap
  // (root-CLAUDE.md, Les-tabbladen). Met `stapNaam` heet `## Stap 1: Open VS
  // Code` in de rij "Open VS Code".
  lesTabs: { volScherm: true, stapNaam: true },

  // Oude adressen van verhuisde lessen sturen door; de lijst en de reden staan
  // in src/data/omleidingen.ts.
  omleidingen,

  // @coderius/checker levert de gedeelde 'nakijken'-validator (TSX-bron).
  sharedPackages: ['@coderius/shared', '@coderius/checker'],

  plugins: [eenDocsClient],

  presets: [
    [
      'classic',
      {
        docs: {
          sidebarPath: './sidebars.ts',
          // "Open in de editor" onder elke hele FastAPI-app (src/editorlink).
          beforeDefaultRemarkPlugins: [
            [
              remarkEditorLinks,
              { docsDir: fileURLToPath(new URL('./docs', import.meta.url)), sidebars },
            ],
          ],
        },
        blog: false,
        theme: { customCss: './src/css/custom.css' },
      },
    ],
  ],

  themeConfig: {
    navbar: {
      items: [
        { type: 'docSidebar', sidebarId: 'apiSidebar', position: 'left', label: 'FastAPI' },
        {
          type: 'docSidebar',
          sidebarId: 'veiligheidSidebar',
          position: 'left',
          label: 'Veiligheid',
        },
        {
          type: 'docSidebar',
          sidebarId: 'onlineSidebar',
          position: 'left',
          label: 'Online zetten',
        },
        { type: 'docSidebar', sidebarId: 'unpluggedSidebar', position: 'left', label: 'Unplugged' },
        // Naslag staat samen onder Hulp: met elf losse items paste de menubalk
        // op 1280 pixels maar net, en op een iPad niet
        // (packages/shared/navbar-breedte.test.ts).
        {
          type: 'dropdown',
          label: 'Hulp',
          position: 'left',
          items: [
            { type: 'doc', docId: 'starten', label: 'Hoe start ik?' },
            { type: 'doc', docId: 'cheatsheet', label: 'Cheatsheet' },
            { type: 'doc', docId: 'troubleshooting', label: 'Er gaat iets mis' },
            { to: '/project-checken', label: 'Project checken' },
          ],
        },
        {
          href: REPO_URL,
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
