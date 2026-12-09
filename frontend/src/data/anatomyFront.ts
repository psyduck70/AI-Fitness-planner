// ---------------------------------------------------------------------------
// Front anatomy artwork (original, hand-authored vectors).
//
// Pure data: a faint body base layer plus one <path> worth of `d` per muscle.
// Swapping the art later only means replacing this file — no logic depends on
// the exact geometry, only on the muscle IDs.
//
// The figure is authored on the left half and mirrored across the centre line
// (x = 110) so both sides stay perfectly symmetrical. Only absolute path
// commands (M/L/C/Z) are used, which keeps the mirroring exact.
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

// --- body base silhouette ---------------------------------------------------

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
export const FRONT_BASE: string[] = [
  HEAD, // head
  NECK, // neck / trapezius slope
  TORSO, // chest → waist → hips
  mirrorD(ARM), // both arms
  pairEl(61, 241, 6.5, 9), // hands
  mirrorD(LEG), // both legs
  pairEl(101, 437, 7.5, 13), // feet
];

// --- muscles ----------------------------------------------------------------

// rectus_abdominis is drawn as a six-pack grid (three rows x two columns) so
// the separation between the muscle bellies stays visible.
const block = (x: number, y: number, w: number, h: number) =>
  `M ${x} ${y} h ${w} a 2 2 0 0 1 2 2 v ${h - 4} a 2 2 0 0 1 -2 2 h ${-w} a 2 2 0 0 1 -2 -2 v ${-(h - 4)} a 2 2 0 0 1 2 -2 Z`;

const abRow = (y: number, h: number) => `${block(96, y, 11, h)} ${block(113, y, 11, h)}`;

export const FRONT_MUSCLES: MusclePath[] = [
  // --- chest ---
  {
    muscle: 'pectorals',
    d: mirrorD([
      ['M', 108, 86],
      ['C', 96, 83, 86, 87, 82, 95],
      ['C', 79, 103, 82, 112, 90, 114],
      ['C', 98, 117, 106, 113, 108, 106],
      ['C', 109, 100, 109, 92, 108, 86],
      ['Z'],
    ]),
  },
  // --- abs ---
  { muscle: 'rectus_abdominis', d: `${abRow(122, 22)} ${abRow(148, 22)} ${abRow(174, 20)}` },
  {
    muscle: 'obliques',
    d: mirrorD([
      ['M', 93, 116],
      ['C', 86, 123, 83, 136, 84, 150],
      ['C', 85, 164, 87, 176, 90, 186],
      ['C', 96, 181, 99, 170, 99, 157],
      ['C', 99, 143, 97, 127, 93, 116],
      ['Z'],
    ]),
  },
  // --- arms ---
  {
    muscle: 'biceps',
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
  // --- legs ---
  {
    muscle: 'quadriceps',
    d: mirrorD([
      ['M', 97, 228],
      ['C', 91, 244, 88, 262, 87, 280],
      ['C', 86, 296, 87, 308, 89, 318],
      ['C', 96, 321, 102, 317, 104, 307],
      ['C', 105, 291, 106, 272, 105, 254],
      ['C', 104, 242, 101, 232, 97, 228],
      ['Z'],
    ]),
  },
  {
    muscle: 'adductors',
    d: mirrorD([
      ['M', 108, 230],
      ['C', 104, 246, 102, 264, 102, 282],
      ['C', 102, 292, 104, 300, 108, 304],
      ['C', 112, 300, 114, 290, 115, 278],
      ['C', 116, 262, 115, 246, 112, 232],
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
    muscle: 'deltoid_front',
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
