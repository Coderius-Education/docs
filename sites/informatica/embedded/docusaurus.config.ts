import { createConfig } from '@coderius/shared/config';
import { REPO_URL, repoEditUrl } from '@coderius/shared/sites';

export default createConfig({
  title: 'Embedded Programmeren — Coderius',
  tagline: 'Van knipperende LED tot STM32: leer microcontrollers programmeren',
  siteId: 'embedded',
  projectName: 'embedded-docs',
  matomoSiteId: 13,
  // Elke ##-sectie van een pagina is een tabblad (zie de root-CLAUDE.md).
  // De lessen zijn kort: een pagina die in haar geheel op één scherm past,
  // krijgt geen tabbladen, net als in de editor-cursus. Een tabblad
  // `## Stap 2: De code` heet in de rij naar zijn naam, "De code". Een
  // inleiding van twee alinea's opent het scherm erna als dat past.
  lesTabs: { eenScherm: true, stapNaam: true, volScherm: true },

  description:
    'Leer embedded programmeren: van je eerste blink-LED in de Arduino IDE tot het configureren van IO en interfaces op een STM32. Simuleer alles in je browser.',
  keywords:
    'arduino leren, platformio tutorial, stm32 blue pill, embedded programmeren, microcontroller beginners, arduino uno blink, stm32 gpio, wokwi simulator',

  markdown: { hooks: { onBrokenMarkdownLinks: 'throw' } },

  presets: [
    [
      'classic',
      {
        docs: {
          sidebarPath: './sidebars.ts',
          editUrl: repoEditUrl('embedded'),
        },
        blog: false,
        theme: { customCss: './src/css/custom.css' },
      },
    ],
  ],

  themeConfig: {
    image: 'img/logo.svg',
    navbar: {
      items: [
        {
          type: 'docSidebar',
          sidebarId: 'tutorialSidebar',
          position: 'left',
          label: 'Begin hier!',
        },
        { to: '/cheatsheet', label: 'Cheatsheet', position: 'left' },
        {
          to: '/docs/er-gaat-iets-mis/upload-mislukt',
          label: 'Er gaat iets mis',
          position: 'left',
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
    prism: {
      additionalLanguages: ['arduino', 'cpp', 'ini', 'bash'],
    },
  },
});
