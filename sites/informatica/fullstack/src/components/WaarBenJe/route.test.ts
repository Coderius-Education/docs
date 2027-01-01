import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import sidebars from '../../../sidebars';
import { LESSEN, PLEKKEN, kaartVoor, nummerVan, reeks, richting, verbindingen } from './route';

// Het kaartje "Waar ben je?" moet kloppen met de lessen: een les die zegt dat
// je project van GitHub naar Ubuntu gaat, moet dat ook doen. Deze test legt de
// gegevens in route.ts naast de sidebar en de bron van elke les.

const DOCS = fileURLToPath(new URL('../../../docs', import.meta.url));
type Categorie = { type: 'category'; items: string[] };
const route = (sidebars.onlineSidebar as unknown as (string | Categorie)[]).flatMap((i) =>
  typeof i === 'string' ? [] : i.items,
);
const bron = (id: string): string => readFileSync(join(DOCS, `${id}.mdx`), 'utf8');

/** De regels van een les buiten codeblokken. */
const proza = (tekst: string): string[] => {
  let blok = false;
  return tekst.split('\n').filter((regel) => {
    if (regel.startsWith('```')) {
      blok = !blok;
      return false;
    }
    return !blok;
  });
};

describe('de gegevens van Waar ben je?', () => {
  it('noemt elke les van de route, in de volgorde van de sidebar', () => {
    expect(LESSEN.map((l) => l.id)).toEqual(route);
  });

  it('nummert zoals de sidebar', () => {
    for (const les of LESSEN) {
      const label = /sidebar_label: '(\d+)\./.exec(bron(les.id))?.[1];
      expect(Number(label), les.id).toBe(nummerVan(les.id));
    }
  });

  it('heeft alleen echte plekken, en geen stap naar dezelfde plek', () => {
    for (const les of LESSEN) {
      expect(les.plek.length, les.id).toBeGreaterThan(0);
      for (const plek of les.plek) expect(PLEKKEN).toContain(plek);
      for (const stap of les.stappen ?? []) {
        expect(stap.van, les.id).not.toBe(stap.naar);
        expect(stap.met ?? stap.wat, les.id).toBeTruthy();
      }
    }
  });

  // Wat de les zegt, tot Er gaat iets mis, en zonder een deel dat de les zelf
  // "alleen in nood" noemt: terugzetten op de server gooit alles weg wat na
  // de back-up kwam, en hoort niet als stap van de les op het kaartje.
  const NOOD: Record<string, string> = { 'online/server/terugzetten': '\n## Op een server' };
  const lesTekst = (id: string): string => {
    let tekst = bron(id).split('\n## Er gaat iets mis')[0];
    const nood = NOOD[id];
    if (nood) {
      const i = tekst.indexOf(nood);
      expect(i, `${id}: ${nood}`).toBeGreaterThan(0);
      const j = tekst.indexOf('\n## ', i + nood.length);
      tekst = tekst.slice(0, i) + (j < 0 ? '' : tekst.slice(j));
    }
    return tekst;
  };

  // Een commando op het kaartje staat ook in de les, als regel van een
  // codeblok (een commando dat de tekst alleen noemt, zoals `git pull` in Git
  // in Ubuntu, is geen stap), en omgekeerd: een les die kloont, pusht,
  // pullt of kopieert met scp, heeft die stap op het kaartje. Healthcheck zegt
  // "zet de nieuwe versie op de server met de twee stappen" (git pull en
  // docker compose up, uit les 35), zonder het commando.
  // "Commit en push" in een zin is ook een push.
  const IN_WOORDEN: Record<string, RegExp> = {
    'git push': /[Cc]ommit en push/,
    'git pull': /nieuwe versie op de server met de twee stappen/,
  };
  const COMMANDOS = ['git clone', 'git push', 'git pull', 'scp', 'ssh -T', 'ssh -L'];
  it('toont de commando’s die de les gebruikt, en geen andere', () => {
    for (const les of LESSEN) {
      const tekst = lesTekst(les.id);
      const opKaart = new Set((les.stappen ?? []).map((s) => s.met));
      for (const commando of COMMANDOS) {
        const inLes =
          new RegExp(`^${commando}\\b`, 'm').test(tekst) ||
          (IN_WOORDEN[commando]?.test(tekst) ?? false);
        expect(opKaart.has(commando), `${les.id}: ${commando}`).toBe(inLes);
      }
    }
  });

  it('wijst de pijl de goede kant op', () => {
    for (const les of LESSEN) {
      for (const stap of les.stappen ?? []) {
        const waar = `${les.id}: ${stap.met ?? stap.wat}`;
        // Je pusht van waar je typt naar GitHub, en haalt van GitHub naar waar je typt.
        if (stap.met === 'git push') {
          expect(les.plek, waar).toContain(stap.van);
          expect(stap.naar, waar).toBe('github');
        }
        if (stap.met === 'git clone' || stap.met === 'git pull' || stap.met === 'Git: Clone') {
          expect(stap.van, waar).toBe('github');
          expect(les.plek, waar).toContain(stap.naar);
        }
        // scp: staat het adres van de server vooraan, dan haal je van de server.
        if (stap.met === 'scp') {
          const regel = /^scp .*$/m.exec(lesTekst(les.id))?.[0] ?? '';
          const bron = regel.split(/\s+/).filter((d) => !d.startsWith('-'))[1] ?? '';
          expect(stap.van, `${waar}: ${regel}`).toBe(bron.includes('@') ? 'server' : 'ubuntu');
        }
      }
    }
  });

  // Inloggen met ssh staat als pijl alleen in les 24, waar je het voor het
  // eerst doet (route.ts). In de andere lessen op de server zou hij ontbreken
  // waar de les hem niet opnieuw typt, en dat was niet te volgen.
  it('toont ssh als pijl alleen waar je voor het eerst inlogt', () => {
    const metSsh = LESSEN.filter((l) => l.stappen?.some((s) => s.met === 'ssh')).map((l) => l.id);
    expect(metSsh).toEqual(['online/server/huren']);
    expect(lesTekst('online/server/huren')).toMatch(/^ssh root@/m);
    const deploy = LESSEN.filter((l) => l.stappen?.some((s) => s.wat?.includes('deploy key')));
    expect(deploy.map((l) => l.id)).toEqual(['online/server/ophalen']);
  });

  // De prompt van root alleen waar de les zegt dat je als root werkt; in les
  // 25 bestaat de gebruiker sam pas aan het eind.
  it('toont de prompt van root waar je als root werkt', () => {
    for (const les of LESSEN.filter((l) => l.plek.includes('server'))) {
      const alsRoot = /ingelogd als `root`|begint met `root@`/.test(lesTekst(les.id));
      expect(les.prompt === 'root@server:~#', les.id).toBe(alsRoot);
    }
  });

  it('zegt waar je project staat', () => {
    const stand = (id: string) =>
      Object.fromEntries(kaartVoor(id)?.vakken.map((v) => [v.plek, v.stand]) ?? []);
    expect(stand('online/project/run')).toEqual({
      windows: 'hier',
      ubuntu: 'leeg',
      github: 'project',
      server: 'geen',
    });
    expect(stand('online/linux/klonen')).toMatchObject({ ubuntu: 'hier', windows: 'project' });
    expect(stand('online/linux/pushen')).toMatchObject({ ubuntu: 'hier', windows: 'oud' });
    expect(stand('online/server/huren')).toMatchObject({ server: 'hier', ubuntu: 'hier' });
    expect(stand('online/server/gebruiker')).toMatchObject({ server: 'hier', ubuntu: 'project' });
    expect(stand('online/server/terugzetten')).toMatchObject({ ubuntu: 'hier', server: 'project' });
    expect(stand('online/server/naam')).toMatchObject({ ubuntu: 'hier', server: 'leeg' });
    expect(stand('online/server/voordeur')).toMatchObject({ ubuntu: 'hier', server: 'hier' });
    expect(stand('online/extra/ophalen')).toMatchObject({ server: 'project' });
    expect(kaartVoor('online/index')).toBeNull();
  });

  it('toont als root de prompt van root', () => {
    const zin = (id: string) => kaartVoor(id)?.vakken.find((v) => v.plek === 'server')?.zin;
    expect(zin('online/server/huren')).toBe('root@server:~#');
    expect(zin('online/server/gebruiker')).toBe('root@server:~#');
    expect(zin('online/server/sleutel')).toBe('sam@server:~$');
  });

  it('zegt een stap in woorden', () => {
    expect(richting({ van: 'github', naar: 'server', met: 'git pull' })).toBe(
      'van GitHub naar je server',
    );
    expect(reeks([4, 5])).toBe('4 en 5');
    expect(reeks([24, 25, 26, 28, 29, 30, 41])).toBe('24 tot en met 26, 28 tot en met 30 en 41');
    const push = verbindingen().find((v) => v.stap.van === 'ubuntu' && v.stap.met === 'git push');
    expect(push?.lessen.slice(0, 2)).toEqual([12, 15]);
  });
});

describe('de plek van het kaartje', () => {
  // Bovenaan de les, bij de voorkennis: dan staat het op het eerste scherm,
  // of met de voorkennis op de stap Vooraf. Begint de les met een ###, dan
  // onder die kop (anders werd het een stap De basis).
  it('staat in elke les één keer, bovenaan bij de voorkennis', () => {
    for (const les of LESSEN) {
      const regels = proza(bron(les.id));
      expect(
        regels.filter((r) => r.includes('<WaarBenJe')),
        les.id,
      ).toEqual(['<WaarBenJe />']);
      const titel = regels.findIndex((r) => r.startsWith('# '));
      const tag = regels.indexOf('<WaarBenJe />');
      const ervoor = regels.slice(titel + 1, tag).filter((r) => r.trim() !== '');
      expect(
        ervoor.every((r) => /^### /.test(r) || r.startsWith('<Voorkennis')),
        les.id,
      ).toBe(true);
      expect(ervoor.length, les.id).toBeLessThanOrEqual(2);
    }
  });

  it('staat op de startpagina als overzicht', () => {
    expect(bron('online/index')).toContain('<WaarBenJe overzicht />');
  });
});
