#!/bin/sh
# Draw a fitness film's picture with Blender's Cycles:
#   sh core/three/fitness/blender/render.sh <demo> <video.mp4> [--size 720x1280] [--fps 24] [--quality draft|good|best] [--full]
#                                           [--workers N] [--work DIR]
# 1. export.mjs: the film, from its page (the set, the figure, every frame, the overlay) → WORK (default <demo>/out/blender)
# 2. render.py, run by the Python that has Blender's bpy module (sh plugin/skills/frameai/scripts/setup.sh deps blender puts
#    it in .frameai-tools/blender; BLENDER_PY overrides): every frame, the quick way unless --full (render.py says what that is)
# 3. ffmpeg: the overlay laid over the frames → <video.mp4>, with no sound (core/render/mux.sh adds it)
# Quality: draft (fast, a little soft), good (the default), best (slow; for a graphics card, with --full).
# Workers: Blender processes drawing frames side by side, sharing the CPU's cores: parts of each frame use one core only, so
# several at once get more done. By default one to two cores: on Linux up to 4, with 2.5 GB of memory for each; elsewhere up
# to 2 (there they also share the graphics card); 1 with --full.
# A pose that comes round again in a shot (the way down, the next rep) uses the same picture, so about half of the film's
# frames are drawn, or a quarter when each exercise is one shot (FILM.cuts 1).
# Without a graphics card it takes a while: render.py prints each picture's time and how long the rest will take. Run it
# again after a stop and it carries on where it was (frames already drawn for the same export are kept). In a Claude chat,
# start it in the background and read its log:  nohup sh core/three/fitness/blender/render.sh … > blender.log 2>&1 &
set -e
LC_ALL=C; export LC_ALL
LIB=$(cd "$(dirname "$0")/../../../.." && pwd)
die() { echo "render.sh: $*" >&2; exit 1; }
DEMO="$1"; VIDEO="$2"
[ -n "$DEMO" ] && [ -n "$VIDEO" ] || die "usage: sh core/three/fitness/blender/render.sh <demo> <video.mp4> [--size 720x1280] [--fps 24] [--quality draft|good|best] [--full] [--work DIR]"
shift 2
DEMO=$(cd "$DEMO" && pwd) || die "no such folder: $DEMO"
SIZE=720x1280; FPS=24; QUALITY=good; FULL=""; WORK=""; WORKERS=""
while [ $# -gt 0 ]; do
  case "$1" in
    --size) SIZE="$2"; shift 2 ;;
    --fps) FPS="$2"; shift 2 ;;
    --quality) QUALITY="$2"; shift 2 ;;
    --full) FULL=--full; shift ;;
    --work) WORK="$2"; shift 2 ;;
    --workers) WORKERS="$2"; shift 2 ;;
    *) die "unknown option $1" ;;
  esac
done
case "$QUALITY" in
  draft) Q="--samples 5 --plate-samples 12 --bounces 2" ;;
  good) Q="--samples 8 --plate-samples 24 --bounces 2" ;;
  best) Q="--samples 32 --plate-samples 128 --bounces 4" ;;
  *) die "--quality is draft, good or best, not '$QUALITY'" ;;
esac
WORK=${WORK:-"$DEMO/out/blender"}
mkdir -p "$WORK"; WORK=$(cd "$WORK" && pwd)
case "$VIDEO" in /*) ;; *) VIDEO=$(pwd)/$VIDEO ;; esac
TOOLS_BIN=$LIB/.frameai-tools/bin; [ ! -d "$TOOLS_BIN" ] || PATH="$TOOLS_BIN:$PATH"
PY=${BLENDER_PY:-"$LIB/.frameai-tools/blender/venv/bin/python"}
[ -x "$PY" ] && "$PY" -c 'import bpy, numpy, PIL' 2>/dev/null ||
  die "Blender's Python module isn't installed: run  sh plugin/skills/frameai/scripts/setup.sh deps blender  (once, about 430 MB)"
command -v ffmpeg >/dev/null || die "ffmpeg isn't on PATH: run  sh plugin/skills/frameai/scripts/setup.sh deps"
cd "$LIB"

echo "== 1/3 the film, from its page → $WORK"
node core/three/fitness/blender/export.mjs "$DEMO" --size "$SIZE" --fps "$FPS" --out "$WORK"

# frames drawn for an earlier export (the film changed since) are thrown away; the same export keeps them
SUM=$(cat "$WORK"/scene.* "$WORK/body.json" "$WORK"/body/*.bin "$WORK/frames.json" "$WORK/bones.bin" $([ ! -d "$WORK/person" ] || echo "$WORK/person/person.npz" "$WORK/person/skin.jpg") | cksum | cut -d' ' -f1)-$QUALITY$FULL
mkdir -p "$WORK/frames"
if [ "$(cat "$WORK/frames/.export" 2>/dev/null)" != "$SUM" ]; then rm -f "$WORK"/frames/[0-9]*.png; echo "$SUM" > "$WORK/frames/.export"; fi

CORES=$(nproc 2>/dev/null || sysctl -n hw.ncpu 2>/dev/null || echo 2)
if [ -z "$WORKERS" ]; then
  MOST=$(awk '/^MemAvailable/ { n = int($2 / 2.5e6); print (n > 4 ? 4 : n) }' /proc/meminfo 2>/dev/null || true); MOST=${MOST:-2}
  WORKERS=$((CORES / 2)); [ "$WORKERS" -le "$MOST" ] || WORKERS=$MOST
  [ "$WORKERS" -ge 1 ] && [ -z "$FULL" ] || WORKERS=1
fi
case "$WORKERS" in ''|*[!0-9]*|0) die "--workers is a number from 1, not '$WORKERS'" ;; esac
THREADS=$((CORES / WORKERS)); [ "$THREADS" -ge 1 ] || THREADS=1
echo "== 2/3 the frames, with Blender's Cycles ($QUALITY${FULL:+, whole frames}; $WORKERS worker(s) × $THREADS threads)"
# shellcheck disable=SC2086
[ -n "$FULL" ] || "$PY" core/three/fitness/blender/render.py --data "$WORK" --out "$WORK/frames" --resume $Q --plate-only
pids=""; i=0
while [ "$i" -lt "$WORKERS" ]; do
  # shellcheck disable=SC2086
  "$PY" core/three/fitness/blender/render.py --data "$WORK" --out "$WORK/frames" --resume $Q $FULL \
    --stride "$WORKERS" --offset "$i" --threads "$THREADS" --tag "w$((i + 1))" &
  pids="$pids $!"; i=$((i + 1))
done
trap 'kill $pids 2>/dev/null' INT TERM
fail=0; for p in $pids; do wait "$p" || fail=1; done
trap - INT TERM
[ "$fail" = 0 ] || die "a Blender worker stopped with an error (see its lines above); run this again to carry on"
N_WANT=$("$PY" -c 'import json, sys; print(len(json.load(open(sys.argv[1]))))' "$WORK/frames.json")

echo "== 3/3 the overlay over the frames → $VIDEO"
N=$(ls "$WORK"/frames/[0-9][0-9][0-9][0-9][0-9].png | wc -l | tr -d ' ')
[ "$N" -ge "$N_WANT" ] || die "only $N of $N_WANT frames are drawn; run this again to carry on"
H=$(ls "$WORK"/hud/[0-9][0-9][0-9][0-9][0-9].png 2>/dev/null | wc -l | tr -d ' ')
mkdir -p "$(dirname "$VIDEO")"
if [ "$H" -ge "$N" ]; then
  ffmpeg -v error -y -framerate "$FPS" -i "$WORK/frames/%05d.png" -framerate "$FPS" -i "$WORK/hud/%05d.png" \
    -filter_complex "[0:v][1:v]overlay=0:0:format=auto,format=yuv420p" -frames:v "$N" -c:v libx264 -preset medium -crf 17 -r "$FPS" "$VIDEO"
else
  ffmpeg -v error -y -framerate "$FPS" -i "$WORK/frames/%05d.png" -vf format=yuv420p -c:v libx264 -preset medium -crf 17 -r "$FPS" "$VIDEO"
fi
echo "$VIDEO ($N frames)"
