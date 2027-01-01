import { describe, expect, it } from 'vitest';
import { LESSEN } from './route';
import { VOORTGANG } from './voortgang';

// Bovenaan elke stap van Online zetten: wat er al werkt (de stappen waar deze
// op bouwt) en wat de stap erbij legt. De zinnen staan op het eerste scherm
// van de les, naast elkaar in het kaartje, en moeten dus kort zijn.

const ids = LESSEN.map((l) => l.id);

describe('Al gelukt en Nu erbij', () => {
  it('elke stap van de route heeft ze, en geen andere', () => {
    expect(Object.keys(VOORTGANG).sort()).toEqual([...ids].sort());
  });

  it('een stap bouwt alleen op eerdere stappen, en alleen de eerste op niets', () => {
    const fout: string[] = [];
    for (const [nr, id] of ids.entries()) {
      const { bouwtOp } = VOORTGANG[id];
      const { vooraf } = VOORTGANG[id];
      // Bouwt een stap op niets uit deze route, dan zegt vooraf waarop wel.
      if (bouwtOp.length === 0 && !vooraf) fout.push(`${id}: bouwt op niets`);
      if (bouwtOp.length > 0 && vooraf) fout.push(`${id}: vooraf naast bouwtOp`);
      if (bouwtOp.length > 2) fout.push(`${id}: op meer dan twee stappen`);
      if (new Set(bouwtOp).size !== bouwtOp.length) fout.push(`${id}: dubbel`);
      for (const eerder of bouwtOp) {
        const waar = ids.indexOf(eerder);
        if (waar < 0 || waar >= nr) fout.push(`${id}: ${eerder} komt niet eerder`);
      }
    }
    expect(fout).toEqual([]);
    expect(VOORTGANG[ids[0]].bouwtOp).toEqual([]);
    expect(VOORTGANG[ids[0]].vooraf).toMatch(/FastAPI-route/);
    // Les 8 is een controle op de Linux-cursus: "les 7" van deze route in het
    // kaartje las naast "les 7.3 van de Linux-cursus" als dezelfde les.
    expect(VOORTGANG['online/linux/sleutel'].vooraf).toMatch(/Linux-cursus/);
  });

  it('de zinnen zijn kort, zonder punt, en elke stap zegt iets anders', () => {
    const fout: string[] = [];
    for (const id of ids) {
      const { erbij, werkt } = VOORTGANG[id];
      const lengte = (t: string) => t.replaceAll('`', '').length;
      if (lengte(erbij) > 60) fout.push(`${id}: erbij is ${lengte(erbij)} tekens`);
      if (lengte(werkt) > 45) fout.push(`${id}: werkt is ${lengte(werkt)} tekens`);
      if (/[.!?]$/.test(erbij) || /[.!?]$/.test(werkt)) fout.push(`${id}: punt aan het eind`);
      if (erbij === werkt) fout.push(`${id}: erbij en werkt zijn gelijk`);
    }
    const werkt = ids.map((id) => VOORTGANG[id].werkt);
    const erbij = ids.map((id) => VOORTGANG[id].erbij);
    expect(fout).toEqual([]);
    expect(new Set(werkt).size).toBe(werkt.length);
    expect(new Set(erbij).size).toBe(erbij.length);
  });

  it('een commando of bestandsnaam staat tussen backticks, zoals in de les', () => {
    // Doorloop als leerling: "fastapi run", "main.py" en "git pull" stonden in
    // het kaartje als gewone tekst, en in de les als code.
    const CODE =
      /fastapi (run|dev)|main\.py|requirements\.txt|\.venv|\/app\/data|compose\.yaml|docker (compose|run|ps)|gastenboek\.localhost|--host|--pull|\bcrontab\b|\bcron\b|127\.0\.0\.1|git (pull|push)|ssh -T|\bsudo\b/;
    const fout: string[] = [];
    for (const id of ids) {
      const { erbij, werkt, vooraf = '' } = VOORTGANG[id];
      for (const tekst of [erbij, werkt, vooraf]) {
        if ((tekst.match(/`/g) ?? []).length % 2)
          fout.push(`${id}: een backtick te veel in ${tekst}`);
        const kaal = tekst.replace(/`[^`]*`/g, '');
        if (CODE.test(kaal)) fout.push(`${id}: ${tekst}`);
      }
    }
    expect(fout).toEqual([]);
  });
});
