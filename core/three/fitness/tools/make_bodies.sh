#!/bin/sh
# Builds the training mannequins core/assets/fitness/female.glb and male.glb from MakeHuman's CC0 model files.
#   sh core/three/fitness/tools/make_bodies.sh [female|male] [--muscle .9 --shape PART/TARGET=W ...]
#       Python alone (numpy, scipy): make_bodies.py shapes and builds each body. The usual route, and the one to use
#       on a computer without Blender.
#   sh core/three/fitness/tools/make_bodies.sh --blender [female|male] [options as above]
#       The shape made in Blender 4.2+ with MPFB (make_bodies_blender.py), for a body that goes further than
#       MakeHuman's targets; make_bodies.py then builds it the same way. Needs Blender; slower.
# Both read the same files: MakeHuman's base mesh, targets, skeleton and skin weights (all CC0). They come in MPFB,
# the MakeHuman Plugin For Blender, downloaded once from extensions.blender.org into .frameai-tools/ (not in git)
# and checked against its checksum; the Python route takes only the model files out of it. The Blender route
# installs MPFB into a private Blender profile there and runs Blender with --factory-startup, so your own Blender
# settings and add-ons are never read or changed (BLENDER=/path/to/blender picks a Blender).
set -e
ROOT="$(cd "$(dirname "$0")/../../../.." && pwd)"; cd "$ROOT"
T="$ROOT/.frameai-tools"; ZIP="$T/mpfb-2.0.18.zip"
URL="https://extensions.blender.org/download/sha256:c075b3e9b94b8e5556a5f03f4653602d02ea306de08126e8f55ed6dee28a2dad/add-on-mpfb-v2.0.18.zip"
SHA=c075b3e9b94b8e5556a5f03f4653602d02ea306de08126e8f55ed6dee28a2dad
PY="$ROOT/.venv/bin/python"; [ -x "$PY" ] || PY=python3
sha() { if command -v sha256sum >/dev/null; then sha256sum "$1" | cut -d' ' -f1; else shasum -a 256 "$1" | cut -d' ' -f1; fi; }
fetch() {
  [ -f "$ZIP" ] && [ "$(sha "$ZIP")" = "$SHA" ] && return 0
  mkdir -p "$T"; curl -fsSL -o "$ZIP.part" "$URL"
  [ "$(sha "$ZIP.part")" = "$SHA" ] || { rm -f "$ZIP.part"; echo "make_bodies.sh: the MPFB download failed its checksum" >&2; exit 1; }
  mv "$ZIP.part" "$ZIP"
}

BLENDER_ROUTE=; [ "$1" = "--blender" ] && { BLENDER_ROUTE=1; shift; }

# MakeHuman's model files, out of MPFB's zip (both routes finish in make_bodies.py, which reads them)
D="$T/makehuman"
if [ ! -f "$D/data/targets/neck/measure-neck-height-incr.target.gz" ]; then
  fetch
  "$PY" - "$ZIP" "$D" <<'EOF'
import sys, zipfile
z = zipfile.ZipFile(sys.argv[1])
want = ('data/3dobjs/base.obj', 'data/mesh_metadata/basemesh_vertex_groups.json', 'data/rigs/standard/rig.default_no_toes.json',
        'data/rigs/standard/weights.default.json', 'data/targets/macrodetails/', 'data/targets/breast/',
        'data/targets/buttocks/', 'data/targets/hip/', 'data/targets/torso/', 'data/targets/stomach/',
        'data/targets/legs/', 'data/targets/arms/', 'data/targets/neck/')
z.extractall(sys.argv[2], [n for n in z.namelist() if n.startswith(want)])
EOF
fi

if [ -n "$BLENDER_ROUTE" ]; then
  BLENDER="${BLENDER:-$(command -v blender || echo /Applications/Blender.app/Contents/MacOS/Blender)}"
  [ -x "$BLENDER" ] || { echo "make_bodies.sh: Blender not found; install Blender 4.2+, set BLENDER=/path/to/blender, or leave out --blender" >&2; exit 1; }
  PROFILE="$T/blender-user"
  if [ ! -d "$PROFILE/extensions/user_default/mpfb" ]; then
    fetch; mkdir -p "$PROFILE"
    BLENDER_USER_RESOURCES="$PROFILE" "$BLENDER" --factory-startup --command extension install-file -r user_default "$ZIP"
  fi
  rm -rf "$T/shaped"
  BLENDER_USER_RESOURCES="$PROFILE" "$BLENDER" -b --factory-startup -P core/three/fitness/tools/make_bodies_blender.py -- "$T/shaped" "$@"
  "$PY" core/three/fitness/tools/make_bodies.py "$@" --data "$D/data" --shaped "$T/shaped"
else
  "$PY" core/three/fitness/tools/make_bodies.py "$@" --data "$D/data"
fi
