#!/bin/sh
# Make the finished edit: sh core/edit/build.sh <project> [--workers 3] [--small]
# 1. checks edit.json (plan.py --check stops here on a mistake)   2. where the speaker is (look.json), their face on every frame
# where something follows them (track.json), and, where edit.json needs it, the speaker cut out (masks/)   3. frames for B-roll
# videos the user gave   4. the sounds: what's on screen and when (events.mjs), mixed under the voice (core/captions/mix.py), with
# their music under it all if edit.json has some   5. the picture, frame by frame
# (core/render/video.mjs)   6. picture and sound together at −14 LUFS (core/render/mux.sh)   7. the captions as a subtitle file.
# Writes <project>/out/edit.mp4 and <project>/out/captions.srt. --small makes a copy under 30 MB as well (out/edit-small.mp4), for a chat,
# when the video is bigger than that. --fast makes the speaker's cut-out at a lower resolution: about half the time, softer edges.
set -e
LIB=$(cd "$(dirname "$0")/../.." && pwd)
[ -n "$1" ] && [ -f "$1/source.json" ] && [ -f "$1/edit.json" ] || { echo "usage: sh core/edit/build.sh <project>   (assemble.py makes the project, plan.py its edit.json)"; exit 2; }
P=$(cd "$1" && pwd); shift
WK=3; SMALL=; FAST=
while [ $# -gt 0 ]; do
  case $1 in --workers) WK=$2; shift 2 ;; --small) SMALL=1; shift ;; --fast) FAST=--fast; shift ;; *) echo "unknown option $1 (--workers N, --small, --fast)"; exit 2 ;; esac
done
cd "$LIB"
TOOLS_BIN=$LIB/.frameai-tools/bin; [ ! -d "$TOOLS_BIN" ] || PATH="$TOOLS_BIN:$PATH"
PY=$LIB/.venv/bin/python; [ -x "$PY" ] || PY=python3
[ -s core/edit/fonts/bodoni-moda-latin-800-normal.woff2 ] && [ -s core/captions/fonts/anton-latin-400-normal.woff2 ] || sh core/edit/fonts.sh
"$PY" core/edit/plan.py "$P" --check > "$P/check.txt" || { cat "$P/check.txt"; exit 1; }
grep '^!' "$P/check.txt" || true
[ -f "$P/look.json" ] || "$PY" core/edit/person.py "$P"
# the face on every frame, where something goes with the speaker: the templates that follow them, tags, marks, a frame that follows
TRACK=$(P="$P" "$PY" -c "import json, os; E = json.load(open(os.environ['P'] + '/edit.json')); T = json.load(open('core/edit/templates.json')).get(E.get('template'), {}); print(1 if T.get('track') or E.get('tags') or E.get('marks') or any(isinstance(s, dict) and s.get('follow') for s in E.get('shots') or []) else '')")
[ -z "$TRACK" ] || "$PY" core/edit/person.py "$P" --track
"$PY" core/edit/person.py "$P" --masks $FAST
# B-roll videos the user gave: their frames, at the cut's rate
P="$P" "$PY" - <<'EOF'
import json, os, subprocess, re
P = os.environ['P']; E = json.load(open(os.path.join(P, 'edit.json'))); S = json.load(open(os.path.join(P, 'source.json')))
for b in E.get('broll') or []:
    src = b.get('src') or ''
    if b.get('kind') != 'media' or not re.search(r'\.(mp4|mov|webm|m4v)$', src, re.I): continue
    d = os.path.join(P, 'broll', re.sub(r'[^\w.-]+', '_', src)); n = int((b['t1'] - b['t0']) * S['fps']) + 2
    if os.path.isdir(d) and len(os.listdir(d)) >= n: continue
    os.makedirs(d, exist_ok=True)
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', str(b.get('from', 0)), '-i', os.path.join(P, src), '-frames:v', str(n),
                    '-vf', f"fps={S['fps']},scale='min({S['w']},iw)':-2,format=yuvj420p", '-q:v', '3', '-start_number', '0', os.path.join(d, '%05d.jpg')], check=True)
    print(f'B-roll frames: {src}')
EOF
SIZE=$(P="$P" "$PY" -c "import json, os; s = json.load(open(os.environ['P'] + '/source.json')); print(f\"{s['w']}x{s['h']} {s['fps']}\")")
FPS=${SIZE#* }; SIZE=${SIZE% *}
node core/render/events.mjs "$P" --size "$SIZE"
"$PY" core/captions/mix.py "$P"
# their own music, under the voice: it ducks while they speak
MSRC=$(P="$P" "$PY" -c "import json, os; print((json.load(open(os.environ['P'] + '/edit.json')).get('music') or {}).get('src', ''))")
MGAIN=$(P="$P" "$PY" -c "import json, os; print((json.load(open(os.environ['P'] + '/edit.json')).get('music') or {}).get('gain', -20))")
if [ -n "$MSRC" ]; then
  if [ -f "$P/$MSRC" ]; then
    ffmpeg -v error -y -i "$P/mix.wav" -stream_loop -1 -i "$P/$MSRC" -filter_complex \
      "[1:a]aresample=48000,aformat=channel_layouts=stereo,volume=${MGAIN}dB,afade=t=in:d=0.6[m];[m][0:a]sidechaincompress=threshold=0.03:ratio=6:attack=20:release=400[d];[0:a][d]amix=inputs=2:duration=first:normalize=0[a]" \
      -map "[a]" -c:a pcm_s16le "$P/mix-music.wav" && mv "$P/mix-music.wav" "$P/mix.wav" && echo "music: $MSRC under the voice"
  else echo "! no $MSRC in the project: no music"; fi
fi
mkdir -p "$P/out"
node core/render/video.mjs "$P" --size "$SIZE" --fps "$FPS" --workers "$WK" --out "$P/out/video.mp4"
sh core/render/mux.sh "$P/out/video.mp4" "$P/mix.wav" "$P/out/edit.mp4" "$FPS" 0
"$PY" core/edit/plan.py "$P" --srt "$P/out/captions.srt"
rm -f "$P/out/video.mp4"
mb() { echo $(( ($(wc -c < "$1") + 524287) / 1048576 )); }   # the file's own size in MB, rounded (du counts disk blocks)
MB=$(mb "$P/out/edit.mp4")
if [ -n "$SMALL" ] && [ "$MB" -lt 28 ]; then
  rm -f "$P/out/edit-small.mp4"; echo "✓ out/edit.mp4 is $MB MB, small enough to send as it is: no small copy needed"
elif [ -n "$SMALL" ]; then
  DUR=$(P="$P" "$PY" -c "import json, os; print(json.load(open(os.environ['P'] + '/source.json'))['dur'])")
  # about 26 MB whatever the length: the bitrate the picture can have after 128 kb/s of sound
  VB=$(P="$P" "$PY" -c "import json, os; d = float('$DUR'); print(max(600, min(8000, int(26 * 8192 / d - 128))))")
  ffmpeg -v error -y -i "$P/out/edit.mp4" -c:v libx264 -preset slow -b:v "${VB}k" -maxrate "$((VB * 3 / 2))k" -bufsize "$((VB * 2))k" -pix_fmt yuv420p -c:a aac -b:a 128k -movflags +faststart "$P/out/edit-small.mp4"
  echo "✓ $P/out/edit-small.mp4 ($(mb "$P/out/edit-small.mp4") MB)"
fi
echo "✓ $P/out/edit.mp4 ($(mb "$P/out/edit.mp4") MB)"
