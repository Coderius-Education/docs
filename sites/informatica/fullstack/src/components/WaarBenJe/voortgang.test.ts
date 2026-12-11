import { describe, expect, it } from 'vitest';
import { LESSEN } from './route';
import { START, VOORTGANG } from './voortgang';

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
      if (nr > 0 && bouwtOp.length === 0) fout.push(`${id}: bouwt op niets`);
      if (bouwtOp.length > 2) fout.push(`${id}: op meer dan twee stappen`);
      if (new Set(bouwtOp).size !== bouwtOp.length) fout.push(`${id}: dubbel`);
      for (const eerder of bouwtOp) {
        const waar = ids.indexOf(eerder);
        if (waar < 0 || waar >= nr) fout.push(`${id}: ${eerder} komt niet eerder`);
      }
    }
    expect(fout).toEqual([]);
    expect(VOORTGANG[ids[0]].bouwtOp).toEqual([]);
    expect(START).toMatch(/FastAPI-route/);
  });

  it('de zinnen zijn kort, zonder punt, en elke stap zegt iets anders', () => {
    const fout: string[] = [];
    for (const id of ids) {
      const { erbij, werkt } = VOORTGANG[id];
      if (erbij.length > 60) fout.push(`${id}: erbij is ${erbij.length} tekens`);
      if (werkt.length > 45) fout.push(`${id}: werkt is ${werkt.length} tekens`);
      if (/[.!?]$/.test(erbij) || /[.!?]$/.test(werkt)) fout.push(`${id}: punt aan het eind`);
      if (erbij === werkt) fout.push(`${id}: erbij en werkt zijn gelijk`);
    }
    const werkt = ids.map((id) => VOORTGANG[id].werkt);
    const erbij = ids.map((id) => VOORTGANG[id].erbij);
    expect(fout).toEqual([]);
    expect(new Set(werkt).size).toBe(werkt.length);
    expect(new Set(erbij).size).toBe(erbij.length);
  });
});
