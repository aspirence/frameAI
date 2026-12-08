// The film: the only file a new film changes (with vo/lines.json, the voice's lines, assets/map.json from tools/map.py, and the pictures).
// Everything lies on one map. Each beat is a place the camera flies to, and what lands there while a line is spoken.
//   say    the spoken line (its id in vo/lines.json); hold = seconds of silence after it
//   cam    where the camera goes: [longitude, latitude, degrees across the frame], for the wide and the tall film
//   fly    seconds the flight there takes; it starts a little before the line
//   put    the pieces, each at [x, y] in that beat's frame (0 to 1, or { wide, tall }). They stay on the map when the camera leaves;
//          until: n takes a piece away when the nth beat begins
//   at     when a piece lands: a number = seconds into the beat, 'v2:.5' = halfway through the spoken line v2
// A cut-out (kind 'cut', or a route's rider) is a picture in pictures/ and its outline in assets/cuts.json: points clicked round the figure,
// in the picture's own pixels; "flip": true turns it round, "lo" and "hi" (0 to 1) set which greys go black and white. Old engravings and etchings suit it best; a photo works too. Use only pictures the film may use, and name them in CREDITS.
// Anything else can be drawn here: kind 'drawn' takes paint(g, w, h, kit), and a route's rider can be { wide, paint } (pieces.js says how).
// Hindi works everywhere words do.
// The length is never typed in: a beat lasts as long as its line and the reading time of its words (len: seconds is for short silent loops).
const BOMBAY = [72.84, 18.95];
export const FILM = {
  tail: 1.1,
  // engraved on the map: words, longitude, latitude, letter height in degrees, letter spacing (a city: -1 puts its name on the left), turn,
  // 's' a sea or 'c' a city, and the last beat it shows in
  labels: [
    ['EUROPE', 24, 50.5, 3.1, .42, 0], ['AFRICA', 18, 8, 8, .7, 0], ['ARABIA', 46, 24, 2.6, .5, -.2], ['INDIA', 79, 21, 2.5, .62, 0], ['INDIA', 77.4, 13.6, .62, .4, 0, '', 4], ['ASIA', 92, 46, 7, .9, 0], ['AMERICA', -60, -9, 5.4, .3, 1.1],
    ['Atlantic Ocean', -38, 27, 4.6, .22, 0, 's'], ['Indian Ocean', 78, -18, 5, .26, 0, 's'], ['Arabian Sea', 63.5, 14.6, 1.5, .18, 0, 's'], ['North Sea', 3.1, 56, .95, .1, 0, 's'], ['Bay of Biscay', -5.4, 45.4, .72, .1, 0, 's'],
    ['SPAIN', -3.6, 40.2, 1.05, .6, 0], ['FRANCE', 2.4, 46.6, 1.15, .5, 0], ['PORTUGAL', -7.95, 39.7, .52, .12, -1.5], ['ENGLAND', -.95, 52.75, .58, .14, 0], ['Lisbon', -9.15, 38.72, .42, -1, 0, 'c'], ['London', -.12, 51.5, .42, 0, 0, 'c'],
  ],
  beats: [
    { say: 'v1', cam: { wide: [68.6, 18.9, 25], tall: [72.2, 16.9, 15] }, put: [
      { kind: 'letters', text: '1661', size: 190, at: 'v1:.02', pos: { wide: [.8, .25], tall: [.5, .16] }, until: 3 },
      { kind: 'ring', on: BOMBAY, r: 46, at: 'v1:.26', until: 3 },
      { kind: 'islands', size: { wide: 700, tall: 830 }, at: 'v1:.4', pos: { wide: [.29, .5], tall: [.4, .715] }, until: 3 },
      { kind: 'tag', text: 'ruled by Portugal', at: 'v1:.66', pos: { wide: [.81, .57], tall: [.64, .325] }, until: 3 },
    ] },
    { say: 'v2', cam: { wide: [-4.5, 46.6, 46], tall: [-3.5, 49.4, 30] }, fly: 1.4, put: [
      { kind: 'paint', region: 'portugal', at: 'v2:.16', d: .45 },
      { kind: 'cut', name: 'catherine', size: { wide: 620, tall: 540 }, at: 'v2:.36', pos: { wide: [.2, .56], tall: [.69, .79] }, turn: -.05, until: { wide: 7, tall: 3 } },
      { kind: 'tag', text: 'Catherine', at: 'v2:.46', pos: { wide: [.2, .9], tall: [.69, .93] }, turn: .03, until: { wide: 7, tall: 3 } },
      { kind: 'arrow', pts: [[-10.4, 41.6], [-12.2, 45], [-10.4, 48.6], [-6.4, 50.2]], at: 'v2:.56', d: .45, until: 7 },
      { kind: 'paint', region: 'england', at: 'v2:.64', d: .4 },
      { kind: 'cut', name: 'charles', size: { wide: 640, tall: 500 }, at: 'v2:.7', pos: { wide: [.81, .41], tall: [.74, .185] }, turn: .045, until: 7 },
      { kind: 'tag', text: 'King Charles II', at: 'v2:.74', pos: { wide: [.81, .755], tall: [.72, .325] }, turn: -.03, until: 7 },
    ], hold: .2 },
    { say: 'v3', cam: { wide: [-2.5, 37.7, 18], tall: [-5, 37, 12] }, fly: .9, put: [
      { kind: 'letters', text: 'DOWRY', size: 150, at: 'v3:.06', pos: { wide: [.63, .2], tall: [.56, .16] }, until: 7, gap: .05 },
      { kind: 'coins', size: 430, at: 'v3:.28', pos: { wide: [.66, .5], tall: [.62, .36] }, until: 7 },
      { kind: 'tag', text: '2 million crowns', at: 'v3:.34', pos: { wide: [.66, .73], tall: [.6, .475] }, until: 7 },
      { kind: 'ring', on: [-5.81, 35.78], r: 52, at: 'v3:.62', until: 7 },
      { kind: 'tag', text: 'Tangier', at: 'v3:.66', pos: { wide: [.17, .86], tall: [.26, .645] }, until: 7 },
    ], hold: .15 },
    { say: 'v4', cam: { wide: [72.6, 18.95, 22], tall: [73.5, 18.95, 13] }, fly: 1.25, wait: .12, put: [
      { kind: 'ring', on: BOMBAY, r: 92, at: 'v4:.1', heavy: 1, until: 6 },
      { kind: 'letters', text: 'BOMBAY', size: 190, at: 'v4:.3', pos: { wide: [.5, .27], tall: [.5, .32] }, until: 6, gap: .04 },
    ], hold: .6 },
    { say: 'v5', cam: { wide: [28, 13, 214], tall: [27, 23, 112] }, fly: 1.1, put: [
      { kind: 'route', at: 'v5:.02', d: 2.6, rider: 'ship', size: { wide: 320, tall: 250 }, pts: { wide: [[-1.2, 50.4], [-7, 48], [-14, 40], [-20, 28], [-23, 12], [-25, -4], [-24, -18], [-12, -32], [8, -38.5], [24, -37], [37, -31], [42.5, -19], [49, -5], [59, 9], [70, 17.6]], tall: [[-1.2, 50.4], [-7, 48], [-12, 40], [-17, 28], [-19, 12], [-16, -4], [-11, -18], [-2, -31], [12, -38], [24, -37], [37, -31], [42.5, -19], [49, -5], [59, 9], [70, 17.6]] }, until: 8 },
      { kind: 'tag', text: '1662', at: 'v5:.1', size: 60, pos: { wide: [.12, .235], tall: [.14, .185] }, until: 8 },
    ], hold: .6 },
    { say: 'v6', cam: { wide: [63.2, 14.5, 24], tall: [66.5, 14, 13] }, fly: 1.1, put: [
      { kind: 'cut', name: 'charles', size: 690, at: .5, pos: { wide: [.25, .52], tall: [.42, .32] }, turn: -.04, until: 8 },
      { kind: 'ledger', size: 640, at: 'v6:.22', bars: [['cost', 1, 'v6:.42'], ['earned', .3, 'v6:.8']], pos: { wide: [.67, .5], tall: [.5, .72] }, until: 8 },
    ], hold: .45 },
    { say: 'v7', cam: { wide: [-1.2, 52.4, 17], tall: [-1.4, 54.4, 10] }, fly: 1.3, put: [
      { kind: 'letters', text: '1668', size: 180, at: 'v7:.14', pos: { wide: [.8, .25], tall: [.5, .1] } },
      { kind: 'lease', size: { wide: 800, tall: 680 }, at: 'v7:.34', pos: { wide: [.205, .51], tall: [.47, .345] }, turn: -.03 },
      { kind: 'tag', text: 'East India Company', at: 'v7:.6', size: { wide: 48, tall: 58 }, pos: { wide: [.8, .55], tall: [.56, .85] } },
    ], hold: .1 },
    { say: 'v8', cam: { wide: [66.4, 17.5, 25], tall: [70, 17.5, 14] }, fly: 1.25, wait: .2, put: [
      { kind: 'splash', size: { wide: 1180, tall: 890 }, at: 'v8:.3', d: .34, pos: { wide: [.46, .46], tall: [.5, .42] }, until: 9 },
      { kind: 'letters', text: '£10', size: { wide: 430, tall: 345 }, at: 'v8:.36', pos: { wide: [.46, .43], tall: [.5, .41] }, gap: .085, hit: 1, until: 9 },
      { kind: 'note', text: 'a year', size: 160, at: 'v8:.7', pos: { wide: [.68, .83], tall: [.64, .64] }, turn: -.07, until: 9 },
    ], hold: .9 },
    { say: ['v9', 'v10'], gap: .35, cam: { wide: [72.2, 18.8, 23], tall: [72.8, 18.2, 13.5] }, fly: 1, put: [
      { kind: 'skyline', size: { wide: 1160, tall: 940 }, at: 'v9:.1', pos: { wide: [.5, .38], tall: [.5, .4] } },
      { kind: 'tag', text: '12 million+ people', at: 'v9:.3', size: 62, pos: { wide: [.5, .685], tall: [.5, .585] } },
      { kind: 'fine', text: 'Greater Mumbai, 2011 census. Map: Natural Earth. Pictures: Rijksmuseum.', at: 'v9:.3', pos: { wide: [.5, .94], tall: [.5, .9] } },
      { kind: 'note', text: 'The rent has gone up.', size: { wide: 122, tall: 112 }, at: 'v10:0', pos: { wide: [.5, .82], tall: [.5, .68] }, turn: -.02, line: 'v10:.85' },
    ] },
  ],
};
