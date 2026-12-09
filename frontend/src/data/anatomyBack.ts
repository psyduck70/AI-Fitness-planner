// ---------------------------------------------------------------------------
// Back anatomy artwork (original, hand-authored vectors).
//
// Same contract as `anatomyFront.ts`: a faint body base layer plus one `d` per
// muscle. Only muscle IDs are referenced by the rest of the app.
//
// Shapes are authored on the left half and mirrored across the centre line
// (x = 110) using absolute path commands (M/L/C/Z).
// ---------------------------------------------------------------------------

import type { MuscleId } from '../types';

export interface MusclePath {
  muscle: MuscleId;
  d: string;
}

type Cmd = (string | number)[];

/** Serialise a command list into an SVG `d` string. */
const d = (cmds: Cmd[]): string => cmds.map((c) => c.join(' ')).join(' ');

/** Reflect an absolute-path command list across the centre line (x = 110). */
const flipX = (cmds: Cmd[]): Cmd[] =>
  // Index 0 is the command letter, so x coordinates land on odd indices.
  cmds.map((c) => c.map((v, i) => (typeof v === 'number' && i % 2 === 1 ? 220 - v : v)));

/** A left-half shape plus its mirror, combined into one compound `d`. */
const mirrorD = (cmds: Cmd[]): string => `${d(cmds)} ${d(flipX(cmds))}`;

/** Ellipse as a path (two arcs), so every shape can stay a single <path>. */
const el = (cx: number, cy: number, rx: number, ry: number) =>
  `M ${cx - rx} ${cy} a ${rx} ${ry} 0 1 0 ${rx * 2} 0 a ${rx} ${ry} 0 1 0 ${-rx * 2} 0 Z`;

/** Mirrored pair of ellipses around the body centre line (x = 110). */
const pairEl = (cx: number, cy: number, rx: number, ry: number) =>
  `${el(cx, cy, rx, ry)} ${el(220 - cx, cy, rx, ry)}`;

// --- body base silhouette (same outline as the front view) -------------------

const HEAD = 'M 110 12 C 120 12 127 22 127 35 C 127 47 120 57 110 57 C 100 57 93 47 93 35 C 93 22 100 12 110 12 Z';

const NECK = 'M 103 48 C 103 58 100 65 95 72 L 125 72 C 120 65 117 58 117 48 Z';

const TORSO = d([
  ['M', 79, 80],
  ['C', 74, 86, 70, 96, 69, 106],
  ['C', 68, 122, 72, 138, 78, 150],
  ['C', 74, 164, 72, 178, 73, 192],
  ['C', 74, 204, 78, 214, 86, 220],
  ['C', 96, 227, 104, 226, 110, 224],
  ['C', 116, 226, 124, 227, 134, 220],
  ['C', 142, 214, 146, 204, 147, 192],
  ['C', 148, 178, 146, 164, 142, 150],
  ['C', 148, 138, 152, 122, 151, 106],
  ['C', 150, 96, 146, 86, 141, 80],
  ['C', 132, 76, 122, 74, 110, 74],
  ['C', 98, 74, 88, 76, 79, 80],
  ['Z'],
]);

const ARM: Cmd[] = [
  ['M', 84, 88],
  ['C', 78, 98, 74, 110, 70, 124],
  ['C', 66, 140, 62, 154, 60, 168],
  ['C', 58, 182, 57, 196, 57, 208],
  ['C', 57, 218, 58, 226, 61, 232],
  ['C', 66, 230, 68, 222, 68, 212],
  ['C', 68, 200, 69, 188, 70, 176],
  ['C', 71, 162, 73, 148, 77, 134],
  ['C', 81, 118, 87, 102, 91, 92],
  ['C', 92, 88, 89, 86, 84, 88],
  ['Z'],
];

const LEG: Cmd[] = [
  ['M', 84, 224],
  ['C', 88, 244, 91, 266, 93, 288],
  ['C', 94, 302, 93, 314, 93, 322],
  ['C', 92, 336, 93, 354, 94, 372],
  ['C', 95, 390, 96, 406, 97, 420],
  ['L', 107, 420],
  ['C', 108, 406, 109, 390, 109, 372],
  ['C', 109, 354, 108, 336, 107, 322],
  ['C', 107, 310, 108, 296, 110, 282],
  ['C', 112, 262, 114, 242, 116, 224],
  ['C', 106, 220, 94, 220, 84, 224],
  ['Z'],
];

/** Faint, non-interactive silhouette drawn behind the muscles. */
export const BACK_BASE: string[] = [
  HEAD, // head
  NECK, // neck
  TORSO, // upper back → lower back → hips
  mirrorD(ARM), // both arms
  pairEl(61, 241, 6.5, 9), // hands
  mirrorD(LEG), // both legs
  pairEl(101, 437, 7.5, 13), // feet
];

// --- muscles ----------------------------------------------------------------

// Trapezius: a diamond spanning the neck out to both shoulders.
const TRAPS = d([
  ['M', 110, 60],
  ['C', 95, 64, 84, 74, 78, 88],
  ['C', 92, 101, 104, 113, 110, 125],
  ['C', 116, 113, 128, 101, 142, 88],
  ['C', 136, 74, 125, 64, 110, 60],
  ['Z'],
]);

export const BACK_MUSCLES: MusclePath[] = [
  // --- back ---
  { muscle: 'traps', d: TRAPS },
  {
    muscle: 'rhomboids',
    d: d([
      ['M', 110, 107],
      ['C', 100, 111, 94, 121, 94, 133],
      ['C', 100, 141, 106, 145, 110, 147],
      ['C', 114, 145, 120, 141, 126, 133],
      ['C', 126, 121, 120, 111, 110, 107],
      ['Z'],
    ]),
  },
  {
    muscle: 'lats',
    d: mirrorD([
      ['M', 89, 114],
      ['C', 84, 130, 86, 150, 92, 165],
      ['C', 99, 159, 103, 146, 103, 131],
      ['C', 103, 123, 100, 116, 96, 112],
      ['C', 93, 111, 91, 112, 89, 114],
      ['Z'],
    ]),
  },
  {
    muscle: 'lower_back',
    d: d([
      ['M', 100, 166],
      ['C', 97, 174, 98, 183, 101, 189],
      ['C', 105, 192, 115, 192, 119, 189],
      ['C', 122, 183, 123, 174, 120, 166],
      ['C', 114, 163, 106, 163, 100, 166],
      ['Z'],
    ]),
  },
  // --- arms ---
  {
    muscle: 'triceps',
    d: mirrorD([
      ['M', 87, 98],
      ['C', 80, 107, 76, 121, 74, 135],
      ['C', 73, 143, 75, 151, 79, 153],
      ['C', 84, 150, 86, 141, 87, 131],
      ['C', 88, 119, 88, 107, 87, 98],
      ['Z'],
    ]),
  },
  {
    muscle: 'forearms',
    d: mirrorD([
      ['M', 73, 158],
      ['C', 67, 170, 63, 186, 61, 202],
      ['C', 60, 212, 61, 222, 65, 229],
      ['C', 70, 225, 72, 213, 73, 201],
      ['C', 74, 187, 74, 171, 73, 158],
      ['Z'],
    ]),
  },
  // --- glutes ---
  {
    muscle: 'gluteus_maximus',
    d: mirrorD([
      ['M', 108, 212],
      ['C', 100, 212, 94, 218, 92, 226],
      ['C', 90, 236, 92, 247, 97, 253],
      ['C', 104, 255, 110, 249, 112, 239],
      ['C', 113, 229, 112, 218, 108, 212],
      ['Z'],
    ]),
  },
  {
    muscle: 'gluteus_medius',
    d: mirrorD([
      ['M', 104, 195],
      ['C', 98, 195, 93, 199, 92, 205],
      ['C', 91, 211, 94, 216, 98, 216],
      ['C', 102, 214, 105, 210, 105, 204],
      ['C', 105, 200, 105, 196, 104, 195],
      ['Z'],
    ]),
  },
  // --- legs ---
  {
    muscle: 'hamstrings',
    d: mirrorD([
      ['M', 98, 232],
      ['C', 92, 248, 89, 266, 88, 284],
      ['C', 87, 300, 88, 312, 90, 320],
      ['C', 97, 322, 103, 318, 105, 308],
      ['C', 107, 292, 107, 272, 106, 254],
      ['C', 105, 242, 102, 234, 98, 232],
      ['Z'],
    ]),
  },
  {
    muscle: 'calves',
    d: mirrorD([
      ['M', 98, 336],
      ['C', 94, 352, 93, 370, 94, 388],
      ['C', 94, 400, 96, 410, 99, 417],
      ['C', 103, 413, 105, 401, 106, 388],
      ['C', 107, 370, 106, 352, 104, 337],
      ['C', 102, 335, 100, 335, 98, 336],
      ['Z'],
    ]),
  },
  // --- shoulder ---
  {
    muscle: 'deltoid_rear',
    d: mirrorD([
      ['M', 95, 76],
      ['C', 86, 78, 81, 86, 81, 96],
      ['C', 84, 104, 90, 108, 96, 106],
      ['C', 98, 96, 97, 84, 95, 76],
      ['Z'],
    ]),
  },
  {
    muscle: 'deltoid_side',
    d: mirrorD([
      ['M', 84, 77],
      ['C', 77, 79, 71, 87, 71, 97],
      ['C', 73, 104, 79, 107, 83, 105],
      ['C', 85, 97, 85, 86, 84, 77],
      ['Z'],
    ]),
  },
];
