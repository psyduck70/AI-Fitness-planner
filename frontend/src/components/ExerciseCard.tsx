// ---------------------------------------------------------------------------
// Reusable exercise card used on the Exercise Library page.
// Features studio photography, muscle targets, equipment, difficulty level,
// and View Exercise + Add to plan actions.
// ---------------------------------------------------------------------------

import { useState } from 'react';
import type { Exercise } from '../types';
import { MUSCLE_LABELS } from '../data/anatomy';
import { EQUIPMENT } from '../data/meta';
import { getExerciseMedia } from '../data/exerciseMedia';
import { Button } from './ui';
import { CategoryIcon, PlusIcon } from './Icons';

function equipmentLabel(exercise: Exercise): string {
  return EQUIPMENT.find((e) => e.value === exercise.equipment)?.label ?? 'No Equipment';
}

function muscleSummary(exercise: Exercise): string {
  const list = exercise.primaryMuscles ?? [];
  if (list.length === 0) return 'Full Body';
  return list.map((m) => MUSCLE_LABELS[m] || m).join(', ');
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
  const [imgFailed, setImgFailed] = useState(false);
  const media = getExerciseMedia(exercise);

  return (
    <article className={`exercise-card${compact ? ' exercise-card-compact' : ''}`}>
      {!compact && (
        <div
          className="exercise-media"
          onClick={onDetails ? () => onDetails(exercise) : undefined}
          role={onDetails ? 'button' : undefined}
          tabIndex={onDetails ? 0 : undefined}
          onKeyDown={
            onDetails
              ? (e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onDetails(exercise);
                  }
                }
              : undefined
          }
        >
          {!imgFailed ? (
            <img
              src={media.src}
              alt={media.alt}
              className="exercise-media-img"
              loading="lazy"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
            />
          ) : (
            <div className="exercise-media-fallback" aria-hidden="true">
              <CategoryIcon category={exercise.category} size={32} />
            </div>
          )}
          <span className="exercise-media-cat">
            <CategoryIcon category={exercise.category} size={13} />
            <span>{exercise.category}</span>
          </span>
        </div>
      )}

      <div className="exercise-card-body">
        <div className="exercise-card-top">
          <div className="exercise-heading">
            <div className="exercise-kicker">
              <span>{exercise.category}</span>
              <span aria-hidden="true">·</span>
              <span className={`diff-text diff-${exercise.difficulty.toLowerCase()}`}>
                {exercise.difficulty}
              </span>
            </div>
            <h3 className="exercise-name">{exercise.name}</h3>
          </div>
        </div>

        <p className="exercise-instructions">{exercise.instructions}</p>

        <dl className="exercise-facts">
          <div className="exercise-fact-row">
            <dt className="fact-key">Muscles</dt>
            <dd className="fact-val">{muscleSummary(exercise)}</dd>
          </div>
          <div className="exercise-fact-row">
            <dt className="fact-key">Equipment</dt>
            <dd className="fact-val">{equipmentLabel(exercise)}</dd>
          </div>
          <div className="exercise-fact-row">
            <dt className="fact-key">Target</dt>
            <dd className="fact-val">{exercise.recommendation}</dd>
          </div>
        </dl>

        {(onAdd || onDetails) && (
          <div className="exercise-card-actions">
            {onDetails && (
              <Button variant="secondary" size="sm" onClick={() => onDetails(exercise)}>
                View Exercise
              </Button>
            )}
            {onAdd && (
              <Button
                variant="primary"
                size="sm"
                onClick={() => onAdd(exercise)}
                icon={<PlusIcon size={14} />}
              >
                Add to plan
              </Button>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
