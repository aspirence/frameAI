#!/bin/sh
# Download large assets that are not in git (tools/assets.json): the voice model from Kokoro's own release on GitHub,
# the other packs from the "assets" release of this library on GitHub.
# An interrupted download resumes when you run the same command again. A pack needs about 2.2x its size in free disk
# space (the download, then the unpacked files); the voice model about its size.
set -e
cd "$(dirname "$0")/.."
LIBS="freepats karoryfer salamander vcsl vsco2ce"
usage() {
  cat <<USAGE
usage: sh tools/fetch.sh voice | captions | whisper-small | whisper-large-v3-turbo | hdri | instruments <lib> | instruments all
  voice              Kokoro TTS model (offline; English, Hindi and more) → core/tts/
  captions           the cut-out model for words behind the speaker (MODNet, 26 MB) and the face finder (YuNet, 0.2 MB) → core/captions/models/
  whisper-small      speech to text for captions (480 MB) → core/captions/models/whisper-small/
  whisper-large-v3-turbo  the same, better for Hindi, Hinglish and names (1.6 GB) → core/captions/models/whisper-large-v3-turbo/
  hdri               Poly Haven HDRIs → core/assets/polyhaven/
  instruments <lib>  one sample library → core/audio/instruments/  (libs: $LIBS)
  instruments all    every sample library (about 1.4 GB)
USAGE
  exit 1
}
case "$1" in
  voice|captions|whisper-small|whisper-large-v3-turbo|hdri) PACKS=$1 ;;
  instruments)
    case " $LIBS all " in *" $2 "*) ;; *) usage ;; esac
    if [ "$2" = all ]; then PACKS=""; for l in $LIBS; do PACKS="$PACKS instruments-$l"; done; else PACKS="instruments-$2"; fi ;;
  *) usage ;;
esac
# the library's own Python when it has one; the system's python3 otherwise (3.8+ is enough here)
if [ -x .venv/bin/python ]; then PY=.venv/bin/python; else PY=python3; fi
command -v "$PY" >/dev/null || { echo "✗ python3 is needed to run this script"; exit 1; }
# -X utf8: on Windows the console's legacy code page (cp1252) can't encode ↓ ✓ ✗, and Python would stop with UnicodeEncodeError
"$PY" -X utf8 - $PACKS <<'PY'
import hashlib, json, os, shutil, subprocess, sys, tarfile, time, urllib.error, urllib.request
man = json.load(open('tools/assets.json'))
packs = sys.argv[1:]
missing = [p for p in packs if p not in man['packs']]
if missing:
    sys.exit(f'✗ {", ".join(missing)} is not published yet (tools/assets.json has no entry). Refresh the library '
             f'(sh plugin/skills/frameai/scripts/setup.sh, or git pull) and try again.')


def sha256(path):
    h = hashlib.sha256()
    with open(path, 'rb') as f:
        for chunk in iter(lambda: f.read(1 << 20), b''): h.update(chunk)
    return h.hexdigest()


def gone(url, tmp):
    """Nothing at that address (404): retrying can't help, unlike a network error."""
    if os.path.exists(tmp) and not os.path.getsize(tmp): os.remove(tmp)
    sys.exit(f"✗ nothing to download at {url} (404): it isn't published there, so trying again won't help.\n"
             '  Refresh the library (sh plugin/skills/frameai/scripts/setup.sh, or git pull) in case it has moved; until then, make the film without it.')


def refused(url, tmp):
    """A 403 on the way: in a sandbox whose internet is limited to some sites (a Claude chat's), a host that isn't on its list."""
    if os.path.exists(tmp) and not os.path.getsize(tmp): os.remove(tmp)
    sys.exit(f"✗ the download from {url} was refused (403), by the server or by a proxy on the way. In a sandbox whose internet\n"
             "  is limited to some sites (a Claude chat's, for one), the host GitHub sends release files from may not be allowed: let it\n"
             "  through, or do without this download.")


def download(url, tmp, size):
    have = lambda: os.path.getsize(tmp) if os.path.exists(tmp) else 0
    if have() > size: os.remove(tmp)                                  # not a partial copy of this file
    if have() == size: return
    print(f'↓ {os.path.basename(url)} ({size / 1e6:.0f} MB){f", resuming at {have() / 1e6:.0f} MB" if have() else ""}', flush=True)
    if shutil.which('curl'):                                          # resume, retries and a progress bar (on stderr)
        r = subprocess.run(['curl', '-L', '--fail', '--retry', '3', '--retry-delay', '2', '--connect-timeout', '20', '-C', '-', '-#',
                            '-w', '%{http_code} %{http_connect}', '-o', tmp, url], stdout=subprocess.PIPE, text=True)
        codes = r.stdout.split()                                      # the last answer, and a proxy's answer to CONNECT
        if r.returncode and codes[:1] == ['404']: gone(url, tmp)
        if r.returncode and '403' in codes: refused(url, tmp)
        if r.returncode: sys.exit(f'✗ download failed (curl exit {r.returncode}); check the network and run the same command again to resume')
        return
    fails = 0
    try:
        while have() < size:
            req = urllib.request.Request(url, headers={'Range': f'bytes={have()}-'} if have() else {})
            try: r = urllib.request.urlopen(req, timeout=60)
            except urllib.error.HTTPError as e:                       # GitHub answers 5xx now and then: try again, resuming
                if e.code == 404: gone(url, tmp)
                if e.code == 403: refused(url, tmp)
                fails += 1
                if e.code < 500 or fails > 3: raise
                time.sleep(2 * fails); continue
            with r:
                append = have() > 0 and r.status == 206               # a server that ignores Range sends everything again
                with open(tmp, 'ab' if append else 'wb') as f:
                    done = have() if append else 0
                    while chunk := r.read(1 << 20):
                        f.write(chunk); done += len(chunk)
                        print(f'\r  {done / size * 100:5.1f} %', end='', flush=True)
        print()
    except OSError as e:
        if '403' in str(e): refused(url, tmp)                         # a proxy refusing the tunnel
        sys.exit(f'\n✗ download failed ({e}); check the network and run the same command again to resume')


def extract(tmp):
    with tarfile.open(tmp) as t:
        if hasattr(tarfile, 'data_filter'):                           # Python 3.12+ and the patched 3.8-3.11
            t.extractall('.', filter='data')
            return
        root = os.path.realpath('.')                                  # older Pythons: refuse anything that could leave the folder
        for m in t.getmembers():
            dest = os.path.realpath(os.path.join(root, m.name))
            link = os.path.realpath(os.path.join(os.path.dirname(dest), m.linkname)) if m.issym() else os.path.realpath(os.path.join(root, m.linkname)) if m.islnk() else dest
            if os.path.isabs(m.name) or m.isdev() or not all(x == root or x.startswith(root + os.sep) for x in (dest, link)):
                sys.exit(f'✗ the pack contains an unsafe entry ({m.name}); nothing was unpacked')
        t.extractall('.')


def place(files):
    """Loose files from where their makers publish them: each one downloaded, checked, then moved to its place."""
    # named after the whole path: two packs can both have a model.bin, and a partial one resumes only as itself
    part = lambda f: os.path.join('.release', f['to'].replace('/', '_') + '.download')
    todo = [f for f in files if not (os.path.isfile(f['to']) and os.path.getsize(f['to']) == f['size'] and sha256(f['to']) == f['sha256'])]
    need, free = sum(f['size'] - (os.path.getsize(part(f)) if os.path.exists(part(f)) else 0) for f in todo) * 1.05, shutil.disk_usage('.').free
    if free < need:
        sys.exit(f'✗ not enough disk space: the download needs about {need / 1e9:.1f} GB free here; {free / 1e9:.1f} GB is available')
    def one(f):
        tmp = part(f)
        # "mirror": the same file where its makers publish it, tried when the first address fails
        try: download(f['url'], tmp, f['size'])
        except SystemExit as e:
            if not f.get('mirror'): raise
            print(f'{str(e).splitlines()[0]}\n  trying {f["mirror"].split("/")[2]} instead', flush=True)
            download(f['mirror'], tmp, f['size'])
        if sha256(tmp) != f['sha256']:
            os.remove(tmp)
            sys.exit(f"✗ checksum mismatch: {f['url']} isn't the file this library was checked with (it may have changed there), "
                     f"so {f['to']} was not installed.\n"
                     '  Refresh the library (sh plugin/skills/frameai/scripts/setup.sh, or git pull) and run this again.')
        os.makedirs(os.path.dirname(f['to']) or '.', exist_ok=True)
        os.replace(tmp, f['to'])
    for f in todo:
        # "optional": the pack works without it (YuNet: the edit skill then finds the face from the speaker's cut-out), so a
        # sandbox that can't reach its host (a Claude chat's may not) still gets the rest, and the pack still counts as ready
        try: one(f)
        except SystemExit as e:
            if not f.get('optional'): raise
            print(f'{str(e).splitlines()[0]}\n  {f["to"]} is optional: carrying on without it', flush=True)


os.makedirs('.release', exist_ok=True)
for name in packs:
    p = man['packs'][name]
    if 'files' in p:
        place(p['files'])
        print(f'✓ {name}')
        continue
    size, tmp = p['size'], os.path.join('.release', p['file'] + '.download')
    need, free = int(size * 2.2) - (os.path.getsize(tmp) if os.path.exists(tmp) else 0), shutil.disk_usage('.').free
    if free < need:
        sys.exit(f'✗ not enough disk space: {p["file"]} is {size / 1e9:.2f} GB and needs about {need / 1e9:.1f} GB free here while it downloads and unpacks; {free / 1e9:.1f} GB is available')
    download(f'https://github.com/{man["repo"]}/releases/download/{man["tag"]}/{p["file"]}', tmp, size)
    if sha256(tmp) != p['sha256']:
        os.remove(tmp)
        sys.exit('✗ checksum mismatch. The pack on the release was probably updated after your copy of the library was.\n'
                 '  Refresh the library (sh plugin/skills/frameai/scripts/setup.sh, or git pull) and run this again. If it still fails, just retry.')
    extract(tmp)
    os.remove(tmp)
    print(f'✓ {name}')
try: os.rmdir('.release')                                             # ours only when nothing else is staged there
except OSError: pass
PY
