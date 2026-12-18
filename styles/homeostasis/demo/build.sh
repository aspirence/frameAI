#!/bin/sh
# Rebuild "Your Organs on 4 Hours of Sleep" from scratch: sh styles/homeostasis/demo/build.sh (run from anywhere)
#   sh build.sh draft   a quick 1280x720 film to check timing and sound;   sh build.sh stills   the model sheet and a few frames
#   sh build.sh vertical   the 9:16 film only (homeostasis-9x16.mp4), once the sound is built
set -e
cd "$(dirname "$0")/../../.."
PY=${PY:-.venv/bin/python}; D=styles/homeostasis/demo; O=styles/homeostasis     # PY=/path/to/python sh build.sh, from a worktree without .venv
[ -x "$PY" ] || PY=python3
mkdir -p $D/out
if [ "$1" = "stills" ]; then
  node core/render/still.mjs $D 1.3 --q test=sheet --prefix sheet_ --out $D/out/still
  node core/render/still.mjs $D 3 9 15 26.5 30 36 41 47 57.3 --prefix t_ --out $D/out/still; exit 0; fi
if [ "$1" = "vertical" ]; then     # the 9:16 film only (after a full build has made the sound): portrait.js re-stages it
  node core/render/slot.mjs -- node core/render/video.mjs $D --fps 24 --workers 4 --size 1080x1920 --out $D/out/video24v.mp4
  sh core/render/mux.sh $D/out/video24v.mp4 $D/mix.wav $O/homeostasis-9x16.mp4 24 0; exit 0; fi
python3 $D/tools/lines.py $D/content.json $D/lines.json                  # 1. one voice line per beat, in its speaker's voice
$PY core/tts/tts.py $D/lines.json $D/voices                              # 2. Kokoro voices
python3 $D/tools/pitch.py $D/lines.json $D/voices                        # 3. each character's own register (rubberband)
$PY core/tts/asr_check.py $D/lines.json $D/voices || true                # 4. whisper check: every line understood
$PY $D/tools/mouth.py $D/lines.json $D/voices                            # 5. mouth shapes from the voice
node core/render/events.mjs $D                                           # 6. the timeline's sound events -> events.json
$PY $D/music/score.py                                                    # 7. the score, following the scenes
$PY $D/mix.py                                                            # 8. voices + effects + ducked score -> mix.wav
node $D/tools/cues.mjs > $D/out/cues.json && $PY core/render/srt.py $D/out/cues.json $O/homeostasis.srt   # 9. subtitles
if [ "$1" = "draft" ]; then
  node core/render/video.mjs $D --fps 24 --workers 4 --size 1280x720 --out $D/out/draft.mp4
  sh core/render/mux.sh $D/out/draft.mp4 $D/mix.wav $D/out/homeostasis-draft.mp4 24 0; exit 0; fi
node core/render/slot.mjs -- node core/render/video.mjs $D --fps 24 --workers 4 --out $D/out/video24.mp4   # 10. frames
sh core/render/mux.sh $D/out/video24.mp4 $D/mix.wav $O/homeostasis.mp4 24 0                                # 11. -14 LUFS, no grain (clean vector look)
node core/render/slot.mjs -- node core/render/video.mjs $D --fps 24 --workers 4 --size 1080x1920 --out $D/out/video24v.mp4   # 12. the same film in 9:16
sh core/render/mux.sh $D/out/video24v.mp4 $D/mix.wav $O/homeostasis-9x16.mp4 24 0
node core/render/still.mjs $D 57.3 --prefix poster_ --out $D/out/still                                  # 13. the poster frame (style.json frame_sec)
