#!/bin/sh
# The fonts this page uses (SIL Open Font License 1.1, named in ../CREDITS) are not kept in git. They come from npm's registry
# (the @fontsource packages), because a Claude chat's sandbox can reach npm but not Google Fonts. Files already there are kept.
set -e
D=$(cd "$(dirname "$0")/.." && pwd)/fonts; mkdir -p "$D"
# get <package under @fontsource> <version> <script-weight-style>...
get() {
  name=$1; ver=$2; shift 2; need=
  for v in "$@"; do [ -s "$D/$name-$v.woff2" ] || need="$need package/files/$name-$v.woff2"; done
  [ -n "$need" ] || return 0
  T=$(mktemp -d); url="https://registry.npmjs.org/@fontsource/$name/-/$name-$ver.tgz"
  curl -fsSL --retry 2 -o "$T/p.tgz" "$url" || { rm -rf "$T"; echo "✗ could not fetch $url (offline, or behind a proxy? curl uses https_proxy)" >&2; exit 1; }
  tar -xzf "$T/p.tgz" -C "$T" $need; mv "$T"/package/files/*.woff2 "$D/"; rm -rf "$T"; echo "fonts: $name $*"
}
get im-fell-dw-pica 5.3.1 latin-400-normal latin-400-italic
get im-fell-dw-pica-sc 5.3.1 latin-400-normal
get abril-fatface 5.3.1 latin-400-normal
get anton 5.3.1 latin-400-normal
get alfa-slab-one 5.3.1 latin-400-normal
get caveat-brush 5.3.1 latin-400-normal
get courier-prime 5.3.1 latin-700-normal
# Hindi: index.html puts each under the Latin font it goes with
get tiro-devanagari-hindi 5.3.1 devanagari-400-normal devanagari-400-italic
get rozha-one 5.3.1 devanagari-400-normal
get khand 5.3.1 devanagari-700-normal
get yatra-one 5.3.1 devanagari-400-normal
get kalam 5.3.1 devanagari-700-normal
get mukta 5.3.1 devanagari-700-normal
