import { describe, expect, it } from 'vitest';
import { naastBestand } from './naast';

// De knop "Draai bezoeker.py": een script als tweede bezoeker van een
// FastAPI-app, zoals in een tweede terminal (Runner.runFile).
describe('naastBestand', () => {
  const kan = { runFile: async () => {} };

  it('een ander .py-bestand dan het startbestand', () => {
    expect(naastBestand(kan, 'bezoeker.py', 'main.py')).toBe('bezoeker.py');
    expect(naastBestand(kan, 'scripts/meet.py', 'main.py')).toBe('scripts/meet.py');
  });

  it('niet het startbestand: dat draait Uitvoeren', () => {
    expect(naastBestand(kan, 'main.py', 'main.py')).toBeNull();
  });

  it('niet een ander soort bestand, en niet zonder open bestand', () => {
    expect(naastBestand(kan, 'templates/home.html', 'main.py')).toBeNull();
    expect(naastBestand(kan, null, 'main.py')).toBeNull();
  });

  it('niet bij een runner die het niet kan', () => {
    expect(naastBestand({}, 'bezoeker.py', 'main.py')).toBeNull();
    expect(naastBestand(null, 'bezoeker.py', 'main.py')).toBeNull();
  });
});
