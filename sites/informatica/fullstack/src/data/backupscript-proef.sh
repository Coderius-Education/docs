#!/bin/bash
# Bewijs voor les 41 (extra/script.mdx): een nacht waarin docker compose cp
# mislukt, maakt geen archief en gooit geen goede back-up weg; de site start
# altijd weer; zonder ~/portainer komt er geen fout in de uitvoer.
# Draait het script uit de les met bash en een nep-docker vooraan op PATH.
# Gebruik: bash backupscript-proef.sh pad/naar/script.mdx
# (online.test.ts roept hem aan; hij gebruikt GNU tar en touch, dus Linux).
MDX=$1
WERK=$(mktemp -d)
trap 'rm -rf "$WERK"' EXIT
fout=0
check() { if eval "$2"; then echo "ok   $1"; else echo "FOUT $1"; fout=1; fi; }

# Het script uit de les: het bash-blok met docker compose stop.
awk '/^```bash/{b="";inb=1;next} /^```/{if(inb&&b~/docker compose stop/){printf "%s",b;exit} inb=0;next} inb{b=b $0 "\n"}' "$MDX" > "$WERK/backup.sh"
check "script gevonden in de les" '[ -s "$WERK/backup.sh" ]'

# Nep-docker: compose stop/start schrijven wat Compose schrijft;
# compose cp lukt; met NEP_CP=faal faalt hij zonder iets te maken (een tikfout
# in de naam van de service), met NEP_CP=vol laat hij een half bestand achter
# (een volle schijf).
mkdir -p "$WERK/bin"
cat > "$WERK/bin/docker" <<'NEP'
#!/bin/bash
echo "docker $*" >> "$HOME/docker.log"
case "$2" in
  stop) echo " Container gastenboek-gastenboek-1 Stopped" >&2 ;;
  start) echo " Container gastenboek-gastenboek-1 Started" >&2 ;;
  cp)
    doel=$4
    if [ "$NEP_CP" = faal ]; then
      echo "no container found for service \"gastenbok\"" >&2
      exit 1
    fi
    mkdir -p "$doel"
    if [ "$NEP_CP" = vol ]; then
      head -c 100 /dev/zero > "$doel/gastenboek.db"
      echo "write $doel/gastenboek.db: no space left on device" >&2
      exit 1
    fi
    echo "berichten" > "$doel/gastenboek.db"
    echo " gastenboek-gastenboek-1 Copied gastenboek-gastenboek-1:/app/data to $doel" >&2 ;;
esac
NEP
chmod +x "$WERK/bin/docker"

nieuw_home() { # $1: met of zonder portainer
  export HOME="$WERK/home-$RANDOM"
  mkdir -p "$HOME/gastenboek" "$HOME/traefik" "$HOME/backups"
  echo "DOMEIN=gastenboek.voorbeeld.nl" > "$HOME/gastenboek/.env"
  echo "services: {}" > "$HOME/traefik/compose.yaml"
  [ "$1" = met ] && mkdir -p "$HOME/portainer" && echo "services: {}" > "$HOME/portainer/compose.yaml"
  # Zeven goede back-ups, de oudste eerst.
  for i in 1 2 3 4 5 6 7; do
    d=2026-10-0$i
    mkdir -p "$WERK/oud/$d/data" && echo oud > "$WERK/oud/$d/data/gastenboek.db"
    tar -czf "$HOME/backups/$d.tar.gz" -C "$WERK/oud" "$d"
    touch -d "2026-10-0$i 03:30" "$HOME/backups/$d.tar.gz"
  done
}
# Een goede back-up heeft data/ met een database die iets bevat.
goed() { local n=0; for a in "$HOME"/backups/*.tar.gz; do tar -xzOf "$a" --wildcards '*/data/gastenboek.db' 2>/dev/null | grep -aq 'oud\|berichten' && n=$((n+1)); done; echo $n; }
draai() { PATH="$WERK/bin:$PATH" NEP_CP=$1 bash "$WERK/backup.sh" > "$HOME/uit.txt" 2>&1; }
VANDAAG=$(date +%F)

echo "== kopiëren mislukt: tikfout, niets gekopieerd =="
nieuw_home met
voor=$(ls "$HOME/backups")
draai faal
check "nog zeven goede archieven" '[ "$(goed)" = 7 ]'
check "dezelfde archieven als ervoor" '[ "$(ls "$HOME/backups")" = "$voor" ]'
check "geen archief of map van vandaag" '[ ! -e "$HOME/backups/$VANDAAG.tar.gz" ] && [ ! -e "$HOME/backups/$VANDAAG" ]'
check "de site start weer, na het kopiëren" 'grep -n "" "$HOME/docker.log" | tail -n 1 | grep -q "compose start"'
check "de uitvoer eindigt met Started" '[ "$(tail -n 1 "$HOME/uit.txt")" = " Container gastenboek-gastenboek-1 Started" ]'

echo "== kopiëren mislukt: volle schijf, half gekopieerd =="
nieuw_home met
voor=$(ls "$HOME/backups")
draai vol
check "nog zeven goede archieven" '[ "$(goed)" = 7 ]'
check "dezelfde archieven als ervoor" '[ "$(ls "$HOME/backups")" = "$voor" ]'
check "geen archief of map van vandaag" '[ ! -e "$HOME/backups/$VANDAAG.tar.gz" ] && [ ! -e "$HOME/backups/$VANDAAG" ]'
check "de site start weer, na het kopiëren" 'grep -n "" "$HOME/docker.log" | tail -n 1 | grep -q "compose start"'
check "de uitvoer eindigt met Started" '[ "$(tail -n 1 "$HOME/uit.txt")" = " Container gastenboek-gastenboek-1 Started" ]'

echo "== kopiëren lukt, zonder ~/portainer =="
nieuw_home zonder
draai lukt
check "zeven goede archieven" '[ "$(goed)" = 7 ]'
check "de oudste is weg, die van vandaag erbij" '[ ! -e "$HOME/backups/2026-10-01.tar.gz" ] && [ -e "$HOME/backups/$VANDAAG.tar.gz" ]'
check "het archief bevat .env, data en traefik" '[ "$(tar -tzf "$HOME/backups/$VANDAAG.tar.gz" | cut -d/ -f2 | sort -u | grep . | tr "\n" " ")" = ".env data traefik " ]'
check "geen fout in de uitvoer (geen ~/portainer)" '! grep -qi "no such\|cannot\|error" "$HOME/uit.txt"'
check "de uitvoer eindigt met Started" '[ "$(tail -n 1 "$HOME/uit.txt")" = " Container gastenboek-gastenboek-1 Started" ]'
check "geen map en geen .tmp over" '[ ! -e "$HOME/backups/$VANDAAG" ] && [ ! -e "$HOME/backups/$VANDAAG.tar.gz.tmp" ]'

echo "== kopiëren lukt, met ~/portainer, twee keer op één dag =="
nieuw_home met
draai lukt
draai lukt
check "het archief bevat ook portainer" 'tar -tzf "$HOME/backups/$VANDAAG.tar.gz" | grep -q "^$VANDAAG/portainer/compose.yaml$"'
check "zeven goede archieven, één van vandaag" '[ "$(goed)" = 7 ] && [ "$(ls "$HOME/backups" | grep -c "^$VANDAAG")" = 1 ]'
check "zes oude zijn gebleven" '[ "$(ls "$HOME/backups" | grep -c "^2026-10-0")" = 6 ]'

exit $fout
