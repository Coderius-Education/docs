import { describe, expect, it } from 'vitest';
import { isStukVanMain, voegIn } from './voegin';

// main.py van een script in Veiligheid: de stand van de les ervoor, met wat
// de les tot het script in main.py liet zetten (voegin.ts).

const main = `from fastapi import FastAPI, Form

app = FastAPI()

@app.get("/")
async def root():
    return {"ok": True}

@app.post("/bericht")
async def bericht(naam: str = Form(...)):
    return {"lengte": len(naam)}
`;

describe('een stuk in main.py zetten', () => {
  it('vervangt een functie met dezelfde naam, met zijn decorator', () => {
    const uit = voegIn(
      main,
      '@app.post("/bericht")\nasync def bericht(naam: str = Form(..., max_length=20)):\n    return {"lengte": len(naam)}\n',
    );
    expect(uit).toContain('max_length=20');
    expect(uit.match(/async def bericht/g)).toHaveLength(1);
  });

  it('zet een nieuwe functie achteraan en een nieuwe import bij de imports', () => {
    const uit = voegIn(
      main,
      'from html import escape\n\n@app.get("/zoek")\nasync def zoek(term: str):\n    return term\n',
    );
    expect(uit.indexOf('from html import escape')).toBeLessThan(uit.indexOf('app = FastAPI()'));
    expect(uit.trimEnd().endsWith('return term')).toBe(true);
  });

  it('vervangt de regel met FastAPI(…), ook over meer regels', () => {
    const uit = voegIn(main, 'app = FastAPI(\n    docs_url=None,\n    openapi_url=None,\n)\n');
    expect(uit).toContain('docs_url=None');
    expect(uit).not.toContain('app = FastAPI()\n');
  });

  it('een import van dezelfde module vervangt de oude', () => {
    const uit = voegIn(main, 'from fastapi import FastAPI, Form, HTTPException\n');
    expect(uit.match(/from fastapi import/g)).toHaveLength(1);
    expect(uit).toContain('HTTPException');
  });

  it('een regel uit een functie (ingesprongen) verandert niets', () => {
    expect(voegIn(main, '    return escape(term)\n')).toBe(main);
  });

  it('zet een nieuwe toewijzing vóór de eerste functie: een decorator heeft hem nodig', () => {
    const uit = voegIn(main, 'from slowapi import Limiter\n\nlimiter = Limiter(key_func=print)\n');
    expect(uit.indexOf('limiter = Limiter')).toBeLessThan(uit.indexOf('@app.get("/")'));
    const met = voegIn(uit, 'app.state.limiter = limiter\n');
    expect(met.indexOf('app.state.limiter')).toBeLessThan(met.indexOf('@app.get("/")'));
  });
});

describe('wat een stuk van main.py is', () => {
  it('imports, toewijzingen, functies en app.-regels; geen print of lus', () => {
    expect(isStukVanMain('from slowapi import Limiter\n\nlimiter = Limiter()\n')).toBe(true);
    expect(isStukVanMain('app.state.limiter = limiter\n')).toBe(true);
    expect(isStukVanMain('@app.get("/")\nasync def root():\n    return 1\n')).toBe(true);
    expect(isStukVanMain('import httpx\n\nfor i in range(3):\n    print(i)\n')).toBe(false);
    expect(isStukVanMain('print("hoi")\n')).toBe(false);
  });

  it('een # in een string of een string over meer regels breekt het opdelen niet', () => {
    // Review: met "color:#c00" stond de rest van main.py in één deel, en kwam
    // een vervangen /zoek er als tweede route bij; FastAPI nam de eerste.
    const met = `from fastapi import FastAPI

app = FastAPI()

@app.get("/kleur")
async def kleur():
    return "<p style='color:#c00'>hoi</p>"

@app.get("/tekst")
async def tekst():
    return \"\"\"
eerste regel
tweede (regel
\"\"\"

@app.get("/zoek")
async def zoek(term: str):
    return term
`;
    const uit = voegIn(
      met,
      '@app.get("/zoek")\nasync def zoek(term: str):\n    return escape(term)\n',
    );
    expect(uit.match(/async def zoek/g)).toHaveLength(1);
    expect(uit).toContain('return escape(term)');
    expect(uit).toContain('eerste regel\ntweede (regel\n');
  });

  it('een decorator over meer regels, try/except en commentaar bovenaan blijven bij hun deel', () => {
    const met = `import json\n\napp = 1\n\n@app.get(\n    "/a",\n)\nasync def a():\n    return 1\n\ntry:\n    import x\nexcept ImportError:\n    x = None\n`;
    const uit = voegIn(
      met,
      '# de nieuwe versie\n@app.get(\n    "/a",\n)\nasync def a():\n    return 2\n',
    );
    expect(uit.match(/@app\.get\(/g)).toHaveLength(1);
    expect(uit).toContain('return 2');
    expect(uit).toContain('try:\n    import x\nexcept ImportError:\n    x = None');
  });

  it('twee functies met een decorator over meer regels: het stuk vervangt de goede', () => {
    // De sleutel was de regel ")", en dan verving een stuk voor b de functie a.
    const met = `app = 1\n\n@app.get(\n    "/a",\n)\nasync def a():\n    return 1\n\n@app.get(\n    "/b",\n)\nasync def b():\n    return 2\n`;
    const uit = voegIn(met, '@app.get(\n    "/b",\n)\nasync def b():\n    return 3\n');
    expect(uit).toContain('async def a():\n    return 1');
    expect(uit).toContain('async def b():\n    return 3');
    expect(uit).not.toContain('return 2');
    expect(isStukVanMain('@app.get(\n    "/b",\n)\nasync def b():\n    return 3\n')).toBe(true);
  });

  it('twee functies met dezelfde naam: de decorator beslist', () => {
    const met = `app = 1\n\n@app.get("/p")\ndef pagina():\n    return 1\n\n@app.post("/p")\ndef pagina():\n    return 2\n`;
    const uit = voegIn(met, '@app.post("/p")\ndef pagina():\n    return 3\n');
    expect(uit).toContain('return 1');
    expect(uit).toContain('return 3');
    expect(uit).not.toContain('return 2');
  });

  it('commentaar achter een import gaat niet over de namen heen', () => {
    const met = 'from fastapi import FastAPI  # de app\n\napp = FastAPI()\n';
    const uit = voegIn(met, 'from fastapi import FastAPI, Form\n');
    expect(uit).toMatch(/^from fastapi import FastAPI, Form$/m);
    const haakjes = 'from fastapi import (\n    FastAPI,  # app\n    Form,\n)\n\napp = FastAPI()\n';
    expect(voegIn(haakjes, 'from fastapi import Cookie\n')).toMatch(
      /^from fastapi import FastAPI, Form, Cookie$/m,
    );
  });

  it('een toewijzing komt na app = FastAPI(), ook als er een hulpfunctie boven staat', () => {
    const met = `from fastapi import FastAPI\n\ndef hulp():\n    return 1\n\napp = FastAPI()\n\n@app.get("/")\ndef home():\n    return hulp()\n`;
    const uit = voegIn(met, 'app.state.limiter = limiter\n');
    expect(uit.indexOf('app = FastAPI()')).toBeLessThan(uit.indexOf('app.state.limiter'));
    expect(uit.indexOf('app.state.limiter')).toBeLessThan(uit.indexOf('@app.get'));
  });

  it('een import met één naam erbij gooit de namen die er al stonden niet weg', () => {
    const uit = voegIn(main, 'from fastapi import Cookie\n');
    expect(uit).toContain('from fastapi import FastAPI, Form, Cookie');
  });

  it('een nieuwe functie komt vóór if __name__', () => {
    const met = `${main}\nif __name__ == "__main__":\n    print(1)\n`;
    const uit = voegIn(met, '@app.get("/nieuw")\nasync def nieuw():\n    return 1\n');
    expect(uit.indexOf('def nieuw')).toBeLessThan(uit.indexOf('if __name__'));
  });
});
