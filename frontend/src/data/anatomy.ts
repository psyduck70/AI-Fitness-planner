// ---------------------------------------------------------------------------
// Anatomy — single source of truth for muscle selection.
//
// Everything that maps groups <-> muscles and muscles <-> SVG views lives here
// so the selection logic, the buttons and the artwork never disagree.
// ---------------------------------------------------------------------------

import type { MuscleGroup, MuscleId } from '../types';

/** The derived "select everything" group. Never stored as a real selection. */
export const FULL_BODY: MuscleGroup = 'full_body';

/** The 7 real, individually selectable groups (everything except Full Body). */
export const MUSCLE_GROUP_VALUES: MuscleGroup[] = [
  'abs',
  'arms',
  'back',
  'chest',
  'glutes',
  'legs',
  'shoulder',
];

/** Display metadata for the 8 selector buttons, in the reference order. */
export const MUSCLE_GROUP_OPTIONS: { value: MuscleGroup; label: string }[] = [
  { value: 'abs', label: 'Abs' },
  { value: 'arms', label: 'Arms' },
  { value: 'back', label: 'Back' },
  { value: 'chest', label: 'Chest' },
  { value: 'glutes', label: 'Glutes' },
  { value: 'legs', label: 'Legs' },
  { value: 'shoulder', label: 'Shoulder' },
  { value: FULL_BODY, label: 'Full Body' },
];

/** group -> the muscles it highlights. */
export const GROUP_MUSCLES: Record<MuscleGroup, MuscleId[]> = {
  abs: ['rectus_abdominis', 'obliques'],
  arms: ['biceps', 'triceps', 'forearms'],
  back: ['traps', 'rhomboids', 'lats', 'lower_back'],
  chest: ['pectorals'],
  glutes: ['gluteus_maximus', 'gluteus_medius'],
  legs: ['quadriceps', 'adductors', 'hamstrings', 'calves'],
  shoulder: ['deltoid_front', 'deltoid_side', 'deltoid_rear'],
  full_body: [
    // Deterministic union of every group above.
    'rectus_abdominis',
    'obliques',
    'biceps',
    'triceps',
    'forearms',
    'traps',
    'rhomboids',
    'lats',
    'lower_back',
    'pectorals',
    'gluteus_maximus',
    'gluteus_medius',
    'quadriceps',
    'adductors',
    'hamstrings',
    'calves',
    'deltoid_front',
    'deltoid_side',
    'deltoid_rear',
  ],
};

/** Every logical muscle, in a stable order. */
export const ALL_MUSCLES: MuscleId[] = GROUP_MUSCLES.full_body;

/** Human-readable muscle names (used for accessible labels). */
export const MUSCLE_LABELS: Record<MuscleId, string> = {
  pectorals: 'Pectorals',
  rectus_abdominis: 'Rectus abdominis',
  obliques: 'Obliques',
  biceps: 'Biceps',
  quadriceps: 'Quadriceps',
  adductors: 'Adductors',
  deltoid_front: 'Front deltoid',
  traps: 'Traps',
  rhomboids: 'Rhomboids',
  lats: 'Lats',
  lower_back: 'Lower back',
  triceps: 'Triceps',
  gluteus_maximus: 'Gluteus maximus',
  gluteus_medius: 'Gluteus medius',
  hamstrings: 'Hamstrings',
  deltoid_rear: 'Rear deltoid',
  deltoid_side: 'Side deltoid',
  forearms: 'Forearms',
  calves: 'Calves',
};

/** Human-readable group names. */
export const GROUP_LABELS: Record<MuscleGroup, string> = Object.fromEntries(
  MUSCLE_GROUP_OPTIONS.map((o) => [o.value, o.label]),
) as Record<MuscleGroup, string>;

/** Which view(s) a muscle has a shape on. */
export const MUSCLE_VIEWS: Record<MuscleId, { front: boolean; back: boolean }> = {
  pectorals: { front: true, back: false },
  rectus_abdominis: { front: true, back: false },
  obliques: { front: true, back: false },
  biceps: { front: true, back: false },
  quadriceps: { front: true, back: false },
  adductors: { front: true, back: false },
  deltoid_front: { front: true, back: false },
  traps: { front: false, back: true },
  rhomboids: { front: false, back: true },
  lats: { front: false, back: true },
  lower_back: { front: false, back: true },
  triceps: { front: false, back: true },
  gluteus_maximus: { front: false, back: true },
  gluteus_medius: { front: false, back: true },
  hamstrings: { front: false, back: true },
  deltoid_rear: { front: false, back: true },
  deltoid_side: { front: true, back: true },
  forearms: { front: true, back: true },
  calves: { front: true, back: true },
};

/** Stable SVG path element id used for a muscle on a given view. */
export const FRONT_PATH_ID = (muscle: MuscleId) => `anatomy-front-${muscle}`;
export const BACK_PATH_ID = (muscle: MuscleId) => `anatomy-back-${muscle}`;

/** muscle ID -> the SVG path IDs that represent it, per view. */
export const MUSCLE_PATHS: Record<MuscleId, { front: string[]; back: string[] }> =
  Object.fromEntries(
    ALL_MUSCLES.map((muscle) => [
      muscle,
      {
        front: MUSCLE_VIEWS[muscle].front ? [FRONT_PATH_ID(muscle)] : [],
        back: MUSCLE_VIEWS[muscle].back ? [BACK_PATH_ID(muscle)] : [],
      },
    ]),
  ) as Record<MuscleId, { front: string[]; back: string[] }>;

/** Reverse lookup: a muscle belongs to exactly one group. */
export const GROUP_FOR_MUSCLE: Record<MuscleId, MuscleGroup> = (() => {
  const map = {} as Record<MuscleId, MuscleGroup>;
  for (const group of MUSCLE_GROUP_VALUES) {
    for (const muscle of GROUP_MUSCLES[group]) map[muscle] = group;
  }
  return map;
})();

/** Derive the highlighted muscle set from a list of selected groups. */
export function musclesForGroups(groups: Iterable<MuscleGroup>): Set<MuscleId> {
  const result = new Set<MuscleId>();
  for (const group of groups) {
    for (const muscle of GROUP_MUSCLES[group] ?? []) result.add(muscle);
  }
  return result;
}

/** True when every real group is selected (i.e. Full Body is active). */
export function isFullBody(groups: Iterable<MuscleGroup>): boolean {
  const set = new Set(groups);
  return MUSCLE_GROUP_VALUES.every((g) => set.has(g));
}
