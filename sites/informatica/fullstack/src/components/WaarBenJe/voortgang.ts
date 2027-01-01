// Wat er al werkt als je aan een stap van Online zetten begint, en wat de stap
// erbij legt. Leerlingen zagen bij een stap waar ze typten (route.ts), maar
// niet waar de stap op voortbouwt: dat stond in lopende tekst ("Sinds les 18
// staan …"), elke keer anders, en pas na het begin van de les. Het kaartje
// bovenaan zet daarom per stap twee regels boven de plekken:
//
// - Hier bouw je op: de stappen waar deze op bouwt, elk met wat er na die stap
//   werkt (`werkt`), een link en een vinkje als de leerling hem afvinkte;
//   tussen backticks is code, zoals in de les;
// - Nu erbij: wat deze stap toevoegt (`erbij`).
//
// `voortgang.test.ts` eist voor elke stap van de route beide zinnen, dat
// `bouwtOp` alleen naar eerdere stappen wijst, en dat de zinnen kort zijn: het
// kaartje staat bovenaan het eerste scherm.

export type Voortgang = {
  /**
   * Waar een stap op bouwt als dat geen stap van deze route is (het gastenboek
   * uit de FastAPI-route, het sleutelpaar uit de Linux-cursus). Alleen bij een
   * lege `bouwtOp`.
   */
  vooraf?: string;
  /**
   * De stappen waar deze stap op voortbouwt (doc-id's, eerder in de route),
   * hooguit twee: elk is een regel in het kaartje, en met drie was het eerste
   * scherm van Je site op je domein te lang.
   */
  bouwtOp: string[];
  /** Wat de stap toevoegt, als zelfstandig naamwoord of korte zin. */
  erbij: string;
  /** Wat er werkt als de stap gelukt is, als feit ("Je site draait in Ubuntu"). */
  werkt: string;
};

const p = (naam: string) => `online/project/${naam}`;
const l = (naam: string) => `online/linux/${naam}`;
const d = (naam: string) => `online/docker/${naam}`;
const s = (naam: string) => `online/server/${naam}`;
const e = (naam: string) => `online/extra/${naam}`;

export const VOORTGANG: Record<string, Voortgang> = {
  [p('run')]: {
    vooraf: 'Je gastenboek uit de FastAPI-route draait met `fastapi dev`',
    bouwtOp: [],
    erbij: '`fastapi run` in plaats van `fastapi dev`, zoals op een server',
    werkt: 'Je site draait met `fastapi run`',
  },
  [p('herstarten')]: {
    bouwtOp: [p('run')],
    erbij: 'Herstarten na een wijziging in `main.py`',
    werkt: 'Een wijziging komt door na een herstart',
  },
  [p('adres')]: {
    bouwtOp: [p('run')],
    erbij: 'Kiezen waar je server luistert, met `--host`',
    werkt: 'Je site luistert alleen op `127.0.0.1`',
  },
  [p('requirements')]: {
    bouwtOp: [p('run')],
    erbij: '`requirements.txt` met je packages en hun versies',
    werkt: '`requirements.txt` staat op GitHub',
  },
  [p('repository')]: {
    bouwtOp: [p('requirements'), p('adres')],
    erbij: 'Een README die zegt hoe je je project start',
    werkt: 'Je repository heeft een README',
  },
  [p('proef')]: {
    // Eén stap: met twee was het eerste scherm 2 pixels te lang. De les draait
    // op pip install -r; de README komt alleen in een opdracht terug.
    bouwtOp: [p('requirements')],
    erbij: 'De proef: je project starten uit een verse map',
    werkt: 'Je project start uit een verse kloon',
  },
  [l('git')]: {
    bouwtOp: [p('proef')],
    erbij: 'Git in Ubuntu, met je naam en e-mailadres',
    werkt: 'Git in Ubuntu weet wie je bent',
  },
  [l('sleutel')]: {
    vooraf: 'Een sleutelpaar in Ubuntu, uit de Linux-cursus',
    bouwtOp: [],
    erbij: 'Controleren met `ssh -T` dat GitHub je sleutel kent',
    werkt: 'GitHub kent je sleutel uit Ubuntu',
  },
  [l('klonen')]: {
    bouwtOp: [l('sleutel')],
    erbij: 'Je eigen project in Ubuntu, gekloond met het ssh-adres',
    werkt: 'Je project staat in Ubuntu',
  },
  [l('venv')]: {
    bouwtOp: [l('klonen'), p('requirements')],
    erbij: 'Een virtual environment in Ubuntu met je packages',
    werkt: 'Je packages staan in Ubuntu, in `.venv`',
  },
  [l('run')]: {
    bouwtOp: [l('venv')],
    erbij: 'Je site starten in Ubuntu',
    werkt: 'Je site draait in Ubuntu',
  },
  [l('pushen')]: {
    bouwtOp: [l('git'), l('klonen')],
    erbij: 'Je eerste push vanuit Ubuntu; Windows laat je daarna los',
    werkt: 'Je pusht vanuit Ubuntu naar GitHub',
  },
  [d('installeren')]: {
    bouwtOp: [l('run')],
    erbij: 'Docker Engine met `apt`, en wat een image en een container is',
    werkt: 'Docker draait in Ubuntu',
  },
  [d('toegang')]: {
    bouwtOp: [d('installeren')],
    erbij: 'Jezelf in de groep `docker`, en een eerste container',
    werkt: '`docker` werkt zonder `sudo`',
  },
  [d('image')]: {
    bouwtOp: [d('toegang'), p('requirements')],
    erbij: 'Een Dockerfile en een image van je site',
    werkt: 'Je site zit in een image',
  },
  [d('container')]: {
    bouwtOp: [d('image')],
    erbij: 'Je image starten als container',
    werkt: 'Je site draait in een container',
  },
  [d('achtergrond')]: {
    bouwtOp: [d('container')],
    erbij: '`docker run -d --name`, en beheren met `docker ps`',
    werkt: 'Je container draait op de achtergrond',
  },
  [d('databases')]: {
    bouwtOp: [d('achtergrond')],
    erbij: 'Al je databases samen in één map: `data`',
    werkt: 'Je databases staan in `/app/data`',
  },
  [d('niet-als-root')]: {
    bouwtOp: [d('databases')],
    erbij: 'Je site als gewone gebruiker, niet als root',
    werkt: 'Je site draait als `app`, niet als root',
  },
  [d('volume')]: {
    bouwtOp: [d('databases'), d('niet-als-root')],
    erbij: 'Een volume, zodat berichten een nieuwe container overleven',
    werkt: 'Je berichten overleven een nieuwe container',
  },
  [d('compose')]: {
    bouwtOp: [d('volume')],
    erbij: '`compose.yaml`: alles met één commando',
    werkt: 'Je site start met `docker compose up`',
  },
  [d('voordeur')]: {
    bouwtOp: [d('compose')],
    erbij: 'Traefik als voordeur op poort 80',
    werkt: 'Traefik staat als voordeur',
  },
  [d('traefik')]: {
    bouwtOp: [d('compose'), d('voordeur')],
    erbij: 'Je site achter Traefik, op `gastenboek.localhost`',
    werkt: 'Je site draait achter Traefik',
  },
  [s('huren')]: {
    bouwtOp: [d('traefik'), l('sleutel')],
    erbij: 'Een server op internet, en inloggen als root',
    werkt: 'Je hebt een server en logt erop in',
  },
  [s('gebruiker')]: {
    bouwtOp: [s('huren')],
    erbij: 'Een eigen gebruiker die `sudo` mag',
    werkt: 'Je logt in als jezelf en mag `sudo`',
  },
  [s('sleutel')]: {
    bouwtOp: [s('gebruiker')],
    erbij: 'Alleen nog binnen met een sleutel, en niet als root',
    werkt: 'Je server laat alleen je sleutel binnen',
  },
  [s('naam')]: {
    bouwtOp: [s('huren')],
    erbij: 'Een domeinnaam die naar je server wijst',
    werkt: 'Je domeinnaam wijst naar je server',
  },
  [s('dichtzetten')]: {
    bouwtOp: [s('sleutel')],
    erbij: 'Een firewall: alleen ssh, 80 en 443',
    werkt: 'De firewall laat alleen ssh, 80 en 443 door',
  },
  [s('updates')]: {
    bouwtOp: [s('gebruiker')],
    erbij: 'Nakijken dat updates vanzelf komen, en herstarten',
    werkt: 'Ubuntu installeert updates vanzelf',
  },
  [s('docker')]: {
    bouwtOp: [d('toegang'), s('gebruiker')],
    erbij: 'Docker op de server, met een grens aan logboeken',
    werkt: 'Docker draait op de server',
  },
  [s('ophalen')]: {
    bouwtOp: [l('sleutel'), l('klonen')],
    erbij: 'Je project op de server, gekloond van GitHub',
    werkt: 'Je project staat op de server',
  },
  [s('voordeur')]: {
    bouwtOp: [d('voordeur'), s('ophalen')],
    erbij: 'Traefik op de server, als enige met een open poort',
    werkt: 'Traefik staat op je server',
  },
  [s('site')]: {
    bouwtOp: [s('voordeur'), s('naam')],
    erbij: 'Een `.env` met je domein, en je site achter Traefik',
    werkt: 'Je site staat op je domein',
  },
  [s('https')]: {
    bouwtOp: [s('site')],
    erbij: "HTTPS met een certificaat van Let's Encrypt",
    werkt: 'Je site opent met https',
  },
  [s('nieuwe-versie')]: {
    bouwtOp: [s('ophalen'), s('site')],
    erbij: 'Op de server: `git pull`, dan `docker compose up --build`',
    werkt: 'Je rolt een nieuwe versie uit',
  },
  [s('healthcheck')]: {
    bouwtOp: [s('nieuwe-versie')],
    erbij: 'Een healthcheck: Docker kijkt of je site werkt',
    werkt: 'Docker weet of je site gezond is',
  },
  [s('backup')]: {
    bouwtOp: [s('voordeur'), s('site')],
    erbij: 'Een back-up van databases en instellingen',
    werkt: 'Je eerste back-up staat in WSL',
  },
  [s('terugzetten')]: {
    bouwtOp: [s('backup'), d('niet-als-root')],
    erbij: 'Een back-up terugzetten in een volume',
    werkt: 'De berichten van je server staan in WSL',
  },
  [s('bijwerken')]: {
    bouwtOp: [s('updates'), s('healthcheck')],
    erbij: 'Nieuwe images van Python en Traefik, met `--pull`',
    werkt: 'Je images zijn bijgewerkt',
  },
  [e('portainer')]: {
    bouwtOp: [s('voordeur'), s('docker')],
    erbij: 'Portainer, via een ssh-tunnel',
    werkt: 'Portainer opent via een tunnel',
  },
  [e('script')]: {
    bouwtOp: [s('backup')],
    erbij: 'Je back-up als script, dat de laatste zeven bewaart',
    werkt: 'Een script maakt je back-up',
  },
  [e('nachtelijke-backup')]: {
    bouwtOp: [e('script')],
    erbij: 'Een regel in de `crontab`, met hele paden en een log',
    werkt: '`cron` maakt elke nacht een back-up',
  },
  [e('ophalen')]: {
    bouwtOp: [e('nachtelijke-backup')],
    erbij: 'De back-ups van `cron` naar je laptop',
    werkt: 'De back-ups van `cron` staan in WSL',
  },
};
