#!/bin/sh
# The fonts this page uses (SIL Open Font License 1.1, named in ../CREDITS) are not kept in git. They come from npm's registry
# (the @fontsource packages), because a Claude chat's sandbox can reach npm but not Google Fonts. These are the whole Devanagari
# files, not text subsets: a subset can lose the conjuncts (त्र, क्ष, र्य). Files already there are kept; FORCE=1 fetches them again.
set -e
D=$(cd "$(dirname "$0")/.." && pwd)/fonts; mkdir -p "$D"
# get <scope/package> <version> <weight or variant>...   each variant in its devanagari and latin halves
get() {
  pkg=$1; ver=$2; shift 2; name=${pkg#*/}; need=
  for v in "$@"; do for s in devanagari latin; do [ -s "$D/$name-$s-$v-normal.woff2" ] && [ -z "$FORCE" ] || need="$need package/files/$name-$s-$v-normal.woff2"; done; done
  [ -n "$need" ] || return 0
  T=$(mktemp -d); url="https://registry.npmjs.org/$pkg/-/$name-$ver.tgz"
  curl -fsSL --retry 2 -o "$T/p.tgz" "$url" || { rm -rf "$T"; echo "✗ could not fetch $url (offline, or behind a proxy? curl uses https_proxy)" >&2; exit 1; }
  tar -xzf "$T/p.tgz" -C "$T" $need; mv "$T"/package/files/*.woff2 "$D/"; rm -rf "$T"; echo "fonts: $name $*"
}
get @fontsource/mukta 5.3.1 500 700 800
get @fontsource/rozha-one 5.3.1 400
