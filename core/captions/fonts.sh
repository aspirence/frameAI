#!/bin/sh
# The fonts the caption page uses (SIL Open Font License 1.1, named in CREDITS) are not kept in git. They come from npm's
# registry (the @fontsource packages), because a Claude chat's sandbox can reach npm but not Google Fonts. Files already
# there are kept. setup.sh deps captions runs this.
set -e
D=$(cd "$(dirname "$0")" && pwd)/fonts; mkdir -p "$D"
# get <package under @fontsource> <version> <script-weight-style>...
get() {
  name=$1; ver=$2; shift 2; need=
  for v in "$@"; do [ -s "$D/$name-$v.woff2" ] || need="$need package/files/$name-$v.woff2"; done
  [ -n "$need" ] || return 0
  T=$(mktemp -d); url="https://registry.npmjs.org/@fontsource/$name/-/$name-$ver.tgz"
  curl -fsSL --retry 2 -o "$T/p.tgz" "$url" || { rm -rf "$T"; echo "✗ could not fetch $url (offline, or behind a proxy? curl uses https_proxy)" >&2; exit 1; }
  tar -xzf "$T/p.tgz" -C "$T" $need; mv "$T"/package/files/*.woff2 "$D/"; rm -rf "$T"; echo "fonts: $name $*"
}
# pixel look: captions, callouts
get silkscreen 5.3.1 latin-400-normal latin-700-normal
get tiny5 5.3.2 latin-400-normal
# big words behind the speaker, handwriting
get anton 5.3.1 latin-400-normal
get caveat 5.3.1 latin-700-normal
# bold look
get montserrat 5.3.1 latin-800-normal latin-900-normal
# clean look
get inter 5.3.1 latin-600-normal latin-800-normal
# Devanagari (Hindi): every look falls back to it for Devanagari letters
get mukta 5.3.1 devanagari-700-normal devanagari-800-normal latin-700-normal latin-800-normal
