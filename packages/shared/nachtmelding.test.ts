import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { describe, expect, it } from 'vitest';

const require = createRequire(import.meta.url);
const { TITEL, MAKER, besluit, eigenIssue, rodeJobs } = require('./nachtmelding.js');

// Een rode nachtelijke run stond alleen in de lijst van Actions: niemand kreeg
// een bericht waar het team het zag. De run opent nu een issue, vult het aan
// bij een volgende rode nacht en sluit het bij een groene.

const RUN = 'https://github.com/Coderius-Education/docs/actions/runs/1';
const eigen = (number: number) => ({ number, title: TITEL, user: { login: MAKER } });
const JOBS = [
  { name: 'test', conclusion: 'success', html_url: `${RUN}/job/1` },
  { name: 'schermen (web 1/1)', conclusion: 'failure', html_url: `${RUN}/job/2` },
  { name: 'browser', conclusion: 'timed_out', html_url: `${RUN}/job/3` },
  { name: 'tekst', conclusion: 'skipped', html_url: `${RUN}/job/4` },
  { name: 'build', conclusion: 'failure', html_url: `${RUN}/job/5` },
];
const basis = { issues: [], jobs: JOBS, run: RUN, datum: '2026-12-02' };

describe('de melding van de nachtelijke run', () => {
  it('rood zonder open issue: opent er een, met de run en de rode jobs', () => {
    const keuze = besluit({ ...basis, uitkomst: 'failure' });
    expect(keuze.actie).toBe('open');
    expect(keuze.titel).toBe(TITEL);
    expect(keuze.tekst).toContain(RUN);
    expect(keuze.tekst).toContain(`- [schermen (web 1/1)](${RUN}/job/2)`);
    expect(keuze.tekst).toContain(`- [browser](${RUN}/job/3)`);
    expect(keuze.tekst).not.toContain('- [test]');
    expect(keuze.tekst).toContain('2026-12-02');
  });

  it('de check build zelf staat niet bij de rode jobs: die is rood door een andere', () => {
    expect(rodeJobs(JOBS)).toHaveLength(2);
    expect(rodeJobs(JOBS).join('\n')).not.toContain('[build]');
  });

  it('rood met een open issue: een regel eronder, geen tweede issue', () => {
    const keuze = besluit({ ...basis, uitkomst: 'failure', issues: [eigen(300)] });
    expect(keuze).toMatchObject({ actie: 'meld', nummer: 300 });
    expect(keuze.tekst).toContain('Ook rood');
    expect(keuze.tekst).toContain(RUN);
  });

  it('groen met een open issue: zegt het en sluit', () => {
    const keuze = besluit({ ...basis, uitkomst: 'success', issues: [eigen(300)] });
    expect(keuze).toMatchObject({ actie: 'sluit', nummer: 300 });
    expect(keuze.tekst).toContain('weer groen');
  });

  it('groen zonder open issue: niets', () => {
    expect(besluit({ ...basis, uitkomst: 'success' }).actie).toBe('niets');
  });

  // Een afgebroken run is geen oordeel: hij opent niets, en sluit ook niets.
  it.each(['cancelled', 'skipped'])('%s: niets, ook met een open issue', (uitkomst) => {
    expect(besluit({ ...basis, uitkomst }).actie).toBe('niets');
    expect(besluit({ ...basis, uitkomst, issues: [eigen(300)] }).actie).toBe('niets');
  });

  it('rood zonder een job die zelf rood was: zegt dat, en noemt de run', () => {
    const jobs = [{ name: 'build', conclusion: 'failure' }];
    const keuze = besluit({ ...basis, uitkomst: 'failure', jobs });
    expect(keuze.actie).toBe('open');
    expect(keuze.tekst).toContain('Geen job was zelf rood');
    expect(keuze.tekst).toContain(RUN);
  });

  it('alleen een eigen issue telt: niet dat van een ander, en geen pull request', () => {
    const issues = [
      { number: 1, title: TITEL, user: { login: 'iemand' } },
      { number: 2, title: TITEL, user: { login: MAKER }, pull_request: {} },
      { number: 3, title: 'Iets anders', user: { login: MAKER } },
    ];
    expect(eigenIssue(issues)).toBeUndefined();
    expect(besluit({ ...basis, uitkomst: 'success', issues }).actie).toBe('niets');
    expect(besluit({ ...basis, uitkomst: 'failure', issues }).actie).toBe('open');
    // Staan er toch twee open, dan het oudste.
    expect(eigenIssue([eigen(9), eigen(7)])?.number).toBe(7);
  });

  it('geen emoji en geen uitroepteken in wat de melding schrijft', () => {
    const teksten = [
      besluit({ ...basis, uitkomst: 'failure' }),
      besluit({ ...basis, uitkomst: 'failure', issues: [eigen(1)] }),
      besluit({ ...basis, uitkomst: 'success', issues: [eigen(1)] }),
    ].map((k) => `${k.titel ?? ''}\n${k.tekst}`);
    for (const tekst of teksten) {
      expect(tekst).not.toMatch(/!|\p{Extended_Pictographic}/u);
    }
  });
});

describe('de job nachtmelding in build.yml', () => {
  const workflow = readFileSync(
    new URL('../../.github/workflows/build.yml', import.meta.url),
    'utf8',
  );
  const begin = workflow.indexOf('\n  nachtmelding:\n');
  const job = workflow.slice(begin);

  it('draait na de check build, ook als die rood is', () => {
    expect(begin).toBeGreaterThan(-1);
    expect(job).toMatch(/^ {4}needs: build-klaar$/m);
    expect(job).toMatch(/^ {4}if: >-\n\s+always\(\)/m);
    expect(job).toContain('UITKOMST: ${{ needs.build-klaar.result }}');
  });

  // Schrijven mag alleen de nachtelijke run. Een handmatige volle run draait
  // de melding droog: dan blijkt dat het ophalen nog werkt.
  it('schrijft alleen bij de nachtelijke run; een handmatige volle run draait droog', () => {
    expect(job).toContain("github.event_name == 'schedule'");
    expect(job).toContain("(github.event_name == 'workflow_dispatch' && inputs.volledig)");
    expect(job).toContain("DROOG: ${{ github.event_name != 'schedule' && '--droog' || '' }}");
    expect(job).toMatch(/run: node scripts\/nachtmelding\.mjs \$DROOG\n/);
  });

  it('heeft alleen in deze job het recht om issues te schrijven', () => {
    expect(job).toMatch(
      /^ {4}permissions:\n {6}contents: read\n {6}actions: read\n {6}issues: write$/m,
    );
    expect(workflow.slice(0, begin)).not.toMatch(/issues: write/);
    expect(workflow).toMatch(/^permissions:\n {2}contents: read$/m);
  });
});
