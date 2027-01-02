import { afterEach, describe, expect, it, vi } from 'vitest';
import { SerialClient, type SerialPort } from './serial';

// Test het raw-paste-protocol tegen een nagemaakt board: een SerialPort van
// web-streams waarachter een klein state-machientje de MicroPython-kant
// naspeelt (raw REPL-prompt, window-handshake, stdout/stderr-frames). Zo
// draait de volledige runCode-flow zonder browser of hardware. De nep-poort
// komt binnen via een gestubde navigator.serial.requestPort.

const ENC = new TextEncoder();

class NepBoard {
  /** Alles wat de client naar het board schreef, als bytes. */
  geschreven: number[] = [];
  /** De code-bytes die tijdens raw-paste binnenkwamen. */
  codeBytes: number[] = [];
  /** Waarmee de poort geopend werd (baudRate). */
  openOpties: { baudRate: number } | null = null;
  gesloten = false;

  private stand: 'normaal' | 'raw' | 'paste' = 'normaal';
  private beginReeks: number[] = [];
  private ontvangenInWindow = 0;
  private stuur!: (bytes: number[] | Uint8Array | string) => void;
  private kabelLos!: (e: Error) => void;

  constructor(
    private window: number,
    private stdout: string,
    private stderr: string,
    private rawPasteOndersteund = true,
    /** stuur stdout druppelsgewijs met echte vertraging, zoals een print-loop */
    private druppelStdout = false,
    /** stuur na de EOF-ack niets meer, zodat de client blijft wachten */
    private zwijgNaEof = false,
  ) {}

  /** Laat het board uit zichzelf tekst sturen (zoals print-uitvoer van main.py). */
  stuurTekst(t: string): void {
    this.stuur(t);
  }

  /** Simuleer een losgetrokken kabel: de leesstroom faalt hard. */
  trekKabelLos(): void {
    this.kabelLos(new Error('unplugged'));
  }

  maakPoort(): SerialPort {
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const readable = new ReadableStream<Uint8Array>({
      start: (c) => {
        controller = c;
        this.kabelLos = (e) => controller.error(e);
      },
    });
    this.stuur = (bytes) => {
      controller.enqueue(typeof bytes === 'string' ? ENC.encode(bytes) : new Uint8Array(bytes));
    };
    const writable = new WritableStream<Uint8Array>({
      write: (chunk) => {
        for (const b of chunk) this.verwerkByte(b);
      },
    });
    return {
      readable,
      writable,
      open: async (options) => {
        this.openOpties = options;
      },
      close: async () => {
        this.gesloten = true;
      },
      getInfo: () => ({ usbVendorId: 0x2341, usbProductId: 0x025b }),
    };
  }

  private verwerkByte(b: number): void {
    this.geschreven.push(b);
    if (this.stand === 'paste') {
      if (b === 0x04) {
        // einde input: ack, dan stdout- en stderr-frames en de raw-prompt
        this.stand = 'raw';
        this.stuur([0x04]);
        if (this.zwijgNaEof) return; // programma "draait" en print niets
        const sluitAf = () => {
          this.stuur([0x04]);
          this.stuur(this.stderr);
          this.stuur([0x04]);
          this.stuur('>');
        };
        if (this.druppelStdout) {
          // eerste helft nu, tweede helft en het einde pas later — zoals een
          // programma dat al draaiend print
          const helft = Math.ceil(this.stdout.length / 2);
          this.stuur(this.stdout.slice(0, helft));
          setTimeout(() => {
            this.stuur(this.stdout.slice(helft));
            setTimeout(sluitAf, 5);
          }, 5);
        } else {
          this.stuur(this.stdout);
          sluitAf();
        }
        return;
      }
      this.codeBytes.push(b);
      this.ontvangenInWindow += 1;
      if (this.ontvangenInWindow === this.window) {
        this.ontvangenInWindow = 0;
        this.stuur([0x01]); // window vrijgeven
      }
      return;
    }

    // begin-reeks van raw-paste: 0x05 0x41 0x01
    if (this.beginReeks.length > 0 || b === 0x05) {
      this.beginReeks.push(b);
      if (this.beginReeks.length === 3) {
        const klopt =
          this.beginReeks[0] === 0x05 && this.beginReeks[1] === 0x41 && this.beginReeks[2] === 0x01;
        this.beginReeks = [];
        if (klopt) {
          if (!this.rawPasteOndersteund) {
            this.stuur([0x52, 0x00]); // 'R' zonder support-vlag
            return;
          }
          this.stand = 'paste';
          this.ontvangenInWindow = 0;
          this.stuur([0x52, 0x01, this.window & 0xff, this.window >> 8, 0x01]);
        }
      }
      return;
    }

    if (b === 0x01) {
      this.stand = 'raw';
      this.stuur('raw REPL; CTRL-B to exit\r\n>');
    } else if (b === 0x02) {
      this.stand = 'normaal';
    }
    // 0x03 (Ctrl-C) en gewone REPL-invoer: geen reactie nodig
  }
}

interface RequestPortOptions {
  filters: { usbVendorId?: number; usbProductId?: number }[];
}

/** Stub WebSerial: requestPort levert de nep-poort en onthoudt de gevraagde filters. */
function stubWebSerial(poort: SerialPort): { gevraagd: RequestPortOptions[] } {
  const gevraagd: RequestPortOptions[] = [];
  vi.stubGlobal('navigator', {
    serial: {
      requestPort: async (options: RequestPortOptions) => {
        gevraagd.push(options);
        return poort;
      },
    },
  });
  return { gevraagd };
}

async function verbonden(board: NepBoard): Promise<SerialClient> {
  stubWebSerial(board.maakPoort());
  const client = new SerialClient();
  await client.connect();
  return client;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('SerialClient.connect', () => {
  it('weigert zonder WebSerial in de browser', async () => {
    vi.stubGlobal('navigator', {});
    await expect(new SerialClient().connect()).rejects.toThrow('WebSerial niet ondersteund');
    expect(SerialClient.isSupported()).toBe(false);
  });

  it('vraagt alleen RP2040-poorten en opent op 115200 baud', async () => {
    const board = new NepBoard(64, '', '');
    const { gevraagd } = stubWebSerial(board.maakPoort());
    const client = new SerialClient();

    await client.connect();

    expect(gevraagd).toEqual([{ filters: [{ usbVendorId: 0x2341 }, { usbVendorId: 0x2e8a }] }]);
    expect(board.openOpties).toEqual({ baudRate: 115200 });
    expect(client.status).toBe('connected');
  });

  it('sluit de poort bij disconnect en meldt zich daarna als disconnected', async () => {
    const board = new NepBoard(64, '', '');
    const client = await verbonden(board);

    await client.disconnect();

    expect(board.gesloten).toBe(true);
    expect(client.status).toBe('disconnected');
  });
});

describe('SerialClient raw-paste', () => {
  it('stuurt code naar het board en geeft stdout en stderr terug', async () => {
    const board = new NepBoard(64, 'hallo\r\n', '');
    const client = await verbonden(board);

    const { stdout, stderr } = await client.runCode('print("hallo")');

    expect(stdout).toBe('hallo\r\n');
    expect(stderr).toBe('');
    expect(new TextDecoder().decode(new Uint8Array(board.codeBytes))).toBe('print("hallo")');
  });

  it('geeft een traceback op stderr onaangetast door', async () => {
    const board = new NepBoard(64, '', 'Traceback (most recent call last):\r\nNameError: x\r\n');
    const client = await verbonden(board);

    const { stderr } = await client.runCode('x');

    expect(stderr).toContain('NameError');
  });

  it('respecteert het window: lange code komt volledig aan', async () => {
    // Window van 16 bytes dwingt meerdere rondes flow-control af.
    const board = new NepBoard(16, '', '');
    const client = await verbonden(board);
    const code = `teller = 0\n${'teller = teller + 1\n'.repeat(10)}`;

    await client.runCode(code);

    expect(new TextDecoder().decode(new Uint8Array(board.codeBytes))).toBe(code);
  });

  it('buffert druppelsgewijze uitvoer tot het frame compleet is', async () => {
    const board = new NepBoard(64, 'Links: 800\r\nLinks: 5000\r\n', '', true, true);
    const client = await verbonden(board);

    const { stdout } = await client.runCode('x');

    expect(stdout).toBe('Links: 800\r\nLinks: 5000\r\n');
  });

  it('meldt een board zonder raw-paste-ondersteuning', async () => {
    const board = new NepBoard(64, '', '', false);
    const client = await verbonden(board);

    await expect(client.runCode('x = 1')).rejects.toThrow('raw-paste niet ondersteund');
  });

  it('is busy tijdens een run en verlaat de raw REPL na afloop weer (Ctrl-B)', async () => {
    const board = new NepBoard(64, '', '');
    const client = await verbonden(board);

    const run = client.runCode('x = 1');
    expect(client.status).toBe('busy');
    await run;

    expect(board.geschreven).toContain(0x02);
    expect(client.status).toBe('connected');
  });

  it('typt een losse regel in de normale REPL met regeleinde', async () => {
    const board = new NepBoard(64, '', '');
    const client = await verbonden(board);

    await client.typeLine('print(1)');

    expect(new TextDecoder().decode(new Uint8Array(board.geschreven))).toBe('print(1)\r\n');
  });

  it('weigert typeLine terwijl een run bezig is', async () => {
    const board = new NepBoard(64, '', '', true, false, true);
    const client = await verbonden(board);

    const run = client.runCode('while True:\n    pass', 200);
    await new Promise((r) => setTimeout(r, 100));
    await expect(client.typeLine('print(1)')).rejects.toThrow('not in normal REPL');

    await expect(run).rejects.toThrow('read timeout');
  });

  it('geeft spontane board-uitvoer door via onData', async () => {
    const board = new NepBoard(64, '', '');
    const client = await verbonden(board);
    const ontvangen: string[] = [];
    client.onData = (t) => ontvangen.push(t);

    board.stuurTekst('rondje\r\n');
    await new Promise((r) => setTimeout(r, 10));

    expect(ontvangen.join('')).toBe('rondje\r\n');
  });

  it('meldt kabelverlies via onDisconnect, en een lopende run stopt meteen', async () => {
    // De Online Editor had een eigen kopie van deze client waarin de run pas
    // stopte als de leestijd om was: een halve minuut "bezig" zonder kabel.
    const board = new NepBoard(64, '', '', true, false, true);
    const client = await verbonden(board);
    const onDisconnect = vi.fn();
    client.onDisconnect = onDisconnect;

    const run = client.runCode('while True:\n    pass', 5000);
    const fout = run.catch((e: Error) => e.message);
    // wacht tot de run voorbij de 50ms-interruptpauze van enterRawRepl is en
    // echt op de stdout-frame wacht
    await new Promise((r) => setTimeout(r, 120));
    board.trekKabelLos();

    expect(await fout).toBe('disconnected');
    expect(onDisconnect).toHaveBeenCalledTimes(1);
  });

  it('streamt uitvoer live via onOutput en levert dezelfde tekst als resultaat', async () => {
    const board = new NepBoard(64, 'Links: 800\r\nLinks: 5000\r\n', '', true, true);
    const client = await verbonden(board);
    const live: string[] = [];

    const { stdout, stderr } = await client.runCode('x', 0, (t) => live.push(t));

    expect(live.join('')).toBe('Links: 800\r\nLinks: 5000\r\n');
    expect(stdout).toBe('Links: 800\r\nLinks: 5000\r\n');
    expect(stderr).toBe('');
    // de eerste helft kwam binnen vóór het einde van het programma
    expect(live.length).toBeGreaterThan(1);
  });

  it('streamt ook stderr, zodat een traceback live zichtbaar is', async () => {
    const board = new NepBoard(64, 'output\r\n', 'NameError: x\r\n');
    const client = await verbonden(board);
    const live: string[] = [];

    const { stderr } = await client.runCode('x', 0, (t) => live.push(t));

    expect(live.join('')).toContain('NameError');
    expect(stderr).toBe('NameError: x\r\n');
  });

  it('een board dat niet antwoordt, houdt de editor niet op bezig', async () => {
    // Een nieuw board zonder MicroPython. De melding kwam wel, maar daarna
    // bleef de status 'busy': in de editor van robotica stonden alle knoppen
    // uit, ook Verbreek, tot de leerling de pagina herlaadde.
    vi.useFakeTimers();
    try {
      let stuur = (_: string) => {};
      const client = new SerialClient();
      client.attach({
        readable: new ReadableStream<Uint8Array>({
          start: (c) => {
            stuur = (t) => c.enqueue(ENC.encode(t));
          },
        }),
        writable: new WritableStream<Uint8Array>(),
        open: async () => {},
        close: async () => {},
      });
      const ontvangen: string[] = [];
      client.onData = (t) => ontvangen.push(t);
      const fout = client.runCode('x = 1').catch((e: Error) => e.message);
      await vi.advanceTimersByTimeAsync(6000);

      expect(await fout).toBe('read timeout (pattern not seen)');
      expect(client.status).toBe('connected');
      // En wat het board daarna nog zegt, komt weer in de shell.
      stuur('hoi\r\n');
      await vi.advanceTimersByTimeAsync(0);
      expect(ontvangen.join('')).toBe('hoi\r\n');
    } finally {
      vi.useRealTimers();
    }
  });

  it('een tweede opdracht laat het programma dat draait met rust', async () => {
    // Elke opdracht begint met Ctrl-C, dus een tweede zette de robot stil.
    const board = new NepBoard(64, '', '', true, false, true);
    const client = await verbonden(board);
    const eerste = client.runCode('while True:\n    pass', 0, () => {});
    await new Promise((r) => setTimeout(r, 120));
    const tot = board.geschreven.length;

    await expect(client.runCode('x = 1')).rejects.toThrow('board is bezig');

    expect(board.geschreven).toHaveLength(tot);
    expect(client.status).toBe('busy');
    board.trekKabelLos();
    await expect(eerste).rejects.toThrow('disconnected');
  });

  it('geeft de USB-info van de poort door', async () => {
    const client = await verbonden(new NepBoard(64, '', ''));
    expect(client.portInfo).toEqual({ usbVendorId: 0x2341, usbProductId: 0x025b });
  });

  it('rejecteert een lopende run zodra de kabel loskomt', async () => {
    // Het stream-leestype heeft bewust geen timeout; zonder pending-reject in
    // readLoop zou deze promise voor altijd blijven hangen.
    const board = new NepBoard(64, '', '', true, false, true);
    const client = await verbonden(board);

    const run = client.runCode('while True:\n    pass', 0, () => {});
    // wacht tot de run voorbij de 50ms-interruptpauze van enterRawRepl is en
    // echt in de streaming-leesfase hangt
    await new Promise((r) => setTimeout(r, 120));
    board.trekKabelLos();

    await expect(run).rejects.toThrow('disconnected');
  });
});
