// The film: the only file a new film changes (with vo/lines.json, the voice's lines, and the pictures in photos/).
// The length is never typed in: each scene lasts as long as its spoken line and the reading time of its words, whichever is longer.
//   say    the spoken line of the scene, by its id in vo/lines.json
//   over   the part of that line (0 to 1) that runs on under the next scene, so the picture changes on a word
//   hold   seconds of silence after the line
//   into   how the scene arrives: turn (the page before slides away), lay (laid over it), tear (the page before is torn in two), dive (through the map's ring), cut
//   at …   when something lands: a number = seconds into the scene, 'v4:.5' = halfway through the spoken line v4
export const FILM = {
  folio: ['विशेष रिपोर्ट', 'भोपाल, मध्य प्रदेश'],
  tail: .34,
  scenes: [
    { type: 'title', say: 'v1', over: .2, title: 'भोपाल', slip: '2–3 दिसंबर 1984', photo: 'factory1985', crop: { wide: [233, 96, 1500, 880], tall: [760, 96, 820, 900] }, credit: 'फ़ोटो: Martin Stott / Bhopal Medical Appeal, 1985, CC BY-SA 2.0' },
    { type: 'map', into: 'turn', say: 'v2', over: .24, state: 'Madhya Pradesh', place: 'bhopal', name: 'भोपाल', above: 'मध्य प्रदेश', slip: 'यूनियन कार्बाइड कारखाना', at: .26, ring: .3 },
    { type: 'photo', into: 'dive', say: 'v3', hold: .6, photo: 'tank610', crop: { wide: [610, 420, 1480, 832], tall: [1290, 130, 800, 1422] }, slip: 'टैंक 610', big: 'कितनी मौतें?', at: 'v3:-.2', credit: 'फ़ोटो: Julian Nyča, 2010, CC BY-SA 3.0' },
    { type: 'document', into: 'tear', say: 'v4', wait: .26, doc: 'order7', slip: 'सुप्रीम कोर्ट का आदेश', marks: [{ on: '2660', how: 'ring', at: 'v4:.5' }, { on: 'died', how: 'line', at: 'v4:.74' }, { on: '3000', how: 'ring', at: 'v4:.86' }], strip: { before: '1988 में', value: '2,660', after: 'मौतें', at: 'v4:.5', carry: true }, note: 'सुप्रीम कोर्ट का आदेश, 14 मार्च 2023, पेज 6–7' },
    { type: 'count', into: 'cut', say: 'v5', title: 'गिनती बदलती रही', rows: [['1988', '2,660'], ['1989', '3,000'], ['2010', '5,295'], ['2022', '5,479']], at: [0, 'v5:.1', 'v5:.24', 'v5:.4'], line: 'v5:.8', note: 'स्रोत: सुप्रीम कोर्ट का आदेश, 14 मार्च 2023, पेज 6, 7 और 15' },
    { type: 'end', into: 'turn', say: 'v6', wait: .14, photo: 'statue', slip: 'पीड़ित संगठनों का दावा', big: ['असली संख्या', 'कहीं ज़्यादा'], at: ['v6:.33', 'v6:.46'], line: 'v6:.77',
      notes: ['दावा: Down To Earth, 21 अक्टूबर 2011', 'फ़ोटो: Bhopal Medical Appeal, 1985, CC BY-SA 2.0', 'यह फ़िल्म: CC BY-SA 4.0'],
      // the memorial statue, traced down to the top of its plaque
      cut: [[441, 898], [446, 800], [449, 750], [451, 700], [451, 650], [457, 600], [460, 592], [442, 581], [415, 579], [390, 573], [365, 565], [350, 558], [340, 549], [331, 538], [312, 533], [309, 529], [318, 522], [327, 517], [322, 503], [322, 490], [326, 475], [337, 459], [350, 449], [362, 440], [372, 425], [384, 402], [398, 377], [415, 351], [432, 325], [449, 300], [464, 276], [479, 256], [491, 237], [501, 215], [506, 190], [509, 165], [512, 145], [517, 124], [527, 106], [541, 94], [560, 85], [585, 80], [605, 80], [622, 87], [635, 101], [645, 118], [653, 136], [657, 160], [657, 185], [653, 205], [650, 222], [651, 236], [665, 247], [680, 261], [692, 276], [702, 293], [711, 315], [718, 340], [722, 365], [720, 392], [716, 420], [713, 450], [711, 475], [712, 500], [720, 518], [725, 533], [724, 545], [726, 562], [735, 580], [747, 602], [756, 626], [761, 655], [762, 680], [759, 710], [752, 740], [746, 763], [741, 790], [740, 815], [743, 845], [746, 875], [748, 898]] },
  ],
};
