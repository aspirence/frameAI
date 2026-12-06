"""Builds core/three/fitness/exercises/exercises.json, the exercise library the fitness films pick from, out of the
Exercises Dataset (https://github.com/hasaneyldrm/exercises-dataset, its data under the MIT License).

    python core/three/fitness/tools/get_exercises.py                   fetch the pinned version from GitHub, check it
    python core/three/fitness/tools/get_exercises.py --from FILE       or read a copy of its data/exercises.json
    python core/three/fitness/tools/get_exercises.py --langs en,hi     keep the steps in these languages too (default en;
                                                                       the dataset has en es it tr ru zh hi pl ko fr)
    python core/three/fitness/tools/get_exercises.py --out DIR         somewhere else (a film's own folder, for its languages)

Only the data is taken: names, body parts, equipment, target and helper muscles, and the step-by-step instructions.
The dataset's pictures and animations belong to Gym visual and are not under its MIT License: they are never
downloaded, kept or used here.

Each exercise is one line of the output: {"id", "name", "part", "equipment", "target", "muscles", "steps": {lang: [..]}}.
"""
import argparse, hashlib, json, os, sys, urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
COMMIT = '7455efae41b330c265e7cd4b78dfa848e7ce5ebd'
URL = f'https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/{COMMIT}/data/exercises.json'
SHA = '656634224b8977b99a6d765470ee123260d4979715eaa4e7c0b7c8bb0d79f93d'
LICENSE = """The exercise data in exercises.json (names, body parts, equipment, target and helper muscles, instructions)
comes from the Exercises Dataset, https://github.com/hasaneyldrm/exercises-dataset (commit {commit}),
trimmed by core/three/fitness/tools/get_exercises.py. Its data is under the MIT License, below. The dataset's
pictures and animations (© Gym visual) are not under that license and are not included here.

MIT License

Copyright (c) 2026 Hasan Emir Yıldırım

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation and data files (the "Software"),
to deal in the Software without restriction, including without limitation the
rights to use, copy, modify, merge, publish, distribute, sublicense, and/or
sell copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
"""


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split('\n\n')[0])
    ap.add_argument('--from', dest='src', help="a copy of the dataset's data/exercises.json (else it is fetched)")
    ap.add_argument('--langs', default='en', help='languages of the steps to keep, comma separated (default en)')
    ap.add_argument('--out', default=os.path.join(HERE, '..', 'exercises'), help='folder for exercises.json and LICENSE')
    a = ap.parse_args(argv)
    if a.src:
        raw = open(a.src, 'rb').read()
    else:
        with urllib.request.urlopen(URL, timeout=60) as r: raw = r.read()
    if hashlib.sha256(raw).hexdigest() != SHA:
        sys.exit('get_exercises.py: the dataset is not the pinned version (its checksum differs); refusing to use it')
    langs = [x.strip() for x in a.langs.split(',') if x.strip()]
    out = []
    for r in json.loads(raw):
        steps = r.get('instruction_steps') or {}
        out.append({'id': r['id'], 'name': r['name'].strip(), 'part': r['body_part'], 'equipment': r['equipment'],
                    'target': r['target'], 'muscles': r.get('secondary_muscles') or [],
                    'steps': {l: steps[l] for l in langs if l in steps}})
    out.sort(key=lambda r: r['id'])
    os.makedirs(a.out, exist_ok=True)
    with open(os.path.join(a.out, 'exercises.json'), 'w', encoding='utf-8') as f:
        f.write('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False, separators=(',', ':')) for r in out) + '\n]\n')
    with open(os.path.join(a.out, 'LICENSE'), 'w', encoding='utf-8') as f:
        f.write(LICENSE.format(commit=COMMIT))
    print(f'{len(out)} exercises → {os.path.relpath(os.path.join(a.out, "exercises.json"))} (steps in {", ".join(langs)})')


if __name__ == '__main__':
    main()
