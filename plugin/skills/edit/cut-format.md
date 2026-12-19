# cut.json

`python core/edit/takes.py <project> <video>…` writes it: what the raw takes said, line by line, and what stays. You change it by
hand when the user wants a different cut, check it with `takes.py <project>` (the project alone prints the lines again), and
`core/edit/assemble.py` makes the cut from it. Times are seconds in each raw take.

```json
{
 "clips": [{"id": "c1", "src": "/mnt/user-data/uploads/take1.mov", "name": "take1.mov", "dur": 41.2, "w": 1080, "h": 1920, "fps": 30}],
 "pace": "natural", "gap": 0.22, "pause": 0.15,
 "order": null,
 "lines": [
  {"id": 1, "clip": "c1", "t0": 0.4, "t1": 3.1, "text": "So the first thing you need is", "keep": false, "why": "false start: said again as line 2"},
  {"id": 2, "clip": "c1", "t0": 3.9, "t1": 7.6, "text": "So the first thing you need is a plan.", "keep": true,
   "cuts": [{"t0": 4.8, "t1": 5.1, "why": "um"}]}
 ]
}
```

- **`clips`**: the raw takes, in the order given. Don't change them; run `takes.py` again with other files instead.
- **`pace`**, **`gap`**, **`pause`**: how much of a pause stays. `gap` is the longest pause kept inside a line, `pause` between
  lines, in seconds. The template sets the pace (`tight` 0.12 / 0.08, `natural` 0.22 / 0.15, `relaxed` 0.35 / 0.30); change the
  numbers for a little more or less air.
- **`lines`**: everything said, split where they paused or finished a sentence.
  - `keep`: `true` to use the line, `false` to leave it out. `why` says why `takes.py` dropped it.
  - `cuts`: pieces taken out inside a kept line: a filler or a stumble. Delete one to keep it in; add `{"t0", "t1", "why"}` to
    take out more, with times from the line's words (`raw/<clip>/words.json`).
  - `text` is for you to read; changing it changes nothing.
- **`order`**: `null` plays the kept lines as they were said. A list of line ids (`[4, 2, 3]`) plays those lines in that order and
  no others: use it to move the best line to the front, or to take a line from another take.

What `takes.py` drops by itself:
- **Retakes.** A line said again within the next few lines, closely enough: the earlier one goes, the last full take stays.
- **False starts.** A line that starts like the next one and stops short. Also a short line that stops where an earlier take goes
  on.
- **Fillers.** um, uh, er, hmm and the like, inside a line.
- **Stumbles.** A small word said twice ("the the", "I I"), or a word cut off and said again. A word said twice on purpose
  ("super, super popular") stays.

It can't hear meaning. A line that starts the same way but says something new can look like a retake. Read the ✗ lines with that in
mind, and show the user what goes.

After `assemble.py`, the cut's own `words.json` and `source.json` are what the rest of the edit uses. Changing `cut.json` means
running `assemble.py` again, and then `plan.py --template <name> --force`, since every time after the change moves.
