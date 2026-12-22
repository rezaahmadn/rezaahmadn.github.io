/**
 * ui/pixels.ts — the interface's pictures, drawn as pixels, and the title laid
 * in bricks: a nod to the Famicom tank game this site grew out of. All drawn
 * for this site. Each function returns an <svg> that scales without blurring.
 */

const NS = 'http://www.w3.org/2000/svg';
const NAVY = '#1c2541';

interface Sprite {
  rows: readonly string[];
  colors: Readonly<Record<string, string>>;
}

/** Seen from the side, like the houses, the barrel to the right. */
const TANK: Sprite = {
  rows: [
    '......kkkkk.........',
    '.....khhhhykk.......',
    '....khyyyyyykkkkkkkk',
    '....khyyyyyyhhhhhhhk',
    '....kyyyyyydkkkkkkkk',
    '.kkkkyddddddkkkk....',
    'khhhkkkkkkkkhhhykk..',
    'khyyyyyyyyyyyyyyydk.',
    'kydddddddddddddddkk.',
    'kkkkkkkkkkkkkkkkkkk.',
    'ktkwwkkwwkkwwkkwwktk',
    'ktkwlkkwlkkwlkkwlktk',
    '.kttkktttkktttkkttk.',
    '..kkkkkkkkkkkkkkkk..',
  ],
  colors: { k: NAVY, y: '#c9a227', h: '#f3d774', d: '#8a6a12', t: '#565d78', l: '#9aa0b4', w: '#c7cad6' },
};

const HOUSE_ROWS = [
  '....kk....',
  '...krrk...',
  '..krrrrk..',
  '.krrrrrrk.',
  'kkkkkkkkkk',
  '.kwwkkwwk.',
  '.kwwkkwwk.',
  '.kkkkkkkk.',
];
const HOUSE: Sprite = { rows: HOUSE_ROWS, colors: { k: NAVY, r: '#d92c23', w: '#fff3cf' } };
const HOUSE_OFF: Sprite = { rows: HOUSE_ROWS, colors: { k: '#a9aab4', r: '#d5d3cf', w: '#eceae4' } };

const COMMANDER: Sprite = {
  rows: [
    '...kkkkkkkk...',
    '..kggggggggk..',
    '.kggggyyggggk.',
    'kggggyyyyggggk',
    'kkrrrrrrrrrrkk',
    '.kkkkkkkkkkkk.',
    '..kssssssssk..',
    '..kskksskksk..',
    '..kssssssssk..',
    '..kssskkkssk..',
    '...kssssssk...',
    '....kkkkkk....',
  ],
  colors: { k: NAVY, g: '#6f7d2e', y: '#ffcb1f', r: '#d92c23', s: '#e6b088' },
};

const SPRITES = { tank: TANK, house: HOUSE, houseOff: HOUSE_OFF, commander: COMMANDER } as const;
export type SpriteName = keyof typeof SPRITES;

function svg(viewBox: string, width: number, height: number, inner: string): SVGSVGElement {
  const el = document.createElementNS(NS, 'svg');
  el.setAttribute('viewBox', viewBox);
  el.setAttribute('width', String(width));
  el.setAttribute('height', String(height));
  el.setAttribute('aria-hidden', 'true');
  el.innerHTML = inner;
  return el;
}

/** `size` is the edge of one pixel, in CSS px. */
export function sprite(name: SpriteName, size: number): SVGSVGElement {
  const { rows, colors } = SPRITES[name];
  let inner = '';
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      let end = x + 1;
      while (row[end] === row[x]) end++;
      const fill = colors[row[x]];
      if (fill) inner += `<rect x="${x}" y="${y}" width="${end - x}" height="1" fill="${fill}"/>`;
      x = end;
    }
  });
  const el = svg(`0 0 ${rows[0].length} ${rows.length}`, rows[0].length * size, rows.length * size, inner);
  el.setAttribute('shape-rendering', 'crispEdges');
  return el;
}

const LETTERS: Readonly<Record<string, readonly string[]>> = {
  P: ['1111.', '1...1', '1...1', '1111.', '1....', '1....', '1....'],
  L: ['1....', '1....', '1....', '1....', '1....', '1....', '11111'],
  A: ['.111.', '1...1', '1...1', '11111', '1...1', '1...1', '1...1'],
  Y: ['1...1', '1...1', '.1.1.', '..1..', '..1..', '..1..', '..1..'],
  E: ['11111', '1....', '1....', '1111.', '1....', '1....', '11111'],
  R: ['1111.', '1...1', '1...1', '1111.', '1.1..', '1..1.', '1...1'],
  '2': ['.111.', '1...1', '....1', '..11.', '.1...', '1....', '11111'],
  ' ': ['..', '..', '..', '..', '..', '..', '..'],
};
const LETTER_ROWS = 7;
/** Bricks in one cell, in fractions of it: x, y, width. Two courses, staggered. */
const BRICKS = [[0, 0, 0.62], [0.62, 0, 0.38], [0, 0.5, 0.3], [0.3, 0.5, 0.7]] as const;

/** A word laid in bricks. Knows only the letters of the title. It fills its box: size it with CSS. */
export function brickWord(word: string): SVGSVGElement {
  const S = 26; // cell
  const DEPTH = 11;
  const OUTLINE = 8;
  const GAP = 1.35; // cells between letters
  const MORTAR = 1.8;
  let outline = '';
  let sides = '';
  let faces = '';
  let left = 0;
  for (const char of word) {
    const rows = LETTERS[char];
    if (!rows) throw new Error(`[pixels] no brick letter for "${char}"`);
    rows.forEach((row, r) => {
      for (let c = 0; c < row.length; c++) {
        if (row[c] !== '1') continue;
        const x = (left + c) * S;
        const y = r * S;
        outline += `<rect x="${x - OUTLINE}" y="${y - OUTLINE}" width="${S + 2 * OUTLINE}" height="${S + DEPTH + 2 * OUTLINE}" rx="7"/>`;
        sides += `<rect x="${x}" y="${y + S - 1}" width="${S + 0.5}" height="${DEPTH + 1}"/>`;
        faces += `<rect x="${x}" y="${y}" width="${S + 0.6}" height="${S + 0.6}" fill="#7d1d10"/>`;
        for (const [bx, by, bw] of BRICKS) {
          const at = `x="${x + bx * S + MORTAR / 2}" y="${y + by * S + MORTAR / 2}" width="${bw * S - MORTAR}"`;
          faces += `<rect ${at} height="${S / 2 - MORTAR}" fill="#e2572b"/><rect ${at} height="3.4" fill="#ff9257"/>`;
        }
      }
    });
    left += rows[0].length + GAP;
  }
  const w = (left - GAP) * S + 2 * OUTLINE;
  const h = LETTER_ROWS * S + DEPTH + 2 * OUTLINE;
  const el = svg(`${-OUTLINE} ${-OUTLINE} ${w} ${h}`, w, h, `<g fill="${NAVY}">${outline}</g><g fill="#8f2413">${sides}</g>${faces}`);
  el.classList.add('brick-word');
  return el;
}
