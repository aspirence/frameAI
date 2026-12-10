#!/bin/sh
# Make the captioned video: sh core/captions/build.sh <project> [--workers 3]   (from anywhere; the project is prep.py's folder)
# 1. checks edit.json (plan.py --check stops here on a mistake)   2. cuts the speaker out for words behind them (masks.py)
# 3. the sound effects: what's on screen and when (events.mjs), then mixed under the video's own sound (mix.py)
# 4. the picture, frame by frame (core/render/video.mjs)   5. picture and sound together at −14 LUFS (core/render/mux.sh)
# 6. the captions as a subtitle file too, for YouTube and the like
# Writes <project>/out/captioned.mp4 and <project>/out/captions.srt.
set -e
LIB=$(cd "$(dirname "$0")/../.." && pwd)
[ -n "$1" ] && [ -f "$1/source.json" ] || { echo "usage: sh core/captions/build.sh <project>   (run prep.py first: it makes the project)"; exit 2; }
P=$(cd "$1" && pwd); shift
WK=3
while [ $# -gt 0 ]; do
  case $1 in --workers) WK=$2; shift 2 ;; *) echo "unknown option $1 (only --workers N)"; exit 2 ;; esac
done
cd "$LIB"
TOOLS_BIN=$LIB/.frameai-tools/bin; [ ! -d "$TOOLS_BIN" ] || PATH="$TOOLS_BIN:$PATH"
PY=$LIB/.venv/bin/python; [ -x "$PY" ] || PY=python3
[ -s core/captions/fonts/silkscreen-latin-400-normal.woff2 ] || sh core/captions/fonts.sh
"$PY" core/captions/plan.py "$P" --check > "$P/check.txt" || { cat "$P/check.txt"; exit 1; }
grep '^!' "$P/check.txt" || true
SIZE=$(P="$P" "$PY" -c "import json, os; s = json.load(open(os.environ['P'] + '/source.json')); print(f\"{s['w']}x{s['h']} {s['fps']}\")")
FPS=${SIZE#* }; SIZE=${SIZE% *}
"$PY" core/captions/masks.py "$P"
node core/render/events.mjs "$P" --size "$SIZE"
"$PY" core/captions/mix.py "$P"
mkdir -p "$P/out"
node core/render/video.mjs "$P" --size "$SIZE" --fps "$FPS" --workers "$WK" --out "$P/out/video.mp4"
sh core/render/mux.sh "$P/out/video.mp4" "$P/mix.wav" "$P/out/captioned.mp4" "$FPS" 0
"$PY" core/captions/plan.py "$P" --srt "$P/out/captions.srt"
rm -f "$P/out/video.mp4"
echo "✓ $P/out/captioned.mp4"
