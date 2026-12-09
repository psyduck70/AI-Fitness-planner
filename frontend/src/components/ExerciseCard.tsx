// ---------------------------------------------------------------------------
// Reusable exercise card used on the Exercise Library page (and the
// "add exercise" picker inside My Plan).
// ---------------------------------------------------------------------------

import type { Exercise } from '../types';
import { CATEGORY_ICON, EQUIPMENT } from '../data/meta';
import { Badge, Button } from './ui';

const DIFFICULTY_TONE: Record<Exercise['difficulty'], 'green' | 'amber' | 'red'> = {
  Beginner: 'green',
  Intermediate: 'amber',
  Advanced: 'red',
};

function equipmentLabel(exercise: Exercise): string {
  const primary = EQUIPMENT.find((e) => e.value === exercise.equipment)?.label ?? 'No Equipment';
  return primary;
}

export function ExerciseCard({
  exercise,
  onAdd,
  onDetails,
  compact,
}: {
  exercise: Exercise;
  onAdd?: (exercise: Exercise) => void;
  onDetails?: (exercise: Exercise) => void;
  compact?: boolean;
}) {
  return (
    <article className={`exercise-card${compact ? ' exercise-card-compact' : ''}`}>
      <div className="exercise-card-top">
        <div className={`category-icon cat-${exercise.category.toLowerCase()}`}>
          {CATEGORY_ICON[exercise.category]}
        </div>
        <div className="exercise-heading">
          <h3 className="exercise-name">{exercise.name}</h3>
          <div className="exercise-meta">
            <Badge tone="blue">{exercise.category}</Badge>
            <Badge tone={DIFFICULTY_TONE[exercise.difficulty]}>{exercise.difficulty}</Badge>
          </div>
        </div>
      </div>

      <p className="exercise-instructions">{exercise.instructions}</p>

      <ul className="exercise-facts">
        <li>
          <span className="fact-key">Equipment</span>
          <span className="fact-val">{equipmentLabel(exercise)}</span>
        </li>
        <li>
          <span className="fact-key">Recommended</span>
          <span className="fact-val">{exercise.recommendation}</span>
        </li>
      </ul>

      {(onAdd || onDetails) && (
        <div className="exercise-card-actions">
          {onDetails && (
            <Button variant="ghost" size="sm" onClick={() => onDetails(exercise)}>
              Details
            </Button>
          )}
          {onAdd && (
            <Button variant="primary" size="sm" onClick={() => onAdd(exercise)} icon="＋">
              Add to plan
            </Button>
          )}
        </div>
      )}
    </article>
  );
}
