// De plekken van de route Online zetten, en per les waar je typt en wat er
// tussen de plekken gaat. Leerlingen raakten kwijt hoe git, GitHub, WSL en de
// server samenhangen: elke les was een rijtje commando's op de plek waar je
// toevallig zat. <WaarBenJe /> zet daarom bovenaan elke les dezelfde vier
// plekken, met de plek waar je typt, waar je project staat, en wat deze les
// van de ene plek naar de andere brengt. De startpagina toont alle
// verbindingen samen (<WaarBenJe overzicht />).
//
// Pure gegevens en logica, los van React, zodat vitest ze in node draait.
// `route.test.ts` eist dat elke les van de route hier staat, in de volgorde
// van de sidebar, en dat elke les de tag één keer heeft.

export type Plek = 'windows' | 'ubuntu' | 'github' | 'server';

export const PLEKKEN: readonly Plek[] = ['windows', 'ubuntu', 'github', 'server'];

/** Hoe een plek heet, waar hij staat, en waaraan je hem herkent. */
export const OVER: Record<Plek, { naam: string; waar: string; herken: string }> = {
  windows: { naam: 'Windows', waar: 'laptop', herken: 'PS C:\\…>' },
  ubuntu: { naam: 'Ubuntu in WSL', waar: 'laptop', herken: 'sam@laptop:~$' },
  github: { naam: 'GitHub', waar: 'internet', herken: 'github.com' },
  server: { naam: 'Je server', waar: 'internet', herken: 'sam@server:~$' },
};

/** Iets wat in een les van de ene plek naar de andere gaat. */
export type Stap = {
  van: Plek;
  naar: Plek;
  /** Het commando, als code getoond. */
  met?: string;
  /** Wat er gaat, als het geen commando is (je browser, je sleutel). */
  wat?: string;
};

export type Les = {
  id: string;
  /** Waar je in deze les typt; twee als je heen en weer gaat. */
  plek: Plek[];
  stappen?: Stap[];
  /** Een andere prompt dan die van `OVER` (als root op de server). */
  prompt?: string;
};

const push = (van: Plek): Stap => ({ van, naar: 'github', met: 'git push' });
// Inloggen op je server gaat in elke les op de server met ssh vanuit Ubuntu.
// Als pijl staat het alleen in les 24, waar je het voor het eerst doet: een
// pijl is iets wat tussen de plekken gaat (code met git, bestanden met scp,
// een sleutel). Het overzicht op de startpagina noemt ssh bij elke les op de
// server (verbindingen).
const SSH: Stap = { van: 'ubuntu', naar: 'server', met: 'ssh' };
const UITROLLEN: Stap[] = [push('ubuntu'), { van: 'github', naar: 'server', met: 'git pull' }];

export const LESSEN: Les[] = [
  { id: 'online/project/run', plek: ['windows'] },
  { id: 'online/project/herstarten', plek: ['windows'] },
  { id: 'online/project/adres', plek: ['windows'] },
  { id: 'online/project/requirements', plek: ['windows'], stappen: [push('windows')] },
  { id: 'online/project/repository', plek: ['windows'], stappen: [push('windows')] },
  {
    id: 'online/project/proef',
    plek: ['windows'],
    stappen: [{ van: 'github', naar: 'windows', met: 'Git: Clone' }],
  },
  { id: 'online/linux/git', plek: ['ubuntu'] },
  {
    id: 'online/linux/sleutel',
    plek: ['ubuntu'],
    stappen: [{ van: 'ubuntu', naar: 'github', wat: 'je sleutel, getest met', met: 'ssh -T' }],
  },
  {
    id: 'online/linux/klonen',
    plek: ['ubuntu'],
    stappen: [{ van: 'github', naar: 'ubuntu', met: 'git clone' }],
  },
  { id: 'online/linux/venv', plek: ['ubuntu'] },
  {
    id: 'online/linux/run',
    plek: ['ubuntu'],
  },
  { id: 'online/linux/pushen', plek: ['ubuntu'], stappen: [push('ubuntu')] },
  { id: 'online/docker/installeren', plek: ['ubuntu'] },
  // wsl --terminate typ je in PowerShell.
  { id: 'online/docker/toegang', plek: ['ubuntu', 'windows'] },
  { id: 'online/docker/image', plek: ['ubuntu'], stappen: [push('ubuntu')] },
  { id: 'online/docker/container', plek: ['ubuntu'] },
  { id: 'online/docker/achtergrond', plek: ['ubuntu'] },
  { id: 'online/docker/databases', plek: ['ubuntu'], stappen: [push('ubuntu')] },
  { id: 'online/docker/niet-als-root', plek: ['ubuntu'], stappen: [push('ubuntu')] },
  { id: 'online/docker/volume', plek: ['ubuntu'] },
  { id: 'online/docker/compose', plek: ['ubuntu'], stappen: [push('ubuntu')] },
  { id: 'online/docker/voordeur', plek: ['ubuntu'] },
  { id: 'online/docker/traefik', plek: ['ubuntu'], stappen: [push('ubuntu')] },
  {
    id: 'online/server/huren',
    plek: ['ubuntu', 'server'],
    stappen: [SSH],
    prompt: 'root@server:~#',
  },
  // Nog als root: de gebruiker sam bestaat pas aan het eind van de les.
  { id: 'online/server/gebruiker', plek: ['server'], prompt: 'root@server:~#' },
  { id: 'online/server/sleutel', plek: ['server'] },
  { id: 'online/server/naam', plek: ['ubuntu'] },
  { id: 'online/server/dichtzetten', plek: ['server'] },
  { id: 'online/server/updates', plek: ['server'] },
  { id: 'online/server/docker', plek: ['server'] },
  {
    id: 'online/server/ophalen',
    plek: ['server'],
    stappen: [
      { van: 'server', naar: 'github', wat: 'een deploy key' },
      { van: 'github', naar: 'server', met: 'git clone' },
    ],
  },
  {
    id: 'online/server/voordeur',
    plek: ['ubuntu', 'server'],
    stappen: [{ van: 'ubuntu', naar: 'server', met: 'scp' }],
  },
  { id: 'online/server/site', plek: ['ubuntu', 'server'], stappen: UITROLLEN },
  { id: 'online/server/https', plek: ['server'] },
  { id: 'online/server/nieuwe-versie', plek: ['ubuntu', 'server'], stappen: UITROLLEN },
  { id: 'online/server/healthcheck', plek: ['ubuntu', 'server'], stappen: UITROLLEN },
  {
    id: 'online/server/backup',
    plek: ['server', 'ubuntu'],
    stappen: [{ van: 'server', naar: 'ubuntu', met: 'scp' }],
  },
  {
    // De les zet terug in WSL. Op de server alleen in nood (## Op een server):
    // daar gooi je alles weg wat na de back-up kwam. Geen pijl die dat als
    // stap van de les toont.
    id: 'online/server/terugzetten',
    plek: ['ubuntu'],
  },
  { id: 'online/server/bijwerken', plek: ['server'] },
  {
    id: 'online/extra/portainer',
    plek: ['ubuntu', 'server'],
    stappen: [{ van: 'ubuntu', naar: 'server', wat: 'een tunnel met', met: 'ssh -L' }],
  },
  { id: 'online/extra/script', plek: ['server'] },
  { id: 'online/extra/nachtelijke-backup', plek: ['server'] },
  {
    id: 'online/extra/ophalen',
    plek: ['ubuntu'],
    stappen: [{ van: 'server', naar: 'ubuntu', met: 'scp' }],
  },
];

// Vanaf welke les er iets verandert aan een plek.
const UBUNTU_PROJECT = 'online/linux/klonen';
const WINDOWS_OUD = 'online/linux/pushen';
const SERVER_ER = 'online/server/huren';
const SERVER_PROJECT = 'online/server/ophalen';

export type Stand = 'hier' | 'project' | 'leeg' | 'oud' | 'geen';

/** Wat er op een plek is, in de les met dit nummer (0 is de eerste). */
function standOp(plek: Plek, nr: number): Exclude<Stand, 'hier'> {
  const vanaf = (id: string) => nr >= LESSEN.findIndex((l) => l.id === id);
  if (plek === 'windows') return vanaf(WINDOWS_OUD) ? 'oud' : 'project';
  if (plek === 'github') return 'project';
  if (plek === 'ubuntu') return vanaf(UBUNTU_PROJECT) ? 'project' : 'leeg';
  if (!vanaf(SERVER_ER)) return 'geen';
  return vanaf(SERVER_PROJECT) ? 'project' : 'leeg';
}

/** De zin bij een plek die niet de plek is waar je typt. */
export function standZin(plek: Plek, stand: Exclude<Stand, 'hier'>): string {
  if (stand === 'project') return 'je project';
  if (stand === 'oud') return 'niet meer gebruiken';
  if (stand === 'geen') return 'nog geen server';
  return 'nog geen project';
}

export type Vak = { plek: Plek; stand: Stand; zin: string };

/** Per plek wat het kaartje van deze les toont. Null voor een onbekende les. */
export function kaartVoor(id: string): { les: Les; vakken: Vak[] } | null {
  const nr = LESSEN.findIndex((l) => l.id === id);
  if (nr < 0) return null;
  const les = LESSEN[nr];
  const vakken = PLEKKEN.map((plek): Vak => {
    if (les.plek.includes(plek)) {
      return {
        plek,
        stand: 'hier',
        zin: plek === 'server' && les.prompt ? les.prompt : OVER[plek].herken,
      };
    }
    const stand = standOp(plek, nr);
    return { plek, stand, zin: standZin(plek, stand) };
  });
  return { les, vakken };
}

const kleineLetter = (naam: string): string => naam.replace(/^Je /, 'je ');

/** Een stap in woorden, zonder het commando: "van GitHub naar Ubuntu in WSL". */
export const richting = (stap: Stap): string =>
  `van ${kleineLetter(OVER[stap.van].naam)} naar ${kleineLetter(OVER[stap.naar].naam)}`;

/** Het nummer van een les in de route, zoals in de sidebar ("9. …"). */
export const nummerVan = (id: string): number => LESSEN.findIndex((l) => l.id === id) + 1;

/**
 * Alle verbindingen van de route, voor het overzicht op de startpagina: elk
 * commando met zijn richting, en in welke lessen hij voorkomt. In de volgorde
 * waarin ze in de route voor het eerst komen.
 */
export function verbindingen(): { stap: Stap; lessen: number[] }[] {
  const lijst: { stap: Stap; lessen: number[] }[] = [];
  for (const les of LESSEN) {
    for (const stap of les.stappen ?? []) {
      const bestaand = lijst.find(
        (v) =>
          v.stap.van === stap.van &&
          v.stap.naar === stap.naar &&
          v.stap.met === stap.met &&
          v.stap.wat === stap.wat,
      );
      const nr = nummerVan(les.id);
      if (bestaand) bestaand.lessen.push(nr);
      else lijst.push({ stap, lessen: [nr] });
    }
  }
  // Inloggen met ssh staat als pijl alleen in les 24; in het overzicht staat
  // het bij elke les waarin je op de server typt.
  const ssh = lijst.find((v) => v.stap.met === SSH.met && v.stap.naar === 'server');
  if (ssh) {
    ssh.lessen = LESSEN.filter((l) => l.plek.includes('server')).map((l) => nummerVan(l.id));
  }
  return lijst;
}

/** [24, 25, 26, 28, 30] → "24 tot en met 26, 28 en 30". */
export function reeks(nummers: number[]): string {
  const stukken: string[] = [];
  let i = 0;
  while (i < nummers.length) {
    let j = i;
    while (j + 1 < nummers.length && nummers[j + 1] === nummers[j] + 1) j++;
    if (j - i >= 2) stukken.push(`${nummers[i]} tot en met ${nummers[j]}`);
    else for (let k = i; k <= j; k++) stukken.push(String(nummers[k]));
    i = j + 1;
  }
  return stukken.length < 2
    ? (stukken[0] ?? '')
    : `${stukken.slice(0, -1).join(', ')} en ${stukken.at(-1)}`;
}
