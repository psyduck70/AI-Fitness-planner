// ---------------------------------------------------------------------------
// Exercise mode — the read-only muscle map driven by exercise seed data.
// ---------------------------------------------------------------------------

import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ExerciseMuscleMap } from './ExerciseMuscleMap';
import { EXERCISE_MAP } from '../data/exercises';

/** All non-idle ("lit") muscles for a view, primary + secondary, sorted. */
function litNonIdle(view: 'front' | 'back'): string[] {
  return Array.from(
    document.querySelectorAll<SVGPathElement>(
      `path.muscle[data-view="${view}"]:not([data-state="idle"])`,
    ),
  )
    .map((p) => p.getAttribute('data-muscle') ?? '')
    .sort();
}

function stateOf(view: 'front' | 'back', muscle: string): string | null {
  const path = document.querySelector<SVGPathElement>(
    `path.muscle[data-view="${view}"][data-muscle="${muscle}"]`,
  );
  return path?.getAttribute('data-state') ?? null;
}

function renderExercise(id: string) {
  const exercise = EXERCISE_MAP[id];
  if (!exercise) throw new Error(`Missing seed exercise: ${id}`);
  return render(
    <ExerciseMuscleMap
      primaryMuscles={exercise.primaryMuscles ?? []}
      secondaryMuscles={exercise.secondaryMuscles}
    />,
  );
}

describe('ExerciseMuscleMap', () => {
  it('Bench Press lights pectorals, triceps and front deltoid', () => {
    renderExercise('ex-bench-press');

    const all = [...litNonIdle('front'), ...litNonIdle('back')].sort();
    expect(all).toEqual(['deltoid_front', 'pectorals', 'triceps']);

    // Primary on the front, secondary dimmer.
    expect(stateOf('front', 'pectorals')).toBe('active');
    expect(stateOf('front', 'deltoid_front')).toBe('secondary');
    expect(stateOf('back', 'triceps')).toBe('secondary');
  });

  it('Squat lights quadriceps, gluteus maximus and hamstrings', () => {
    renderExercise('ex-barbell-squat');

    expect(litNonIdle('front')).toEqual(['quadriceps']);
    expect(litNonIdle('back')).toEqual(['gluteus_maximus', 'hamstrings']);
    expect(stateOf('front', 'quadriceps')).toBe('active');
    expect(stateOf('back', 'gluteus_maximus')).toBe('active');
    expect(stateOf('back', 'hamstrings')).toBe('secondary');
  });

  it('renders no group buttons', () => {
    renderExercise('ex-bench-press');

    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.queryByRole('group', { name: 'Muscle groups' })).toBeNull();
  });
});
