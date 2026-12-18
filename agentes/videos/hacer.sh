#!/usr/bin/env bash
# Un vídeo de principio a fin, en GitHub: guion, voces, escena, dibujo, controles y guardado. Nada sale a las redes desde aquí.
# Uso: agentes/videos/hacer.sh <rama>
# Con VIDEO_REHACER=si rehace un vídeo que Sergio ha pedido en La cocina con su guion (agentes/videos/editar.mjs):
# sin Gemini (ni guion nuevo ni el control del «ojo»), con una sola vuelta de voces y los mismos controles por código.
set -uo pipefail
RAMA="$1"; A=agentes/videos; T=$(mktemp -d /tmp/video-XXXX); REPO="https://x-access-token:${GITHUB_TOKEN}@github.com/${GITHUB_REPOSITORY}"
NUESTRO="agentes/registro/videos.json agentes/redes/videos.json agentes/redes/orden.json"
subir() {   # guarda el registro; si alguien ha subido algo entretanto, se pone al día y lo repite
  git add $NUESTRO; git commit -qm "[CF-Pages-Skip] $1" || return 0
  for i in 1 2 3 4; do git push -q origin "HEAD:$RAMA" && return 0; git pull -q --rebase origin "$RAMA" || { git rebase --abort; return 1; }; sleep $((i*3)); done; return 1
}
REHACER="${VIDEO_REHACER:-no}"
mal() {
  echo "FALLO: $1"
  if [ "$REHACER" = si ]; then node $A/index.mjs fallo-rehacer "$T" "$1"; subir "Vídeos: no se ha podido rehacer el vídeo"; exit 0; fi
  node $A/index.mjs fallo "$T" "$1"; subir "Vídeos: no ha salido el vídeo"; exit 1
}
listo=no
if [ "$REHACER" = si ]; then
  node $A/editar.mjs guion "$T/guion.json"; c=$?
  [ $c = 4 ] && exit 0
  [ $c = 2 ] && { subir "Vídeos: el guion de Sergio no pasa los controles"; exit 0; }
  [ $c = 0 ] || mal "No se ha podido preparar el guion."
  python $A/voces.py "$T/guion.json" "$T/voces" 2>&1 | grep -v "it/s" | tee "$T/voces.txt"; [ "${PIPESTATUS[0]}" = 0 ] && listo=si
  [ $listo = si ] || mal "Las voces no dicen bien lo que pone el guion. $(grep -m1 '^VOZ MAL' "$T/voces.txt" | cut -c1-300)"
fi
[ $listo = si ] || for i in 1 2 3; do
  node $A/guion.mjs "$T/guion.json" 2>"$T/error.txt"; c=$?; grep -v "^    at\|^$" "$T/error.txt"
  [ $c = 4 ] && { echo "Sin temas nuevos."; exit 0; }
  [ $c = 0 ] || mal "No ha salido un guion bueno. $(grep -m1 "^Error:" "$T/error.txt" | cut -c1-400)"
  python $A/voces.py "$T/guion.json" "$T/voces" 2>&1 | grep -v "it/s" | tee "$T/voces.txt"; [ "${PIPESTATUS[0]}" = 0 ] && { listo=si; break; }
  echo "Las voces no han salido bien: otro guion."
done
[ $listo = si ] || mal "Las voces no dicen lo que toca."
python $A/escena.py "$T/guion.json" "$T/voces" "$T/escena.json" "$T/voz.wav" || mal "No se ha podido montar la escena."
python $A/render.py "$T/escena.json" "$T/voz.wav" "$T/video.mp4" || mal "No se ha podido dibujar el vídeo."
python $A/revisar.py "$T/video.mp4" "$T/guion.json" "$T/escena.json" "$T/informe.json" "$T/hoja.jpg"; r=$?
if [ $r = 0 ] && [ "$REHACER" != si ]; then
  ffmpeg -v error -y -i "$T/video.mp4" -vf scale=540:-2 -c:v libx264 -preset fast -crf 30 -c:a aac -b:a 96k "$T/pequeno.mp4"
  node $A/ojo.mjs "$T/pequeno.mp4" "$T/guion.json" "$T/informe.json"; r=$?
fi
PEND=$(node $A/index.mjs pendientes); [ -n "$PEND" ] || PEND=ninguno
# Los vídeos van a la rama «videos», que solo guarda los 12 últimos y los que no han salido: así el repositorio no engorda.
ID=$(node -p "JSON.parse(require('fs').readFileSync('$T/guion.json')).id"); V=$(mktemp -d /tmp/rama-XXXX)
if ! git clone -q --depth 1 -b videos "$REPO" "$V" 2>/dev/null; then git init -q -b videos "$V"; fi
VEZ=$(node -p "JSON.parse(require('fs').readFileSync('$T/guion.json')).rehecho?.vez ?? ''"); [ -n "$VEZ" ] && ID="$ID-r$VEZ"   # nombre nuevo: el anterior sigue ahí
[ $r = 3 ] && ID="NO-VALE-$ID"
cp "$T/video.mp4" "$V/$ID.mp4"; cp "$T/hoja.jpg" "$V/$ID.jpg"; node -e "const f=require('fs'),j=(x)=>{try{return JSON.parse(f.readFileSync('$T/'+x))}catch{return null}};f.writeFileSync('$V/$ID.json',JSON.stringify({guion:j('guion.json'),informe:j('informe.json'),escena:j('escena.json'),voces:j('voces/voces.json')},null,1))"
( cd "$V"; git config user.name "Videos TokenTapas"; git config user.email "videos@tokentapas.com"
  ls *.json | sed 's/^NO-VALE-//' | sort | head -n -12 | sed 's/\.json$//' | while read -r x; do echo "$x" | sed 's/-r[0-9]*$//' | grep -qxF "$PEND" || echo "$x"; done | while read -r x; do rm -f "$x".* "NO-VALE-$x".*; done
  git checkout -q --orphan limpia; git add -A; git commit -qm "[CF-Pages-Skip] Últimos vídeos"; git push -qf "$REPO" HEAD:videos ) || mal "No se ha podido guardar el vídeo."
[ $r = 3 ] && mal "El vídeo no ha pasado los controles."
URL="https://raw.githubusercontent.com/${GITHUB_REPOSITORY}/videos/$ID.mp4"
node $A/index.mjs guardar "$T" "$URL" || mal "Los textos para las redes no valen."
subir "Vídeos: $ID" || { echo "No se ha podido guardar el registro."; exit 1; }
echo "Hecho: $URL"
