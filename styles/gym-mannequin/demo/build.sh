#!/bin/sh
# One command: Shoulders & Arms (Gym Mannequin demo)
#   sh demo/build.sh              the picture drawn in three.js (in this computer's browser), the music and effects, the master
#   sh demo/build.sh --blender    the picture drawn by Blender's Cycles instead: how it's made in a Claude chat (no graphics
#                                 card there, so it takes a while: start it with nohup … > build.log 2>&1 & and read the log)
#   SIZE=720x1280 FPS=24 WORKERS=2 QUALITY=good sh demo/build.sh [--blender]
#                                 the film's size (default 1080x1920 in three.js, 720x1280 with --blender), its frame rate,
#                                 three.js's render workers, Blender's quality (draft, good, best)
#   OUT=path/film.mp4             where the film goes (default demo/out/film.mp4)
# Needs the core tier (setup.sh deps); --blender also the blender tier (setup.sh deps blender). The music and the effects
# are synthesised in audio.py: no voice, no sample libraries.
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
# the library: LIB if set, else the folder above this one that holds it (the demo, or a project inside the library), else
# the folder this is run from (a project kept elsewhere, built from the library's root)
find_lib() { d=$1; while [ "$d" != / ] && [ -n "$d" ]; do [ -f "$d/core/render/video.mjs" ] && { echo "$d"; return; }; d=$(dirname "$d"); done
  [ -f "$PWD/core/render/video.mjs" ] && echo "$PWD"; }
LIB=${LIB:-$(find_lib "$HERE")}
export LIB
[ -n "$LIB" ] && [ -f "$LIB/core/render/video.mjs" ] || { echo "set LIB to the library folder (setup.sh prints it), or run this from there"; exit 1; }
PY=${PY:-"$LIB/.venv/bin/python"}
FPS=${FPS:-24}
OUT=${OUT:-"$HERE/out/film.mp4"}
cd "$LIB"
mkdir -p "$HERE/out"

# the sound's cues from the picture, then the music and effects (audio.py reads FILM.sound through them)
node core/render/events.mjs "$HERE"
"$PY" "$HERE/audio.py"

if [ "$1" = "--blender" ]; then
  sh core/three/fitness/blender/render.sh "$HERE" "$HERE/out/video.mp4" --size "${SIZE:-720x1280}" --fps "$FPS" --quality "${QUALITY:-good}"
else
  node core/render/video.mjs "$HERE" --size "${SIZE:-1080x1920}" --fps "$FPS" --workers "${WORKERS:-2}" --out "$HERE/out/video.mp4"
fi
sh core/render/mux.sh "$HERE/out/video.mp4" "$HERE/mix.wav" "$OUT" "$FPS" 1
echo "done: $OUT"
