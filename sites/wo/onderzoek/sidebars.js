// @ts-check
// Zie https://docusaurus.io/docs/sidebar voor alle opties.
// Een hoofdstuk begint met zijn overzichtspagina als eerste zichtbare
// item; kleinere mapjes linken via `link` naar hun verbandpagina.

/** @type {import('@docusaurus/plugin-content-docs').SidebarsConfig} */
const sidebars = {
  materiaalSidebar: [
    'intro',
    {
      type: 'category',
      label: 'Typen onderzoek',
      items: ['typen/theorie-vs-ontwerp', 'typen/theoriegericht', 'typen/ontwerpgericht'],
    },
    {
      type: 'category',
      label: 'Onderzoeksvragen',
      items: [
        'vragen/hoofd-en-deelvragen',
        'vragen/hoofdvraag',
        'vragen/deelvragen',
        'vragen/hypothese',
        'vragen/operationaliseren',
      ],
    },
    {
      type: 'category',
      label: 'De spelregels',
      items: [
        'spelregels/de-vier-spelregels',
        'spelregels/betrouwbaar',
        'spelregels/valide',
        'spelregels/interne-validiteit',
        'spelregels/externe-validiteit',
        'spelregels/intern-vs-extern',
        'spelregels/transparant',
        'spelregels/aanvaardbaar',
        'spelregels/auteursrecht',
      ],
    },
    {
      type: 'category',
      label: 'Kennisleer',
      items: [
        'kennisleer/hoe-weet-je-iets',
        {
          type: 'category',
          label: 'Kennis vooraf en achteraf',
          items: ['kennisleer/a-priori', 'kennisleer/a-posteriori', 'kennisleer/vork-van-hume'],
        },
        {
          type: 'category',
          label: 'Soorten kennis',
          items: [
            'kennisleer/objectief',
            'kennisleer/subjectief',
            'kennisleer/intersubjectief',
            'kennisleer/soorten-kennis',
          ],
        },
        {
          type: 'category',
          label: 'Drie posities',
          items: ['kennisleer/scepticisme', 'kennisleer/rationalisme', 'kennisleer/empirisme'],
        },
        'kennisleer/inductieprobleem',
        {
          type: 'category',
          label: 'Denkers',
          items: [
            'kennisleer/denkers',
            'kennisleer/plato',
            'kennisleer/aristoteles',
            'kennisleer/descartes',
            'kennisleer/spinoza',
            'kennisleer/locke',
            'kennisleer/berkeley',
            'kennisleer/hume',
            'kennisleer/kant',
            'kennisleer/chomsky',
          ],
        },
      ],
    },
    {
      type: 'category',
      label: 'Wetenschapsfilosofie',
      items: [
        'wetenschapsfilosofie/hoe-werkt-wetenschap',
        {
          type: 'category',
          label: 'Redeneren',
          items: [
            'wetenschapsfilosofie/inductie',
            'wetenschapsfilosofie/deductie',
            'wetenschapsfilosofie/abductie',
            'wetenschapsfilosofie/drie-redeneervormen',
          ],
        },
        'wetenschapsfilosofie/falsificatie',
        'wetenschapsfilosofie/descriptief-vs-normatief',
        {
          type: 'category',
          label: 'Twee methoden',
          items: [
            'wetenschapsfilosofie/empirisch-analytisch',
            'wetenschapsfilosofie/hermeneutiek',
            'wetenschapsfilosofie/hermeneutische-cirkel',
            'wetenschapsfilosofie/verklaren-vs-begrijpen',
          ],
        },
        {
          type: 'category',
          label: 'Denkers',
          // Kennisleer heeft ook een categorie Denkers: zonder eigen key
          // geven ze dezelfde vertaalsleutel, en dan stopt de build.
          key: 'denkers-wetenschapsfilosofie',
          items: [
            'wetenschapsfilosofie/denkers',
            'wetenschapsfilosofie/bacon',
            'wetenschapsfilosofie/dilthey',
            'wetenschapsfilosofie/popper',
          ],
        },
      ],
    },
    {
      type: 'category',
      label: 'Onderzoek opzetten',
      items: [
        'opzet/keuzedriehoek',
        {
          type: 'category',
          label: 'Functies',
          link: { type: 'doc', id: 'opzet/functies/functies-overzicht' },
          items: [
            'opzet/functies/puur-beschrijvend',
            'opzet/functies/beschrijvend-vergelijkend',
            'opzet/functies/beschrijvend-definierend',
            'opzet/functies/beschrijvend-evaluerend',
            'opzet/functies/verklarend-explorerend',
            'opzet/functies/verklarend-toetsend',
          ],
        },
        {
          type: 'category',
          label: 'Soorten onderzoek',
          link: { type: 'doc', id: 'opzet/soorten/soorten-combineren' },
          items: [
            'opzet/soorten/experimenteel',
            'opzet/soorten/veldonderzoek',
            'opzet/soorten/literatuuronderzoek',
          ],
        },
        {
          type: 'category',
          label: 'Methoden',
          link: { type: 'doc', id: 'opzet/methoden/methode-kiezen' },
          items: [
            'opzet/methoden/observatie',
            'opzet/methoden/interview',
            'opzet/methoden/enquete',
            'opzet/methoden/analyse-materiaal',
          ],
        },
        {
          type: 'category',
          label: 'Soorten gegevens',
          link: { type: 'doc', id: 'gegevens/kwal-vs-kwant' },
          items: ['gegevens/kwantitatief', 'gegevens/kwalitatief'],
        },
      ],
    },
    {
      type: 'category',
      label: 'Literatuurstudie',
      items: [
        'literatuurstudie/van-zoeken-tot-lezen',
        {
          type: 'category',
          label: 'Zoeken',
          items: [
            'literatuurstudie/zoektermen',
            'literatuurstudie/google-scholar',
            'literatuurstudie/semantic-scholar',
            'literatuurstudie/sneeuwbalmethode',
            'literatuurstudie/betaalmuur',
          ],
        },
        {
          type: 'category',
          label: 'Beoordelen',
          items: [
            'literatuurstudie/peer-review',
            'literatuurstudie/auteurvolgorde',
            'literatuurstudie/citaties',
            'literatuurstudie/h-index',
            'literatuurstudie/onderzoeker-onderzoeken',
          ],
        },
        {
          type: 'category',
          label: 'Lezen',
          items: [
            'literatuurstudie/abstract-scannen',
            'literatuurstudie/skimmen',
            'literatuurstudie/deep-reading',
            'literatuurstudie/literatuurmatrix',
          ],
        },
        'literatuurstudie/welke-strategie',
      ],
    },
    {
      type: 'category',
      label: 'Wetenschappelijk schrijven',
      items: [
        'schrijven/opbouw',
        {
          type: 'category',
          label: 'De onderdelen',
          items: [
            'schrijven/titelpagina-en-inhoudsopgave',
            'schrijven/samenvatting',
            'schrijven/inleiding',
            'schrijven/achtergrond',
            'schrijven/methodologie',
            'schrijven/resultaten',
            'schrijven/discussie',
            'schrijven/conclusie',
          ],
        },
        {
          type: 'category',
          label: 'De lastige grenzen',
          items: ['schrijven/resultaten-vs-discussie', 'schrijven/discussie-vs-conclusie'],
        },
        'schrijven/meer-experimenten',
        'schrijven/ontwerp-beschrijven',
        {
          type: 'category',
          label: 'Schrijfstijl',
          items: [
            'schrijven/schrijfstijl',
            'schrijven/stellig-of-voorzichtig',
            'schrijven/welke-tijd',
            'schrijven/ik-of-lijdende-vorm',
            'schrijven/getallen-en-eenheden',
          ],
        },
        {
          type: 'category',
          label: 'Bronnen',
          items: [
            'schrijven/verwijzen',
            'schrijven/literatuurlijst',
            'schrijven/bronvermelding-in-word',
          ],
        },
      ],
    },
    {
      type: 'category',
      label: 'De academische wereld',
      items: [
        'academie/academische-wereld',
        'academie/academische-ladder',
        'academie/promoveren',
        'academie/universiteiten-en-ai',
      ],
    },
    {
      type: 'category',
      label: 'Werkvormen',
      items: [
        'werkvormen/overzicht',
        'werkvormen/vragenkaartjes',
        'werkvormen/scherp-je-vraag',
        'werkvormen/van-vijftig-naar-drie',
        'werkvormen/methoden-kennisleer',
        'werkvormen/kennisleer-op-een-vel',
        'werkvormen/wetenschapsfilosofie-op-een-vel',
        'werkvormen/welk-deel',
        'werkvormen/skelet-profielwerkstuk',
      ],
    },
    'termen',
  ],
};

export default sidebars;
