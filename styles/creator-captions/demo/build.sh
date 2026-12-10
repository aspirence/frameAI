#!/bin/sh
# Creator Captions, the library's demo: a public-domain U.S. Customs and Border Protection video blog (see CREDITS),
# made 9:16 and captioned from this folder's edit.json by the captions skill's tools (plugin/skills/captions/SKILL.md).
# Reference only: for the user's own video, follow the skill, which writes an edit.json from what they say.
#
#   sh styles/creator-captions/demo/build.sh [project folder]      (default: ~/frameai-captions/demo)
#
# Needs  sh plugin/skills/frameai/scripts/setup.sh deps captions  first. Writes <project>/out/captioned.mp4 and captions.srt.
set -eu
LIB=$(cd "$(dirname "$0")/../../.." && pwd)
HERE=$LIB/styles/creator-captions/demo
P=${1:-$HOME/frameai-captions/demo}
URL=https://upload.wikimedia.org/wikipedia/commons/8/8e/Video_Blog-_CBP_Super_Bowl_LII_Countdown_to_Kickoff_-_Day_7.webm
SHA=2eeebffae391dd57767d0a75016cf291e64444b5d1973b3af28273eb5203fd33
mkdir -p "$P"
SRC=$P/source.webm
[ -s "$SRC" ] || curl -fL --retry 3 -o "$SRC" "$URL"
if command -v sha256sum >/dev/null; then sum=$(sha256sum "$SRC" | cut -d' ' -f1); else sum=$(shasum -a 256 "$SRC" | cut -d' ' -f1); fi
[ "$sum" = "$SHA" ] || { rm -f "$SRC"; echo "✗ $URL isn't the file this demo was made from (it may have changed there)"; exit 1; }
cd "$LIB"
PY=$LIB/.venv/bin/python; [ -x "$PY" ] || PY=python3
"$PY" core/captions/prep.py "$SRC" "$P" --size 1080x1920
cp "$HERE/edit.json" "$P/edit.json"
sh core/captions/build.sh "$P"
