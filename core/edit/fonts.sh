#!/bin/sh
# The fonts the edit templates use (SIL Open Font License 1.1, named in core/edit/CREDITS). Not kept in git: they come from npm's
# registry (the @fontsource packages), which a Claude chat's sandbox can reach. Files already there are kept. The captions fonts
# (core/captions/fonts.sh) come first: Anton, Caveat, Montserrat, Inter and Mukta are shared.
set -e
LIB=$(cd "$(dirname "$0")/../.." && pwd)
sh "$LIB/core/captions/fonts.sh"
D=$LIB/core/edit/fonts; mkdir -p "$D"
# get <package under @fontsource> <version> <script-weight-style>...
get() {
  name=$1; ver=$2; shift 2; need=
  for v in "$@"; do [ -s "$D/$name-$v.woff2" ] || need="$need package/files/$name-$v.woff2"; done
  [ -n "$need" ] || return 0
  T=$(mktemp -d); url="https://registry.npmjs.org/@fontsource/$name/-/$name-$ver.tgz"
  curl -fsSL --retry 2 -o "$T/p.tgz" "$url" || { rm -rf "$T"; echo "✗ could not fetch $url (offline, or behind a proxy? curl uses https_proxy)" >&2; exit 1; }
  tar -xzf "$T/p.tgz" -C "$T" $need; mv "$T"/package/files/*.woff2 "$D/"; rm -rf "$T"; echo "fonts: $name $*"
}
# Kinetic
get inter-tight 5.3.1 latin-800-normal latin-900-normal
# Golden Hour
get dm-sans 5.3.1 latin-500-normal latin-700-normal
get fraunces 5.3.2 latin-600-italic latin-800-italic
# Darkroom
get space-grotesk 5.3.1 latin-500-normal latin-700-normal
get bodoni-moda 5.3.1 latin-600-normal latin-800-normal latin-600-italic
# Breakdown
get plus-jakarta-sans 5.3.1 latin-700-normal latin-800-normal
get jetbrains-mono 5.3.1 latin-600-normal latin-800-normal
# Overdrive (and Anton, from the captions fonts)
get montserrat 5.3.1 latin-900-italic
