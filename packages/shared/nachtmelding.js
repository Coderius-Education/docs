// @ts-check
// Een rode nachtelijke run meldt zich.
//
// De nachtelijke run controleert alles, ook wat geen wijziging raakte: een
// nieuwe Python op de runner, een verlopen pin, een lettertype dat een scherm
// anders meet. Was hij rood, dan stond dat alleen in de lijst van Actions; er
// was niemand die een bericht kreeg waar het team het zag. Nu opent de run een
// issue, zet er bij een volgende rode nacht een regel onder, en sluit het bij
// de eerstvolgende groene nacht.
//
// Hier staat alleen de keuze (`besluit`), zonder netwerk: de test speelt elk
// geval na. `scripts/nachtmelding.mjs` haalt de gegevens op en voert uit.

/** De titel waaraan de run zijn eigen issue herkent. Verander hem niet zonder het open issue te sluiten. */
const TITEL = 'De nachtelijke run van CI is rood';

/** Alleen een issue dat de workflow zelf opende, telt: een ander met dezelfde titel sluit hij niet. */
const MAKER = 'github-actions[bot]';

/**
 * @typedef {{ number: number, title: string, user?: { login?: string } | null, pull_request?: unknown }} Issue
 * @typedef {{ name: string, conclusion: string | null, html_url?: string | null }} Job
 * @typedef {{ actie: 'niets', reden: string }
 *   | { actie: 'open', titel: string, tekst: string }
 *   | { actie: 'meld', nummer: number, tekst: string }
 *   | { actie: 'sluit', nummer: number, tekst: string }} Besluit
 */

/**
 * Het open issue van de nachtelijke run, als het er is.
 *
 * @param {Issue[]} issues open issues van de repo
 * @returns {Issue | undefined}
 */
function eigenIssue(issues) {
  return issues
    .filter((i) => !i.pull_request && i.title === TITEL && i.user?.login === MAKER)
    .sort((a, b) => a.number - b.number)[0];
}

/**
 * De jobs die rood waren, als regels voor het issue. De check `build` zelf
 * staat er niet bij: die is rood omdat een andere job het was.
 *
 * @param {Job[]} jobs
 * @returns {string[]}
 */
function rodeJobs(jobs) {
  return jobs
    .filter((j) => j.conclusion === 'failure' || j.conclusion === 'timed_out')
    .filter((j) => j.name !== 'build')
    .map((j) => (j.html_url ? `- [${j.name}](${j.html_url})` : `- ${j.name}`));
}

/**
 * @param {string} run het adres van de run
 * @param {Job[]} jobs
 * @returns {string}
 */
function watRoodWas(run, jobs) {
  const rood = rodeJobs(jobs);
  return rood.length > 0
    ? `Run: ${run}\n\nRood:\n${rood.join('\n')}`
    : `Run: ${run}\n\nGeen job was zelf rood: de check \`build\` miste een job die nodig was, of er is er een afgebroken. Kijk in de run.`;
}

/**
 * Wat doet de melding na deze nacht?
 *
 * @param {object} invoer
 * @param {string} invoer.uitkomst het resultaat van de check `build`
 *   (`needs.build-klaar.result`)
 * @param {Issue[]} invoer.issues open issues van de repo
 * @param {Job[]} invoer.jobs de jobs van de run
 * @param {string} invoer.run het adres van de run
 * @param {string} invoer.datum de dag van de run, `2026-12-02`
 * @returns {Besluit}
 */
function besluit({ uitkomst, issues, jobs, run, datum }) {
  const open = eigenIssue(issues);
  if (uitkomst === 'success') {
    if (!open) return { actie: 'niets', reden: 'groen, en er staat geen issue open' };
    return {
      actie: 'sluit',
      nummer: open.number,
      tekst: `De nachtelijke run van ${datum} is weer groen: ${run}`,
    };
  }
  // Een afgebroken run is geen oordeel: iemand stopte hem, of een nieuwe
  // nachtrun nam het over.
  if (uitkomst !== 'failure') {
    return { actie: 'niets', reden: `de check build was ${uitkomst}: geen oordeel` };
  }
  if (open) {
    return {
      actie: 'meld',
      nummer: open.number,
      tekst: `Ook rood in de nacht van ${datum}.\n\n${watRoodWas(run, jobs)}`,
    };
  }
  return {
    actie: 'open',
    titel: TITEL,
    tekst: [
      `De nachtelijke run van ${datum} was rood. Die run controleert alles, ook wat geen wijziging raakte: een nieuwe versie op de runner, een verlopen pin, een scherm dat anders meet.`,
      watRoodWas(run, jobs),
      'Bij een volgende rode nacht komt er een regel onder dit issue. Het sluit vanzelf bij de eerstvolgende groene nacht.',
    ].join('\n\n'),
  };
}

module.exports = { TITEL, MAKER, eigenIssue, rodeJobs, besluit };
