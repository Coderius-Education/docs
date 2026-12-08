import { describe, expect, it } from 'vitest';
import { inTrack } from './conceptLevel';
import {
  bloomUitOudeVinkjes,
  geldigeTrack,
  leerdoelenNaarConfig,
  leerrouteVan,
} from './leerdoelen';
import { computeLevelSummary } from './levelSummary';
import type { CheckReport, CheckerConfig, ConceptDetect } from './types';
import { validateCheckerConfig } from './validateConfig';

// Wat een config naast de leerdoelen nodig heeft om te valideren.
const minimaal = {
  fileKinds: [{ id: 'py', label: 'Python' }],
  classify: () => 'py',
  textKinds: ['py'],
  accept: '.py',
  teacher: { password: 'x', storageKey: 'coderius:test:docent' },
  pdfFilename: () => 'x.pdf',
} as unknown as Omit<CheckerConfig, 'subjects' | 'concepts'>;

const detect: ConceptDetect = { type: 'regex', pattern: /x/g };

const eenNiveau = {
  niveaus: ['1'],
  onderwerpen: [{ id: 'html', label: 'HTML' }],
  concepten: [
    { id: 'html-a', onderwerp: 'html', concept: 'a', 1: 'basis' },
    { id: 'html-forms', onderwerp: 'html', concept: 'forms', 1: 'gevorderd' },
  ],
};

const tweeNiveaus = {
  niveaus: ['1', '2'],
  onderwerpen: [{ id: 'api', label: 'FastAPI' }],
  concepten: [
    {
      id: 'api-cookies',
      onderwerp: 'api',
      concept: 'Cookies',
      bloom: 'toepassen',
      1: 'expert',
      2: 'gevorderd',
    },
    { id: 'api-routes', onderwerp: 'api', concept: 'meerdere GET-routes', 1: 'basis', 2: 'basis' },
  ],
};

describe('leerdoelenNaarConfig', () => {
  it('één niveau: een gewone moeilijkheid per concept, met de moeilijkheid als groep', () => {
    const uit = leerdoelenNaarConfig(eenNiveau, { 'html-a': detect, 'html-forms': detect });
    expect(uit.tracks).toBeUndefined();
    expect(uit.subjects).toEqual([{ id: 'html', label: 'HTML' }]);
    expect(uit.concepts.map((c) => [c.id, c.level, c.group])).toEqual([
      ['html-a', 'basis', 'Basis'],
      ['html-forms', 'gevorderd', 'Gevorderd'],
    ]);
  });

  it('meer niveaus: de niveaus worden leerroutes, met een moeilijkheid per route', () => {
    const uit = leerdoelenNaarConfig(tweeNiveaus, { 'api-cookies': detect, 'api-routes': detect });
    expect(uit.tracks).toEqual([
      { id: '1', label: 'Niveau 1' },
      { id: '2', label: 'Niveau 2' },
    ]);
    expect(uit.concepts[0]).toMatchObject({
      level: { 1: 'expert', 2: 'gevorderd' },
      bloom: 'toepassen',
      label: 'Cookies',
      group: 'Per niveau anders',
    });
    // Overal dezelfde moeilijkheid: die is de groep, zoals bij één niveau.
    expect(uit.concepts[1]).toMatchObject({ level: { 1: 'basis', 2: 'basis' }, group: 'Basis' });
  });

  it('een concept met null op een niveau telt daar niet mee', () => {
    // Robotica haalt op niveau 3 en 4 een deel van de Python eruit.
    const metNull = {
      ...tweeNiveaus,
      concepten: [{ ...tweeNiveaus.concepten[0], 2: null }, tweeNiveaus.concepten[1]],
    };
    const uit = leerdoelenNaarConfig(metNull, { 'api-cookies': detect, 'api-routes': detect });
    const cookies = uit.concepts[0];
    expect(cookies.level).toEqual({ 1: 'expert', 2: null });
    // De groep komt alleen uit de niveaus waar het bij hoort.
    expect(cookies.group).toBe('Expert');
    expect(inTrack(cookies, '1')).toBe(true);
    expect(inTrack(cookies, '2')).toBe(false);
    // Een leerling ziet geen leerroute; dan hoort alles erbij.
    expect(inTrack(cookies, null)).toBe(true);
    expect(validateCheckerConfig({ ...minimaal, ...uit })).toEqual([]);
    const report = {
      concepts: uit.concepts.map((c) => ({ id: c.id, count: 1, used: true })),
    } as CheckReport;
    const summary = computeLevelSummary(report, { ...minimaal, ...uit }, '2');
    expect(summary.expert.total).toBe(0);
    expect(summary.basis.total).toBe(1);
  });

  it('een concept dat bij geen enkel niveau hoort, stopt de nakijker', () => {
    const nergens = {
      ...tweeNiveaus,
      concepten: [{ ...tweeNiveaus.concepten[0], 1: null, 2: null }, tweeNiveaus.concepten[1]],
    };
    expect(() =>
      leerdoelenNaarConfig(nergens, { 'api-cookies': detect, 'api-routes': detect }),
    ).toThrow("concept 'api-cookies' hoort bij geen enkel niveau");
  });

  it('een nieuwe rij in de leerdoelen zonder herkenning stopt de nakijker', () => {
    expect(() => leerdoelenNaarConfig(eenNiveau, { 'html-a': detect })).toThrow(
      "concept 'html-forms' staat in leerdoelen.json maar heeft geen herkenning",
    );
  });

  it('een herkenning zonder rij ook: dat concept beoordeelt de docent niet meer', () => {
    expect(() =>
      leerdoelenNaarConfig(eenNiveau, {
        'html-a': detect,
        'html-forms': detect,
        'html-oud': detect,
      }),
    ).toThrow("herkenning voor 'html-oud', dat niet in leerdoelen.json staat");
  });

  it('een niveau met projecten stopt de nakijker: het voorstel kent die regel niet', () => {
    // Algoritmiek niveau 1: gevorderd is twee projecten erbij. Het voorstel
    // telt per onderwerp en zou gevorderd pas voorstellen bij elk project.
    const metProjecten = {
      niveaus: ['1'],
      onderwerpen: [{ id: 'html', label: 'HTML' }],
      concepten: [
        { id: 'html-a', onderwerp: 'html', concept: 'a', 1: 'basis' },
        { id: 'html-forms', onderwerp: 'html', concept: 'forms', 1: 'basis' },
      ],
      projecten: { niveau: '1', basis: ['html'] },
    };
    expect(() =>
      leerdoelenNaarConfig(metProjecten, { 'html-a': detect, 'html-forms': detect }),
    ).toThrow('een niveau met projecten');
  });

  it('een fout in de leerdoelen zelf komt uit leesLeerdoelen', () => {
    expect(() => leerdoelenNaarConfig({ ...eenNiveau, niveaus: [] }, {})).toThrow(/niveau/);
  });
});

describe('geldigeTrack', () => {
  const config = {
    tracks: [
      { id: '1', label: 'Niveau 1' },
      { id: '3', label: 'Niveau 3' },
    ],
  };

  it('houdt een bekende leerroute', () => {
    expect(geldigeTrack(config, '3')).toBe('3');
  });

  it('valt bij een onbekende of lege terug op de eerste, zodat er altijd een knop gekozen is', () => {
    // Een bewaarde beoordeling uit Godot had nog 'verdieping'.
    expect(geldigeTrack(config, 'verdieping')).toBe('1');
    expect(geldigeTrack(config, null)).toBe('1');
  });

  it('zet een oude leerroute om naar de route die ervoor in de plaats kwam', () => {
    const metOude = { ...config, oudeLeerroutes: { start: '1', verdieping: '3', weg: '9' } };
    expect(geldigeTrack(metOude, 'verdieping')).toBe('3');
    expect(geldigeTrack(metOude, 'start')).toBe('1');
    // Een omzetting naar een route die er ook niet is, valt terug op de eerste.
    expect(geldigeTrack(metOude, 'weg')).toBe('1');
  });

  it('geeft null zonder leerroutes', () => {
    expect(geldigeTrack({}, 'start')).toBeNull();
  });
});

describe('leerrouteVan', () => {
  const config = {
    tracks: [
      { id: '1', label: 'Niveau 1' },
      { id: '2', label: 'Niveau 2' },
    ],
  };

  it('houdt de route van de open beoordeling, en anders de laatst gekozen', () => {
    expect(leerrouteVan(config, { track: '1' }, '2')).toBe('1');
    expect(leerrouteVan(config, null, '2')).toBe('2');
  });

  // Web had één niveau. Dat werd niveau 2 (met JavaScript), en niveau 1 kwam
  // ervoor zonder JavaScript. Een bewaarde beoordeling zonder route opende
  // dan op de laatst gekozen of de eerste: niveau 1, zonder JavaScript.
  it('opent een beoordeling van vóór de leerroutes op zonderLeerroute', () => {
    const web = { ...config, zonderLeerroute: '2' };
    expect(leerrouteVan(web, { track: null }, '1')).toBe('2');
    // Een nieuwe upload heeft geen open beoordeling: de laatst gekozen.
    expect(leerrouteVan(web, null, '1')).toBe('1');
    // Zonder de optie blijft het zoals het was.
    expect(leerrouteVan(config, { track: null }, '2')).toBe('2');
  });
});

describe('bloomUitOudeVinkjes', () => {
  const oud = { 'gesprek-voordragen': 'onthouden', 'gesprek-betogen': 'evalueren' };

  it('neemt de hoogste trede van de oude vinkjes', () => {
    expect(bloomUitOudeVinkjes(oud, ['gesprek-voordragen', 'gesprek-betogen'])).toBe('evalueren');
  });

  it('geeft null zonder oude vinkjes of zonder lijst', () => {
    expect(bloomUitOudeVinkjes(oud, ['2d-handmatig'])).toBeNull();
    expect(bloomUitOudeVinkjes(undefined, ['gesprek-betogen'])).toBeNull();
  });
});
