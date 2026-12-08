#!/bin/sh
# One command: The Rent, the Paper Map Story demo
#   sh demo/build.sh                     the voice, the sound and both films: demo/out/film-wide.mp4 (1920x1080) and demo/out/film-tall.mp4 (1080x1920)
#   SHAPES=tall sh demo/build.sh         one of them (wide, tall)
#   WORKERS=2 FPS=24 OUT=folder          render workers, frame rate, where the films go (default demo/out)
#   FILM=other.js                        another film file beside film.js
# Needs the core and voice tiers (setup.sh deps; setup.sh deps voice). The voice is kept while vo/lines.json is older than vo/dur.json:
# change a line and it is spoken again. A voice made another way (tts_elevenlabs.py with the same lines.json) is used as it is.
# A new place or a new painted country: run tools/map.py first (its top says how).
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
# the library: LIB if set, else the folder above this one that holds it, else the folder this is run from
find_lib() { d=$1; while [ "$d" != / ] && [ -n "$d" ]; do [ -f "$d/core/render/video.mjs" ] && { echo "$d"; return; }; d=$(dirname "$d"); done
  [ -f "$PWD/core/render/video.mjs" ] && echo "$PWD"; }
LIB=${LIB:-$(find_lib "$HERE")}; export LIB
[ -n "$LIB" ] && [ -f "$LIB/core/render/video.mjs" ] || { echo "set LIB to the library folder (setup.sh prints it), or run this from there"; exit 1; }
PY=${PY:-"$LIB/.venv/bin/python"}; FPS=${FPS:-24}; OUT=${OUT:-"$HERE/out"}; Q="film=${FILM:-film.js}"
cd "$LIB"; mkdir -p "$OUT"

sh "$HERE/tools/fonts.sh"
"$PY" "$HERE/tools/pictures.py"
# spoken again when a line changed, or when the voice files aren't here (they are not in git)
first=$("$PY" -c 'import json, sys; print(json.load(open(sys.argv[1]))[0]["id"])' "$HERE/vo/lines.json")
[ -s "$HERE/vo/dur.json" ] && [ -s "$HERE/vo/$first.wav" ] && [ ! "$HERE/vo/lines.json" -nt "$HERE/vo/dur.json" ] || "$PY" core/tts/tts.py "$HERE/vo/lines.json" "$HERE/vo"

# the picture's cues, then the sound made to them, then the picture in each shape
node core/render/events.mjs "$HERE" --q "$Q"
"$PY" "$HERE/mix.py"
for s in ${SHAPES:-wide tall}; do
  case $s in wide) size=1920x1080 ;; tall) size=1080x1920 ;; *) echo "SHAPES is wide, tall or both, not $s"; exit 1 ;; esac
  node core/render/readcheck.mjs "$HERE" --q "$Q" --size $size > "$OUT/readcheck-$s.txt" || { grep BAD "$OUT/readcheck-$s.txt"; echo "some words are not on screen long enough to read (above)"; exit 1; }
  node core/render/video.mjs "$HERE" --q "$Q" --size $size --fps "$FPS" --workers "${WORKERS:-3}" --out "$OUT/video-$s.mp4"
  sh core/render/mux.sh "$OUT/video-$s.mp4" "$HERE/mix.wav" "$OUT/film-$s.mp4" "$FPS" 1; rm -f "$OUT/video-$s.mp4"
done
