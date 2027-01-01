#!/usr/bin/env bash
# Hace los vídeos didácticos que falten (guiones/*.json) y los deja en La cocina esperando el Vale. No publica nada.
# Uso: agentes/videos/didactico/hacer.sh <rama> [cuántos]
set -uo pipefail
RAMA="$1"; TOPE="${2:-4}"; A=agentes/videos; D=$A/didactico; REPO="https://x-access-token:${GITHUB_TOKEN}@github.com/${GITHUB_REPOSITORY}"; malos=0
subir() { git add agentes/registro/videos.json agentes/redes/videos.json; git commit -qm "[CF-Pages-Skip] $1" || return 0
  for i in 1 2 3 4; do git push -q origin "HEAD:$RAMA" && return 0; git pull -q --rebase origin "$RAMA" || { git rebase --abort; return 1; }; sleep $((i*3)); done; return 1; }
# la lista va por el canal 3: ffmpeg lee de la entrada normal y se comía las primeras letras del siguiente
while read -r G <&3; do
  [ -n "$G" ] || continue
  T=$(mktemp -d /tmp/didactico-XXXX); echo "== $G"
  node $D/preparar.mjs guion "$G" "$T/guion.json" || { malos=1; continue; }
  python $A/voces.py "$T/guion-voz.json" "$T/voces" 2>&1 | grep -v "it/s" | tee "$T/voces.txt"; [ "${PIPESTATUS[0]}" = 0 ] || { echo "La voz no dice lo que toca."; malos=1; continue; }
  python $D/montar.py "$T/guion.json" "$T/voces" "$T/video.mp4" || { echo "No se ha podido dibujar."; malos=1; continue; }
  python $A/revisar.py "$T/video.mp4" "$T/guion.json" "$T/video.mp4.escena.json" "$T/informe.json" "$T/hoja.jpg" || { echo "No pasa los controles."; malos=1; continue; }
  # el de Instagram: igual, con otro final
  python $D/montar.py "$T/guion-ig.json" "$T/voces" "$T/video-ig.mp4" && python $A/revisar.py "$T/video-ig.mp4" "$T/guion-ig.json" "$T/video-ig.mp4.escena.json" "$T/informe-ig.json" "$T/hoja-ig.jpg" || { echo "El de Instagram no pasa los controles."; malos=1; continue; }
  ID=$(node -p "JSON.parse(require('fs').readFileSync('$T/guion.json')).id"); PEND=$(node $A/index.mjs pendientes); V=$(mktemp -d /tmp/rama-XXXX)
  git clone -q --depth 1 -b videos "$REPO" "$V" || { malos=1; continue; }
  cp "$T/video.mp4" "$V/$ID.mp4"; cp "$T/video-ig.mp4" "$V/$ID-ig.mp4"; cp "$T/hoja.jpg" "$V/$ID.jpg"; cp "$T/hoja-ig.jpg" "$V/$ID-ig.jpg"; node -e "const f=require('fs'),j=(x)=>JSON.parse(f.readFileSync('$T/'+x));f.writeFileSync('$V/$ID.json',JSON.stringify({guion:j('guion.json'),informe:j('informe.json')},null,1))"
  ( cd "$V"; git config user.name "Videos TokenTapas"; git config user.email "videos@tokentapas.com"
    # se guardan los que esperan, los didácticos de los últimos 30 y los 12 últimos de chistes
    ls camarero-*.json 2>/dev/null | sort | head -n -12 | sed 's/\.json$//' | while read -r x; do printf '%s\n' "$PEND" | grep -qxF "$(echo "$x" | sed 's/-r[0-9]*$//')" || rm -f "$x".*; done
    git checkout -q --orphan limpia; git add -A; git commit -qm "[CF-Pages-Skip] Últimos vídeos"; git push -qf "$REPO" HEAD:videos ) || { malos=1; continue; }
  node $A/index.mjs guardar "$T" "https://raw.githubusercontent.com/${GITHUB_REPOSITORY}/videos/$ID.mp4" || { malos=1; continue; }
  subir "Vídeo didáctico: $ID" || malos=1
done 3< <(node $D/preparar.mjs pendientes | head -n "$TOPE")
exit $malos
