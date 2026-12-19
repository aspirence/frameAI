#!/bin/sh
# frameAI skill: find or install the style library, then print its path.
#   sh setup.sh                    library ready? (clone on first run, update later) → which package tiers are installed, LIB=<path>
#   sh setup.sh deps [voice] [music] [blender] [captions]
#                                  install packages: core = Node packages, Python core tier, headless browser (and ffmpeg 7+ and
#                                  ffprobe where they're missing: see need_ffmpeg); voice = TTS and speech check (+ the English
#                                  voice model); music = pluck.py (numba); blender = Blender's Python module (bpy) for the
#                                  fitness styles' Cycles renders (see need_blender); captions = the captions and edit skills'
#                                  speech-to-text, the speaker cut-out model and their fonts (the speech model downloads when first used)
#   sh setup.sh demo <slug>        add one style's demo source and poster to the library (reference only)
#   sh setup.sh doctor             when something doesn't work: checks git, GitHub, updates, Node, ffmpeg, ffprobe, Python, packages and
#                                  the renderer's browser (it starts and draws), in that order, with a FIX line for each problem
# The library is a sparse clone of the main branch: guides, core/ tools and every STYLE.md. Big assets: tools/fetch.sh.
# FRAMEAI_HOME = where the library lives (default: the clone you stand in, else ~/frameai).
set -e
# never wait on a password prompt: nothing here needs one (and an agent's shell can't answer it)
export GIT_TERMINAL_PROMPT=0
# Installs from before the rename (Clauvid) set CLAUVID_*: still honoured.
[ -n "$FRAMEAI_HOME" ] || FRAMEAI_HOME=$CLAUVID_HOME
[ -n "$FRAMEAI_REPO" ] || FRAMEAI_REPO=$CLAUVID_REPO
# Installed as a Claude Code plugin from fps.video (claude plugin marketplace add https://fps.video/git/<key>/frameai.git):
# the library comes from the same address, with the subscriber's key in it. Claude Code keeps that marketplace in
# <config>/plugins/marketplaces/; <config> is above this script's plugins/cache/… folder, else $CLAUDE_CONFIG_DIR or ~/.claude.
if [ -z "$FRAMEAI_REPO" ]; then
  here=$(cd "$(dirname "$0")" && pwd)
  for cfg in "${here%%/plugins/cache/*}" "${CLAUDE_CONFIG_DIR:-$HOME/.claude}"; do
    for m in "$cfg"/plugins/marketplaces/*/; do
      u=$(git -C "$m" remote get-url origin 2>/dev/null) || continue
      case $u in */git/*/frameai.git) FRAMEAI_REPO=$u; break 2 ;; esac
    done
  done
fi
REPO=${FRAMEAI_REPO:-https://github.com/aspirence/frameAI.git}

# 1. Which library: $FRAMEAI_HOME, else the clone we are standing in, else the clone this script is in
#    (e.g. a library downloaded into a chat's workspace, run from outside it), else ~/frameai
is_lib() { [ -f "$1/AGENTS.md" ] && [ -d "$1/core/render" ]; }
if [ -n "$FRAMEAI_HOME" ]; then LIB=$FRAMEAI_HOME
elif top=$(git rev-parse --show-toplevel 2>/dev/null) && is_lib "$top"; then LIB=$top
elif top=$(git -C "$(dirname "$0")" rev-parse --show-toplevel 2>/dev/null) && is_lib "$top"; then LIB=$top
else LIB=$HOME/frameai
  # a library downloaded before the rename stays where it is
  [ -d "$LIB" ] || ! is_lib "$HOME/clauvid" || LIB=$HOME/clauvid
fi
case "$LIB" in /*|[A-Za-z]:[/\\]*) ;; *) LIB=$(pwd)/$LIB ;; esac   # C:/… is absolute too (Windows git prints paths that way)

# Our clone skips demo sources, the gallery, the README's pictures and big images; what `setup.sh demo` added stays.
# git < 2.35 has no --no-cone: then the whole library is checked out.
# The patterns reach git as written: Git Bash on Windows would turn '/styleboard/' into 'C:/Program Files/Git/styleboard/'.
# It runs from inside $LIB, because a -C /c/… path needs that rewriting.
sparse() { (cd "$LIB" && MSYS_NO_PATHCONV=1 git sparse-checkout "$@"); }
apply_sparse() {
  set -- '/*' '!/styles/*/demo/' '!/styleboard/' '!/docs/readme/' '!/docs/cover.jpg' '!/styles/*/poster.jpg' \
    $(git -C "$LIB" sparse-checkout list 2>/dev/null | grep -E '^/styles/[^/*]+/(demo/|poster\.jpg)$' || true)
  sparse set --no-cone "$@" 2>/dev/null || git -C "$LIB" sparse-checkout disable || true
}

# our own clone: marked frameai.managed (clauvid.managed before the rename), or cloned from a subscriber's
# fps.video address (git clone https://fps.video/git/<key>/frameai.git, as the fps.video prompt does)
key_url() { case $1 in */git/*/frameai.git) return 0 ;; *) return 1 ;; esac; }
managed() {
  [ "$(git -C "$1" config --get frameai.managed 2>/dev/null)" = true ] || [ "$(git -C "$1" config --get clauvid.managed 2>/dev/null)" = true ] ||
    key_url "$(git -C "$1" remote get-url origin 2>/dev/null)"
}
if managed "$LIB"; then
  git -C "$LIB" config frameai.managed true
  # our own clone (nothing of the user's lives in it): match main, whatever happened upstream. Its address changes only
  # to one that was given or found (FRAMEAI_REPO, the plugin's marketplace: e.g. after a new key), never from a
  # subscriber's fps.video address to the GitHub default.
  cur=$(git -C "$LIB" remote get-url origin 2>/dev/null || true)
  if [ -n "$FRAMEAI_REPO" ] || ! key_url "$cur"; then
    [ "$cur" = "$REPO" ] || git -C "$LIB" remote set-url origin "$REPO" 2>/dev/null || git -C "$LIB" remote add origin "$REPO"
  fi
  if err=$(git -C "$LIB" fetch --quiet --depth 1 origin main 2>&1 && git -C "$LIB" reset --quiet --hard FETCH_HEAD 2>&1); then apply_sparse
  else echo "! could not update $LIB (offline?); using the local copy. git: $err" | head -3; fi
elif ! is_lib "$LIB"; then
  [ -e "$LIB" ] && [ -n "$(ls -A "$LIB" 2>/dev/null)" ] && { echo "✗ $LIB exists but is not the frameAI library. Set FRAMEAI_HOME to another folder."; exit 1; }
  command -v git >/dev/null || { echo "✗ git is needed to download the library"; exit 1; }
  echo "↓ downloading the style library into $LIB"
  git clone --quiet --depth 1 --filter=blob:none --sparse --branch main "$REPO" "$LIB" || { rm -rf "$LIB"; echo "✗ download failed (offline?)"; exit 1; }
  apply_sparse
  git -C "$LIB" config frameai.managed true
fi
LIB=$(cd "$LIB" && pwd -P)

# Where the renderer's browser, ffmpeg 7+ or ffprobe can't be installed the usual way (a Claude chat's sandbox reaches package
# registries and GitHub only), deps puts the library's own in $TOOLS/bin. Renders put that folder first on PATH (core/render/browser.mjs,
# mux.sh), and so does everything below. SYS_PATH is PATH without it, to see whether the system has its own.
TOOLS=$LIB/.frameai-tools
SYS_PATH=$PATH
[ ! -d "$TOOLS/bin" ] || { PATH="$TOOLS/bin:$PATH"; export PATH; }

# Installed packages are tracked by content: a marker holds a checksum of the files they came from (and the Python
# version), so a changed package.json or requirements file triggers a reinstall.
sig() { cat "$@" 2>/dev/null | cksum | cut -d' ' -f1; }
pysig() { echo "$(sig "$1")-$("$LIB/.venv/bin/python" -V 2>&1 | cut -d. -f1,2)"; }
req() { [ "$1" = core ] && echo "$LIB/requirements.txt" || echo "$LIB/requirements-$1.txt"; }
# (markers written before the rename, .clauvid-*, still count: no reinstall needed)
node_ok() { s=$(sig "$LIB/package.json" "$LIB/package-lock.json"); [ "$(cat "$LIB/node_modules/.frameai-ok" 2>/dev/null)" = "$s" ] || [ "$(cat "$LIB/node_modules/.clauvid-ok" 2>/dev/null)" = "$s" ]; }
py_ok() { s=$(pysig "$(req "$1")"); [ "$(cat "$LIB/.venv/.frameai-$1" 2>/dev/null)" = "$s" ] || [ "$(cat "$LIB/.venv/.clauvid-$1" 2>/dev/null)" = "$s" ]; }
# a Python 3.11+ for the venv when uv is absent; kokoro-onnx (voice tier) needs < 3.14, so those come first
find_py() {
  for c in python3.12 python3.13 python3.11 python3 python; do
    "$c" -c 'import sys; sys.exit(sys.version_info < (3, 11))' 2>/dev/null && { echo "$c"; return 0; }
  done
  return 1
}
# Windows (Git Bash): a venv keeps its Python in Scripts/python.exe. Give it the .venv/bin/python every tool calls,
# a shim that also forces UTF-8 (a Chinese Windows defaults to GBK, which can't print ✓ or read our UTF-8 files).
win_shim() {
  [ -f .venv/Scripts/python.exe ] && [ ! -e .venv/bin/python ] || return 0
  mkdir -p .venv/bin
  printf '#!/bin/sh\nPYTHONUTF8=1 PYTHONIOENCODING=utf-8 exec "$(dirname "$0")/../Scripts/python.exe" "$@"\n' > .venv/bin/python
  chmod +x .venv/bin/python
}
# One deps run per library at a time (#23): two sessions sharing a library would otherwise half-install, or remove,
# each other's packages. A lock folder holds the run's pid; a lock whose run is gone is taken over.
lock_deps() {
  lock=$LIB/.frameai-deps.lock; n=0
  until mkdir "$lock" 2>/dev/null; do
    p=$(cat "$lock/pid" 2>/dev/null || true)
    if [ -n "$p" ] && ! kill -0 "$p" 2>/dev/null; then rm -rf "$lock"; continue; fi
    [ $n -gt 0 ] || echo "… another '$1 deps' is installing into $LIB; waiting for it to finish"
    n=$((n + 1)); [ $n -lt 1800 ] || { echo "✗ $lock is still there after 30 minutes: remove it if no install is running"; exit 1; }
    sleep 1
  done
  echo $$ > "$lock/pid"
  trap 'rm -rf "$lock"' EXIT; trap 'exit 1' INT TERM HUP
}

ffmajor() { "$1" -version 2>/dev/null | sed -n '1s/^ffmpeg version n\{0,1\}\([0-9][0-9]*\)\..*/\1/p'; }
on_linux() { [ "$(uname -s 2>/dev/null)" = Linux ]; }
on_windows() { case $(uname -s 2>/dev/null) in MINGW*|MSYS*|CYGWIN*) return 0 ;; esac; return 1; }
# into the library's venv (uv when there is one)
vpip() { if command -v uv >/dev/null; then uv pip install --quiet --python "$upy" "$@"; else .venv/bin/python -m pip install --quiet --disable-pip-version-check "$@"; fi; }

# The renderer's browser: playwright's download (matched to its version), else on Linux a Chromium from npm (@sparticuz/chromium:
# made for servers without a GPU, and inside the npm package itself, so it installs wherever npm works). PLAYWRIGHT_CHROME wins.
need_browser() {
  if [ -n "$PLAYWRIGHT_CHROME" ] && [ -x "$PLAYWRIGHT_CHROME" ]; then echo "browser: $PLAYWRIGHT_CHROME"; return 0; fi
  if [ -x "$TOOLS/bin/chrome" ]; then echo "browser: frameAI's own Chromium from npm (WebGL runs in software)"; return 0; fi
  log=$lock/browser.log
  if node node_modules/playwright-core/cli.js install chromium-headless-shell >"$log" 2>&1; then echo "browser: ready"; return 0; fi
  why=$(grep -m1 -o 'server returned code [0-9]*\|ENOTFOUND\|EAI_AGAIN\|ECONNREFUSED\|ETIMEDOUT' "$log" || echo "download failed")
  if on_linux; then
    echo "! the renderer's browser can't be downloaded here ($why): installing a Chromium from npm instead"
    mkdir -p "$TOOLS/bin" &&
      npm install --prefix "$TOOLS/chromium" --no-audit --no-fund --loglevel=error '@sparticuz/chromium@^158' >/dev/null &&
      exe=$(cd "$TOOLS/chromium" && node --input-type=module -e 'const { default: c } = await import("@sparticuz/chromium"); console.log(await c.executablePath());' 2>/dev/null | tail -1) &&
      [ -n "$exe" ] && [ -x "$exe" ] && ln -sf "$exe" "$TOOLS/bin/chrome" &&
      { echo "browser: frameAI's own Chromium from npm (WebGL runs in software)"; return 0; }
  fi
  tail -3 "$log"
  echo "✗ no browser for rendering: its download failed ($why). Set PLAYWRIGHT_CHROME to a Chromium and run deps again."
  return 1
}

# ffmpeg 7+ and ffprobe (mux.sh adds the sound with them): the system's when it has them, else frameAI's own, from PyPI
# (imageio-ffmpeg carries a static ffmpeg) and npm (@ffprobe-installer/ffprobe). Windows: installing them stays up to the user.
need_ffmpeg() {
  f=$(PATH=$SYS_PATH; command -v ffmpeg 2>/dev/null || true); v=""; [ -z "$f" ] || v=$(ffmajor "$f")
  if [ -n "$f" ] && { [ -z "$v" ] || [ "$v" -ge 7 ]; }; then rm -f "$TOOLS/bin/ffmpeg"
  elif [ -x "$TOOLS/bin/ffmpeg" ] || on_windows; then :
  else
    echo "! ffmpeg 7+ isn't installed here$([ -z "$v" ] || echo " (found $v.x)"): installing frameAI's own from PyPI (imageio-ffmpeg)"
    { mkdir -p "$TOOLS/bin" && vpip imageio-ffmpeg &&
      ff=$(.venv/bin/python -c 'import imageio_ffmpeg; print(imageio_ffmpeg.get_ffmpeg_exe())' 2>/dev/null) && [ -x "$ff" ] && ln -sf "$ff" "$TOOLS/bin/ffmpeg"; } ||
      { echo "✗ couldn't install ffmpeg: install ffmpeg 7 or newer (macOS: brew install ffmpeg; Linux: a static build)"; return 1; }
    echo "ffmpeg: $("$TOOLS/bin/ffmpeg" -version 2>/dev/null | sed -n '1s/^ffmpeg version \([^ ]*\).*/\1/p') (frameAI's own)"
  fi
  if (PATH=$SYS_PATH; command -v ffprobe >/dev/null 2>&1); then rm -f "$TOOLS/bin/ffprobe"
  elif [ -x "$TOOLS/bin/ffprobe" ] || on_windows; then :
  else
    echo "! ffprobe isn't installed here: installing frameAI's own from npm (@ffprobe-installer/ffprobe)"
    { mkdir -p "$TOOLS/bin" && npm install --prefix "$TOOLS/ffprobe" --no-audit --no-fund --loglevel=error @ffprobe-installer/ffprobe >/dev/null &&
      fp=$(cd "$TOOLS/ffprobe" && node -e 'console.log(require("@ffprobe-installer/ffprobe").path)' 2>/dev/null) && [ -x "$fp" ] && ln -sf "$fp" "$TOOLS/bin/ffprobe"; } ||
      { echo "✗ couldn't install ffprobe: install ffmpeg (ffprobe comes with it)"; return 1; }
  fi
}
# The blender tier: Blender as a Python module (bpy, from PyPI) in a venv of its own under .frameai-tools/blender, with numpy
# and Pillow. The fitness styles draw their films with its Cycles renderer (core/three/fitness/blender/render.sh). bpy is
# built for one Python only (3.13 for bpy 5.3) and for Linux x86-64 and macOS arm64 only, so uv fetches that Python (from
# GitHub) when it's missing; uv itself comes from PyPI when it isn't installed. On Linux bpy wants a few X11/GL libraries
# even with no screen: they're installed with apt-get when they're missing and that's allowed here.
BPY_VERSION=5.3.0
blender_ok() { [ "$(cat "$TOOLS/blender/.frameai-blender" 2>/dev/null)" = "$BPY_VERSION" ] && [ -x "$TOOLS/blender/venv/bin/python" ]; }
need_blender() {
  bv=$TOOLS/blender/venv
  blender_ok && "$bv/bin/python" -c 'import bpy' 2>/dev/null && return 0
  echo "installing Blender's Python module (bpy $BPY_VERSION, about 430 MB) for the fitness styles"
  UV=$(command -v uv || true)
  [ -n "$UV" ] || { vpip uv && UV=$LIB/.venv/bin/uv && [ -x "$UV" ]; } || { echo "✗ couldn't install uv (it fetches the Python 3.13 that bpy needs)"; return 1; }
  rm -rf "$bv"; mkdir -p "$TOOLS/blender"
  "$UV" venv --quiet --python 3.13 "$bv" || { echo "✗ couldn't make a Python 3.13 venv for bpy (uv fetches Python from GitHub)"; return 1; }
  "$UV" pip install --quiet --python "$bv/bin/python" "bpy==$BPY_VERSION" numpy pillow ||
    { echo "✗ couldn't install bpy $BPY_VERSION from PyPI (it's built for Linux x86-64 and macOS arm64 only)"; return 1; }
  if ! "$bv/bin/python" -c 'import bpy' 2>"$TOOLS/blender/import.err"; then
    if grep -q 'cannot open shared object' "$TOOLS/blender/import.err" && command -v apt-get >/dev/null && [ "$(id -u)" = 0 ]; then
      echo "! bpy needs some X11/GL libraries: installing them with apt-get"
      apt-get update -qq >/dev/null 2>&1; DEBIAN_FRONTEND=noninteractive apt-get install -y -qq --no-install-recommends \
        libx11-6 libxext6 libxrender1 libxi6 libxxf86vm1 libxfixes3 libxkbcommon0 libsm6 libice6 libgl1 libegl1 libglu1-mesa >/dev/null 2>&1 || true
    fi
    "$bv/bin/python" -c 'import bpy' 2>"$TOOLS/blender/import.err" ||
      { echo "✗ bpy is installed but won't load:"; tail -3 "$TOOLS/blender/import.err"; return 1; }
  fi
  echo "$BPY_VERSION" > "$TOOLS/blender/.frameai-blender"
  echo "✓ Blender (bpy $BPY_VERSION) in $bv"
}

case "$1" in
  deps)
    shift; tiers=core
    for t in "$@"; do case $t in voice|music|blender|captions) tiers="$tiers $t" ;; *) echo "usage: sh setup.sh deps [voice] [music] [blender] [captions]"; exit 1 ;; esac; done
    cd "$LIB"; lock_deps "sh setup.sh"
    command -v npm >/dev/null || { echo "✗ npm not found: install Node 20+ first"; exit 1; }
    if ! node_ok; then
      npm install --no-audit --no-fund --loglevel=error
      # npm may rewrite package-lock.json; in our own clone put it back, so the checksum stays the same
      managed . && git checkout -q -- package.json package-lock.json 2>/dev/null || true
      sig package.json package-lock.json > node_modules/.frameai-ok
    fi
    # a venv whose Python is gone (after a Python upgrade) can't be repaired in place: make it again
    win_shim
    [ ! -e .venv ] || .venv/bin/python -c pass 2>/dev/null || { echo "! $LIB/.venv is broken; making it again"; rm -rf .venv; }
    if [ ! -x .venv/bin/python ]; then
      if command -v uv >/dev/null; then uv venv --quiet --python 3.12 .venv
      else py=$(find_py) || { echo "✗ Python 3.11+ is needed (or install uv, which fetches it)"; exit 1; }; "$py" -m venv .venv; fi
      win_shim
    fi
    # uv is a native program: on Windows it needs the venv's Scripts/python.exe, not a bin/python meant for sh
    upy=.venv/bin/python; [ ! -f .venv/Scripts/python.exe ] || upy=.venv/Scripts/python.exe
    for t in $tiers; do
      [ "$t" != blender ] || continue   # its own venv: need_blender, below
      py_ok "$t" && continue
      if command -v uv >/dev/null; then uv pip install --quiet --python "$upy" -r "$(req "$t")"
      else .venv/bin/python -m pip install --quiet --disable-pip-version-check -r "$(req "$t")"; fi
      pysig "$(req "$t")" > ".venv/.frameai-$t"
    done
    # Last, the downloads and tools that can't always be had the usual way: a failure stops deps only once everything else is in place
    ready=true
    case " $tiers " in *" voice "*) [ -f core/tts/kokoro-v1.0.onnx ] && [ -f core/tts/voices-v1.0.bin ] || sh tools/fetch.sh voice || ready=false ;; esac
    case " $tiers " in *" captions "*) { sh core/edit/fonts.sh && { { [ -f core/captions/models/modnet.onnx ] && [ -f core/captions/models/yunet.onnx ]; } || sh tools/fetch.sh captions; }; } || ready=false ;; esac
    need_browser || ready=false
    need_ffmpeg || ready=false
    case " $tiers " in *" blender "*) need_blender || ready=false ;; esac
    $ready || exit 1
    # the report below sees what was just installed
    [ ! -d "$TOOLS/bin" ] || { PATH="$TOOLS/bin:$SYS_PATH"; export PATH; }
    ;;
  demo)
    [ -n "$2" ] && [ -f "$LIB/styles/$2/STYLE.md" ] || { echo "usage: sh setup.sh demo <slug>  (slugs: $LIB/styles/README.md)"; exit 1; }
    if git -C "$LIB" sparse-checkout list >/dev/null 2>&1 && ! git -C "$LIB" sparse-checkout list | grep -qx "/styles/$2/demo/"; then
      sparse add "/styles/$2/demo/" "/styles/$2/poster.jpg"
    fi
    echo "demo source: $LIB/styles/$2/demo"
    echo "demo poster: $LIB/styles/$2/poster.jpg"
    ;;
  doctor)
    # One check per line, in the order things depend on each other; a problem gets a FIX line. Exit 0 = all good, 1 = problems.
    me="sh $0"; probs=0
    good() { echo "✓ $1"; }
    bad() { echo "✗ $1"; echo "  FIX: $2"; probs=$((probs + 1)); }
    echo "frameAI doctor ($LIB)"
    if command -v git >/dev/null; then good "git $(git --version | sed 's/^git version //')"
    else bad "git not found" "install git (https://git-scm.com/downloads)"; fi
    # a public repo of ours: is GitHub reachable at all (a Claude chat's workspace may only reach some sites)
    if git ls-remote --exit-code https://github.com/aspirence/frameai-plugin.git HEAD >/dev/null 2>&1; then good "GitHub reachable"
    else bad "GitHub can't be reached from here" "in a Claude chat: Settings > Capabilities, let code reach the internet (the standard download sites include GitHub), then start a new chat. On a computer: check the network or proxy."; fi
    origin=$(git -C "$LIB" remote get-url origin 2>/dev/null || true)
    if managed "$LIB" && key_url "$origin"; then
      if git ls-remote --exit-code "$origin" HEAD >/dev/null 2>&1; then good "updates: fps.video accepts your key"
      else bad "updates: fps.video refused your key or couldn't be reached" "check your plan and key at https://fps.video/account (a new key changes the address: paste your new prompt), then run $me again"; fi
    fi
    if command -v node >/dev/null && [ "$(node -p 'process.versions.node.split(".")[0]')" -ge 20 ]; then good "node $(node -v)"
    else bad "Node 20+ not found$(command -v node >/dev/null && echo " (found $(node -v))")" "install Node 20 or newer (https://nodejs.org, or your package manager)"; fi
    ffv=$(ffmpeg -version 2>/dev/null | sed -n '1s/^ffmpeg version n\{0,1\}\([0-9][0-9]*\)\..*/\1/p')
    if command -v ffmpeg >/dev/null && { [ -z "$ffv" ] || [ "$ffv" -ge 7 ]; }; then good "ffmpeg ${ffv:-(version unknown)}"
    else bad "ffmpeg 7+ not found$( [ -n "$ffv" ] && echo " (found $ffv.x)")" "$me deps installs frameAI's own (from PyPI); or install ffmpeg 7+ yourself (macOS: brew install ffmpeg; Linux: a static build)"; fi
    if command -v ffprobe >/dev/null; then good "ffprobe"
    else bad "ffprobe not found (adding sound needs it)" "$me deps installs frameAI's own (from npm); or install ffmpeg, which comes with it"; fi
    if command -v uv >/dev/null; then good "uv $(uv --version 2>/dev/null | cut -d' ' -f2) (fetches Python itself)"
    elif py=$(find_py); then good "python $("$py" -V 2>&1 | cut -d' ' -f2)"
    else bad "Python 3.11+ not found" "install Python 3.11 or newer, or uv (https://docs.astral.sh/uv/)"; fi
    if node_ok && py_ok core; then good "packages (core)"
    else bad "packages not installed, or out of date" "$me deps"; fi
    # the renderer's browser, launched the way renders launch it: does it start, and does it have WebGL?
    if [ -f "$LIB/node_modules/playwright-core/package.json" ]; then
      out=$(cd "$LIB" && node --input-type=module -e '
        const timer = setTimeout(() => { console.log("it did not start within 60 seconds"); process.exit(2); }, 60000);
        try {
          const { pathToFileURL } = await import("node:url");
          const { chromium } = await import("playwright-core");
          const { EXE, ARGS } = await import(pathToFileURL(process.cwd() + "/core/render/browser.mjs").href);
          const b = await chromium.launch({ executablePath: EXE, args: ARGS });
          const r = await (await b.newPage()).evaluate(() => {
            const g = document.createElement("canvas").getContext("webgl2") || document.createElement("canvas").getContext("webgl");
            if (!g) return "nogl";
            const e = g.getExtension("WEBGL_debug_renderer_info");
            return "gl " + String(e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : "WebGL").replace(/\s+/g, " ").slice(0, 80);
          });
          await b.close(); console.log(r);
        } catch (e) { console.log(String((e && e.message) || e).split("\n")[0].slice(0, 200)); process.exit(1); }
        clearTimeout(timer);' 2>&1 | tail -1)
      case $out in
        "gl "*) good "the renderer's browser starts; WebGL: ${out#gl }" ;;
        nogl) bad "the renderer's browser starts but has no WebGL (3D styles would render blank)" "render with FRAMEAI_ANGLE=swiftshader (software rendering: slower, fine for short films)" ;;
        *) bad "the renderer's browser can't start: $out" "$me deps (it downloads the browser, or on Linux installs a Chromium from npm where downloads are limited); or set PLAYWRIGHT_CHROME to a Chromium" ;;
      esac
    else bad "the renderer's browser isn't installed" "$me deps"; fi
    echo "LIB=$LIB"
    if [ $probs -eq 0 ]; then echo "RESULT: all good"; exit 0; fi
    echo "RESULT: $probs problem(s). Fix the first one, then run $me doctor again."
    exit 1
    ;;
esac

# 2. Tools the pipeline needs (report only; installing them is up to the user)
miss=""
if command -v node >/dev/null; then
  [ "$(node -p 'process.versions.node.split(".")[0]')" -ge 20 ] || miss="$miss node20+(found $(node -v))"
else miss="$miss node20+"; fi
if command -v ffmpeg >/dev/null; then
  ffv=$(ffmpeg -version 2>/dev/null | sed -n '1s/^ffmpeg version n\{0,1\}\([0-9][0-9]*\)\..*/\1/p')
  [ -z "$ffv" ] || [ "$ffv" -ge 7 ] || miss="$miss ffmpeg7+(found $ffv.x)"
else miss="$miss ffmpeg"; fi
command -v uv >/dev/null || find_py >/dev/null || miss="$miss python3.11+(or uv)"
[ -n "$miss" ] && echo "! missing:$miss"
# packages never installed, or installed from a package.json or requirements file that has changed since (a marker is there)
if ! { node_ok && py_ok core; }; then
  if [ -f "$LIB/node_modules/.frameai-ok" ] || [ -f "$LIB/.venv/.frameai-core" ] || [ -f "$LIB/node_modules/.clauvid-ok" ] || [ -f "$LIB/.venv/.clauvid-core" ]; then
    echo "! packages changed: run 'sh setup.sh deps' to update them before the next render"
  else echo "! packages not installed yet: run 'sh setup.sh deps' (a few minutes) before the first render"; fi
fi
# Package tiers: core renders; voice (TTS + speech check), music (pluck.py), blender (the fitness styles' Cycles renders) and
# captions (the captions skill) are added when a film needs them
mark() { if "$@"; then printf '✓'; else printf '✗'; fi; }
core_ok() { node_ok && py_ok core; }
voice_ok() { py_ok voice && [ -f "$LIB/core/tts/kokoro-v1.0.onnx" ] && [ -f "$LIB/core/tts/voices-v1.0.bin" ]; }
# YuNet (core/captions/models/yunet.onnx) is optional: without it the edit skill finds the face from the cut-out, and Creator
# Captions never uses it, so a sandbox that can't download it still counts as ready (tools/assets.json "optional").
captions_ok() { py_ok captions && [ -s "$LIB/core/captions/fonts/silkscreen-latin-400-normal.woff2" ] && [ -s "$LIB/core/edit/fonts/bodoni-moda-latin-800-normal.woff2" ] && [ -f "$LIB/core/captions/models/modnet.onnx" ]; }
add=""; voice_ok || add="$add voice"; py_ok music || add="$add music"; captions_ok || add="$add captions"
blender_ok || add="$add blender"
tline="packages: core $(mark core_ok) · voice $(mark voice_ok) · music $(mark py_ok music) · blender $(mark blender_ok) · captions $(mark captions_ok)"
core_ok && [ -n "$add" ] && tline="$tline  (when a film needs them: sh setup.sh deps$add)"
echo "$tline"
echo "LIB=$LIB"
