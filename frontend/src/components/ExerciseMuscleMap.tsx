// ---------------------------------------------------------------------------
// ExerciseMuscleMap — read-only anatomy view for an exercise.
//
// Primary muscles are painted bright, secondary muscles dimmer. No buttons.
// ---------------------------------------------------------------------------

import type { MuscleId } from '../types';
import { AnatomyViewer } from './AnatomyViewer';

export interface ExerciseMuscleMapProps {
  primaryMuscles: MuscleId[];
  secondaryMuscles?: MuscleId[];
  className?: string;
}

export function ExerciseMuscleMap({
  primaryMuscles,
  secondaryMuscles = [],
  className = '',
}: ExerciseMuscleMapProps) {
  const secondary = new Set(secondaryMuscles);
  const highlighted = new Set<MuscleId>(primaryMuscles);

  return (
    <div className={`exercise-muscle-map ${className}`.trim()}>
      <AnatomyViewer highlightedMuscles={highlighted} secondaryMuscles={secondary} />
    </div>
  );
}
