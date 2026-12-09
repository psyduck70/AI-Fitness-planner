// ---------------------------------------------------------------------------
// useMuscleSelection — all of the selection rules in one place.
//
// Controlled hook: the owner holds the `value` (array of selected groups) and
// receives changes through `onChange`. Full Body is *derived*: it is active
// whenever all 7 real groups are selected, and is never stored in the value.
// ---------------------------------------------------------------------------

import { useCallback, useMemo, useRef } from 'react';
import type { MuscleGroup, MuscleId } from '../types';
import { FULL_BODY, MUSCLE_GROUP_VALUES, isFullBody, musclesForGroups } from '../data/anatomy';

export interface UseMuscleSelection {
  /** Normalised, deduped selection in canonical order. */
  selectedGroups: MuscleGroup[];
  /** True when all 7 real groups are selected. */
  fullBodyActive: boolean;
  /** Derived muscle set to highlight on both anatomy views. */
  highlightedMuscles: Set<MuscleId>;
  /** Whether a button should read as "on". Handles the derived Full Body case. */
  isGroupActive: (group: MuscleGroup) => boolean;
  /** Toggle a group (or the derived Full Body pill). */
  toggleGroup: (group: MuscleGroup) => void;
}

/** Keep only real groups, dedupe, and return them in canonical order. */
function normalize(groups: Iterable<MuscleGroup>): MuscleGroup[] {
  const set = new Set(groups);
  return MUSCLE_GROUP_VALUES.filter((g) => set.has(g));
}

export function useMuscleSelection(
  value: MuscleGroup[],
  onChange: (next: MuscleGroup[]) => void,
): UseMuscleSelection {
  // Selection to restore when Full Body is switched back off.
  const previousSelection = useRef<MuscleGroup[] | null>(null);

  const selectedGroups = useMemo(() => normalize(value), [value]);
  const fullBodyActive = isFullBody(selectedGroups);
  const highlightedMuscles = useMemo(() => musclesForGroups(selectedGroups), [selectedGroups]);

  const isGroupActive = useCallback(
    (group: MuscleGroup) => (group === FULL_BODY ? fullBodyActive : selectedGroups.includes(group)),
    [fullBodyActive, selectedGroups],
  );

  const toggleGroup = useCallback(
    (group: MuscleGroup) => {
      const current = new Set(selectedGroups);
      const allSelected = MUSCLE_GROUP_VALUES.every((g) => current.has(g));

      // --- the derived Full Body pill ---
      if (group === FULL_BODY) {
        if (allSelected) {
          // Full Body off -> restore the previous selection, or clear if none.
          const restored = previousSelection.current ?? [];
          previousSelection.current = null;
          onChange(normalize(restored));
        } else {
          // Full Body on -> remember current, then select all 7.
          previousSelection.current = normalize(selectedGroups);
          onChange([...MUSCLE_GROUP_VALUES]);
        }
        return;
      }

      // --- a single group while Full Body is active ---
      if (allSelected) {
        // Deselect only this group; Full Body turns off and the memory is dropped.
        previousSelection.current = null;
        onChange(MUSCLE_GROUP_VALUES.filter((g) => g !== group));
        return;
      }

      // --- normal toggle ---
      if (current.has(group)) current.delete(group);
      else current.add(group);
      onChange(normalize(current));
    },
    [onChange, selectedGroups],
  );

  return { selectedGroups, fullBodyActive, highlightedMuscles, isGroupActive, toggleGroup };
}
