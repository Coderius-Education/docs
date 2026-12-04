import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { roboticaConfig, waarschuwingen } from './config';

// Een video van de rijdende robot (issue 239). Elke foto telt hier al als
// bewijs; een robot heeft zelf geen video's, dus elke video is een opname.

describe('roboticaConfig — video van de robot', () => {
  it('telt elke video als opname, en laat hem kiezen', () => {
    expect(roboticaConfig.classify('IMG_0423.MOV')).toBe('opname');
    expect(roboticaConfig.classify('robot.jpg')).toBe('image');
    expect(roboticaConfig.videoKinds).toEqual(['opname']);
    expect(roboticaConfig.accept.split(',')).toContain('.mov');
  });

  it("waarschuwt niet over foto's als er een video is", () => {
    const bestanden = (extra: Record<string, string>) =>
      Object.fromEntries(
        Object.entries({ 'main.py': 'print(1)', ...extra }).map(([path, content]) => [
          path,
          {
            path,
            kind: roboticaConfig.classify(path),
            content,
            sizeBytes: content.length,
            tooLarge: false,
          },
        ]),
      );
    const geenFoto = (extra: Record<string, string>) =>
      waarschuwingen(bestanden(extra)).find((w) => w.startsWith('Er staat geen foto'));
    expect(geenFoto({})).toContain("een paar foto's of een korte video");
    // Een video laat de onderkant met de sensoren niet zien: de melding blijft,
    // en vraagt dan om foto's (de review van de beelden, november 2026).
    expect(geenFoto({ 'rijden.mp4': '' })).toContain('onderkant met de sensoren');
    expect(geenFoto({ 'robot.jpg': '' })).toBeUndefined();
  });

  it("noemt de foto's in de strip zoals het overzicht, en adviseert een telefoon", () => {
    expect(roboticaConfig.beeldNamen).toEqual(['foto', "foto's"]);
    expect(roboticaConfig.videoAdvies).toContain('telefoon');
    expect(roboticaConfig.videoAdvies).not.toContain('computer');
  });

  it('Robot checken noemt de video, de grens en de iPhone', () => {
    const pagina = readFileSync(
      fileURLToPath(new URL('../pages/robot-checken.mdx', import.meta.url)),
      'utf8',
    );
    expect(pagina).toContain('**video**');
    expect(pagina).toContain('hooguit 60 MB');
    expect(pagina).toContain('Meest compatibel');
    expect(roboticaConfig.beeldenTitel).toBe("Foto's en video's");
    expect(pagina).toContain("onder Foto's en\n  video's");
  });
});
