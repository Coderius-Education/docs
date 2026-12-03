import { describe, expect, it } from 'vitest';
import { type Gebeurtenis, VAN_EDITOR, VAN_SPELER, Verbinding } from './verbinding';

const EIGEN = 'https://informatica.coderius.nl';

function maak() {
  const verstuurd: Record<string, unknown>[] = [];
  const v = new Verbinding(
    (b) => verstuurd.push(b),
    () => EIGEN,
  );
  const van = (data: Record<string, unknown>, origin = EIGEN) =>
    v.ontvang(origin, { bron: VAN_SPELER, ...data });
  return { v, verstuurd, van };
}

describe('de verbinding met de speler van play', () => {
  it('wacht op hallo van de speler, en niet van een andere herkomst', async () => {
    const { v, van } = maak();
    const wacht = v.wachtTotAanwezig(1000);
    van({ type: 'hallo' }, 'https://evil.example');
    expect(v.aanwezig).toBe(false);
    van({ type: 'hallo' });
    expect(await wacht).toBe(true);
  });

  it('geeft op als de speler niet antwoordt', async () => {
    const { v } = maak();
    expect(await v.wachtTotAanwezig(5)).toBe(false);
  });

  it('stuurt de bestanden en het startbestand mee', () => {
    const { v, verstuurd } = maak();
    v.start({ 'main.py': 'import play' }, 'main.py', () => {});
    expect(verstuurd.at(-1)).toEqual({
      bron: VAN_EDITOR,
      type: 'run',
      id: '1',
      bestanden: { 'main.py': 'import play' },
      entry: 'main.py',
    });
  });

  it('uitvoer van een eerdere run komt niet in de console van de nieuwe', () => {
    const { v, van } = maak();
    const eerste: Gebeurtenis[] = [];
    const tweede: Gebeurtenis[] = [];
    v.start({}, 'main.py', (g) => eerste.push(g));
    v.start({}, 'main.py', (g) => tweede.push(g));
    // De eerste is afgesloten toen de tweede begon.
    expect(eerste).toEqual([{ soort: 'einde' }]);
    van({ type: 'uitvoer', id: '1', tekst: 'oud\n' });
    van({ type: 'uitvoer', id: '2', tekst: 'nieuw\n' });
    expect(tweede).toEqual([{ soort: 'uitvoer', tekst: 'nieuw\n' }]);
  });

  it('een fout met einde sluit de run; Stop stuurt een stop en sluit hem ook', () => {
    const { v, verstuurd, van } = maak();
    const g: Gebeurtenis[] = [];
    v.start({}, 'main.py', (x) => g.push(x));
    van({ type: 'fout', id: '1', tekst: 'NameError\n', einde: true });
    expect(g).toEqual([{ soort: 'fout', tekst: 'NameError\n' }, { soort: 'einde' }]);

    const h: Gebeurtenis[] = [];
    v.start({}, 'main.py', (x) => h.push(x));
    v.stop();
    expect(verstuurd.at(-1)).toEqual({ bron: VAN_EDITOR, type: 'stop', id: '2' });
    expect(h).toEqual([{ soort: 'einde' }]);
  });
});
