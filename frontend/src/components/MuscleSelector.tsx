// ---------------------------------------------------------------------------
// MuscleSelector — the 8 focus-area pills plus the interactive anatomy map.
//
// Controlled component: it owns no selection state, it just renders `value`
// and calls `onChange`. All rules live in useMuscleSelection.
// ---------------------------------------------------------------------------

import type { MuscleGroup, MuscleId } from '../types';
import { useMuscleSelection } from '../hooks/useMuscleSelection';
import { GROUP_FOR_MUSCLE, GROUP_LABELS, MUSCLE_GROUP_OPTIONS } from '../data/anatomy';
import { AnatomyViewer } from './AnatomyViewer';

export interface MuscleSelectorProps {
  value: MuscleGroup[];
  onChange: (next: MuscleGroup[]) => void;
}

export function MuscleSelector({ value, onChange }: MuscleSelectorProps) {
  const { selectedGroups, highlightedMuscles, isGroupActive, toggleGroup } = useMuscleSelection(
    value,
    onChange,
  );

  const summary =
    selectedGroups.length === 0
      ? 'No focus areas selected'
      : `Selected focus areas: ${selectedGroups.map((g) => GROUP_LABELS[g]).join(', ')}`;

  return (
    <div className="muscle-selector">
      <div className="muscle-buttons" role="group" aria-label="Muscle groups">
        {MUSCLE_GROUP_OPTIONS.map((option) => {
          const active = isGroupActive(option.value);
          return (
            <button
              key={option.value}
              type="button"
              className={`muscle-btn${active ? ' muscle-btn-active' : ''}`}
              aria-pressed={active}
              onClick={() => toggleGroup(option.value)}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      <AnatomyViewer
        highlightedMuscles={highlightedMuscles}
        onMuscleClick={(muscle: MuscleId) => toggleGroup(GROUP_FOR_MUSCLE[muscle])}
      />

      <p className="muscle-live" aria-live="polite">
        {summary}
      </p>
    </div>
  );
}
