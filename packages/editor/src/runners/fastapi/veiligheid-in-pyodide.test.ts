import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PYODIDE_DIR } from '@coderius/python-runner/pyodide-in-node';
import { siteDir } from '@coderius/shared/sites';
import { beforeAll, describe, expect, it } from 'vitest';
import { INSTALLEER_BEZOEKER } from './bezoeker';
import {
  EXTRA,
  EXTRA_MAP,
  EXTRA_VEILIGHEID,
  INSTALLEER,
  INSTALLEER_EXTRA,
  PAKKETTEN,
  PAKKETTEN_VEILIGHEID,
} from './server';

// De route Veiligheid van Fullstack in de editor. Elke les daar eindigt met
// een groen blok, vaak met de uitvoer van een script dat als tweede bezoeker
// aanklopt bij de server van de leerling. src/gelukt/draai.py van fullstack
// doet die blokken in CI na met uvicorn; deze test doet hetzelfde met de
// FastAPI-runner van de editor en een script als tweede bezoeker
// (bezoeker.ts), met dezelfde markers en dezelfde vergelijking (draai.py
// zelf, in Pyodide). Zo zie je wat een leerling in de editor anders krijgt
// dan op zijn eigen computer.
//
// Wat anders is, staat in AFWIJKINGEN, met de reden. Een blok dat er niet in
// staat en niet klopt, is een fout van de editor; een blok dat erin staat en
// wel klopt, hoort eruit.

const ROOT = fileURLToPath(new URL('../../../../..', import.meta.url));
const WHEELS = join(ROOT, siteDir('ide'), 'static', 'pyodide');
const FULLSTACK = join(ROOT, siteDir('fullstack'));

const AFWIJKINGEN: Record<string, string> = {
  'invoer/maxlength: te_groot.py':
    'Starlette 0.47 (in Pyodide 0.29) weigert een formulierveld van meer dan een megabyte nog niet: 200 in plaats van 400.',
  'invoer/fouten-lezen: fouten.py':
    'FastAPI 0.116 (in Pyodide 0.29) ziet een leeg formulierveld niet als ontbrekend: geen "bericht missing".',
  'wachtwoorden/registreren: lees_database.py':
    'argon2-cffi kiest in WebAssembly p=1 (geen threads), de les toont p=4.',
  'wachtwoorden/rehash: tim.py':
    'argon2-cffi kiest in WebAssembly p=1 (geen threads), de les toont p=4.',
};

const HARNAS = String.raw`# Speelt de Gelukt-blokken van Veiligheid na in Pyodide, zoals
# src/gelukt/draai.py dat met uvicorn doet: dezelfde markers en dezelfde
# vergelijking, maar de server is de FastAPI-runner van de editor en een
# script is een tweede bezoeker via bezoeker.py.

import contextlib
import json
import io
import os
import shutil
import sys
import traceback
from pathlib import Path

sys.dont_write_bytecode = True
sys.path.insert(0, "/site/src/gelukt")
import draai  # noqa: E402

import _coderius_fastapi as server  # noqa: E402
import _coderius_bezoeker as bezoeker  # noqa: E402
import httpx  # noqa: E402

server_log = io.StringIO()
bezoeker.server_uit = server_log
bezoeker.actief = True


class App:
    def __init__(self, map_: Path):
        self.map = map_
        self.main = None

    async def zorg_dat_hij_draait(self):
        main = (self.map / "main.py").read_text(encoding="utf-8")
        if server._app is not None and main == self.main:
            return
        await server.stop()
        for naam in [m for m in sys.modules if getattr(sys.modules[m], "__file__", "") and str(sys.modules[m].__file__).startswith(str(self.map))]:
            del sys.modules[naam]
        ruimte = {"__name__": "__main__", "__file__": str(self.map / "main.py")}
        with contextlib.redirect_stdout(server_log):
            exec(compile(main, "main.py", "exec"), ruimte)
            uit = await server.start(ruimte)
        if '"fout"' in uit:
            raise RuntimeError(f"de app start niet: {uit[:300]}")
        self.main = main


def draai_script(map_: Path, naam: str) -> str:
    code = (map_ / naam).read_text(encoding="utf-8")
    buf = io.StringIO()
    ruimte = {"__name__": "__main__", "__file__": str(map_ / naam)}
    with contextlib.redirect_stdout(buf):
        try:
            exec(compile(code, naam, "exec"), ruimte)
        except SystemExit:
            pass
        except BaseException:  # noqa: BLE001
            # Zoals python script.py: de traceback komt in de uitvoer.
            buf.write(traceback.format_exc())
    return buf.getvalue()


def haal(pad: str, formulier: str | None = None) -> str:
    if formulier is None:
        r = httpx.get(f"http://127.0.0.1:8000{pad}")
    else:
        r = httpx.post(
            f"http://127.0.0.1:8000{pad}",
            content=formulier.encode("utf-8"),
            headers={"content-type": "application/x-www-form-urlencoded"},
        )
    return r.text


async def doe_reeks(reeks: str, lessen: list[str]):
    fouten: list[str] = []
    gedaan = 0
    map_ = Path(f"/home/pyodide/{reeks}")
    shutil.rmtree(map_, ignore_errors=True)
    map_.mkdir(parents=True)
    os.chdir(map_)
    app = App(map_)
    try:
        for les in lessen:
            if les == "praktijk":
                continue
            naam = f"{reeks}/{les}"
            tekst = (draai.VEILIGHEID / reeks / f"{les}.mdx").read_text(encoding="utf-8")
            nieuwe_main = draai.stand(tekst)
            main_gezet = False
            tijdelijk = False
            for soort, waarde, blok in draai.stappen(tekst):
                try:
                    if soort == "bestand":
                        doel = map_ / waarde
                        doel.parent.mkdir(parents=True, exist_ok=True)
                        doel.write_text(blok, encoding="utf-8")
                    elif soort == "bovenaan":
                        doel = map_ / waarde
                        doel.write_text(blok + doel.read_text(encoding="utf-8"), encoding="utf-8")
                    elif soort == "erbij":
                        doel = map_ / waarde
                        doel.write_text(doel.read_text(encoding="utf-8") + "\n" + blok, encoding="utf-8")
                    elif soort == "vervang":
                        doel = map_ / waarde
                        doel.write_text(draai.vervang(doel.read_text(encoding="utf-8"), blok), encoding="utf-8")
                        if waarde == "main.py":
                            main_gezet = tijdelijk = True
                    elif soort == "weg":
                        for bestand in waarde.split():
                            (map_ / bestand).unlink(missing_ok=True)
                    elif soort in ("verstuur-ook", "open", "verstuur", "draai", "draai-ook"):
                        if nieuwe_main is not None and not main_gezet:
                            (map_ / "main.py").write_text(nieuwe_main, encoding="utf-8")
                            main_gezet = True
                        await app.zorg_dat_hij_draait()
                        if soort == "verstuur-ook":
                            pad, _, velden = waarde.partition(" ")
                            haal(pad, velden.strip())
                        elif soort in ("open", "verstuur"):
                            gedaan += 1
                            pad, _, velden = waarde.partition(" ")
                            kreeg = haal(pad, velden.strip() if soort == "verstuur" else None)
                            verschil = draai.vergelijk(blok, kreeg, None)
                            if verschil:
                                fouten.append(f"✗ {naam}: {soort} {waarde}\n" + "\n".join(verschil))
                        else:
                            script, _, optie = waarde.partition(";")
                            vrij = optie.split("vrij:", 1)[1].strip() if "vrij:" in optie else None
                            deel = "deel" in [o.strip() for o in optie.split(";")]
                            uitvoer = draai_script(map_, script.strip())
                            if soort == "draai":
                                gedaan += 1
                                verschil = draai.vergelijk(blok, uitvoer, vrij, deel)
                                if verschil:
                                    laatste = [r for r in uitvoer.strip().split("\n") if r][-1:]
                                    fouten.append(f"✗ {naam}: {script.strip()}\n" + "\n".join(verschil) + f"\n    laatste regel: {laatste}")
                except Exception as e:  # noqa: BLE001
                    gedaan += soort in ("open", "verstuur", "draai")
                    fouten.append(f"✗ {naam}: {soort} {waarde}: {type(e).__name__}: {e}")
            if nieuwe_main is not None and (tijdelijk or not main_gezet):
                (map_ / "main.py").write_text(nieuwe_main, encoding="utf-8")
    finally:
        await server.stop()
    return reeks, fouten, gedaan


async def alles(gekozen=()):
    """Alle reeksen; geeft JSON."""
    return json.dumps(await _alles(gekozen))


async def _alles(gekozen=()):
    regels = []
    totaal = goed = 0
    for reeks, lessen in draai.reeksen():
        if gekozen and reeks not in gekozen:
            continue
        reeks, fouten, gedaan = await doe_reeks(reeks, lessen)
        totaal += gedaan
        goed += gedaan - len(fouten)
        regels.append(f"{reeks}: {gedaan - len(fouten)} van {gedaan} Gelukt-blokken kloppen")
        regels.extend(fouten)
    return {"totaal": totaal, "goed": goed, "regels": regels, "gebruikt": bezoeker.gebruikt}
`;

// biome-ignore lint/suspicious/noExplicitAny: Pyodide levert hier geen types.
let pyodide: any;

beforeAll(async () => {
  const mod = await import(/* @vite-ignore */ pathToFileURL(join(PYODIDE_DIR, 'pyodide.mjs')).href);
  pyodide = await mod.loadPyodide({ indexURL: PYODIDE_DIR, packageBaseUrl: `${WHEELS}/` });
  await pyodide.loadPackage([...PAKKETTEN, ...PAKKETTEN_VEILIGHEID], { messageCallback: () => {} });
  pyodide.FS.mkdirTree(EXTRA_MAP);
  for (const naam of [...EXTRA, ...EXTRA_VEILIGHEID])
    pyodide.FS.writeFile(`${EXTRA_MAP}/${naam}`, readFileSync(join(WHEELS, naam)));
  pyodide.runPython(INSTALLEER_EXTRA);
  pyodide.runPython(INSTALLEER);
  pyodide.runPython(INSTALLEER_BEZOEKER);
  // De lessen en draai.py, zoals ze in de repo staan.
  pyodide.FS.mkdirTree('/site');
  pyodide.FS.mount(pyodide.FS.filesystems.NODEFS, { root: FULLSTACK }, '/site');
  pyodide.FS.mkdirTree('/harnas');
  pyodide.FS.writeFile('/harnas/naspelen.py', HARNAS);
  pyodide.runPython("import sys; sys.path.insert(0, '/harnas')");
}, 120_000);

describe('de groene blokken van Veiligheid in de editor', () => {
  it('kloppen, op de afwijkingen na', async () => {
    const uit = JSON.parse(
      await pyodide.runPythonAsync('import naspelen\nawait naspelen.alles()'),
    ) as { totaal: number; goed: number; regels: string[]; gebruikt: Record<string, number> };
    const mis = uit.regels.filter((r) => r.startsWith('✗'));
    const sleutels = mis.map((r) => r.split('\n')[0].replace(/^✗ /, '').split(';')[0].trim());
    // Elke reeks deed iets: een reeks met 0 blokken is een fout in het harnas.
    expect(uit.regels.filter((r) => / 0 van 0 /.test(r))).toEqual([]);
    expect(uit.totaal).toBeGreaterThanOrEqual(48);
    // Zonder JSPI (node 22) gaat het zonder lus, met JSPI (node 24, Chrome) met run_sync.
    expect(uit.gebruikt.zonder_lus + uit.gebruikt.run_sync).toBeGreaterThan(0);
    expect(
      sleutels.filter((s) => !(s in AFWIJKINGEN)),
      mis.join('\n'),
    ).toEqual([]);
    expect(Object.keys(AFWIJKINGEN).filter((s) => !sleutels.includes(s))).toEqual([]);
  }, 180_000);
});
