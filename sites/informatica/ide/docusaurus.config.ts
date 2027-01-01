import { createConfig } from '@coderius/shared/config';

export default createConfig({
  title: 'Online Editor — Coderius',
  tagline: 'Schrijf en draai code direct in je browser',
  siteId: 'ide',
  projectName: 'ide',
  matomoSiteId: 15,

  description:
    'Een gratis browser-IDE voor leerlingen: Python, spellen met play, een API met FastAPI, websites (HTML, CSS en JavaScript) en MicroPython, zonder installatie.',
  keywords:
    'python online editor, html css javascript editor, fastapi online, micropython, browser ide, coderius',

  // Editor-componenten transpileren; hun static-assets (Monaco) worden
  // automatisch mee-geserveerd.
  sharedPackages: ['@coderius/shared', '@coderius/editor', '@coderius/python-runner'],
  clientModules: ['./src/client/runtime-paths.ts'],

  presets: [
    [
      'classic',
      {
        docs: false,
        blog: false,
        theme: { customCss: './src/css/custom.css' },
      },
    ],
  ],

  themeConfig: {
    navbar: {
      items: [
        { to: '/', label: 'Editor', position: 'left' },
        // Projecten van ide.coderius.nl (vóór de verhuizing) meenemen.
        { to: '/overzetten', label: 'Oude projecten', position: 'left' },
      ],
    },
  },
});
