import { createConfig } from '@coderius/shared/config';
import { repoEditUrl } from '@coderius/shared/sites';

export default createConfig({
  title: 'Meesterproef',
  tagline: 'Sluit het vak af met een eigen project',
  siteId: 'meesterproef',
  projectName: 'meesterproef-docs',

  description:
    'De meesterproef: een eigen project aan het eind van het vak Informatica. Kies een leerdoel of een maakdoel, begeleid of op avontuur.',

  presets: [
    [
      'classic',
      {
        docs: {
          sidebarPath: './sidebars.ts',
          editUrl: repoEditUrl('meesterproef'),
        },
        blog: false,
      },
    ],
  ],

  themeConfig: {
    navbar: {
      items: [
        {
          type: 'docSidebar',
          sidebarId: 'tutorialSidebar',
          label: 'De meesterproef',
          position: 'left',
        },
        { to: '/project-bekijken', label: 'Project bekijken', position: 'left' },
      ],
    },
    footer: {
      style: 'dark',
      links: [],
    },
  },
});
