// ---------------------------------------------------------------------------
// AnatomyViewer — presentational front + back muscle map.
//
// Both figures render from the same derived highlight set, so they always stay
// in sync. The component holds no state: it only paints muscles and (optionally)
// reports clicks.
// ---------------------------------------------------------------------------

import type { MuscleId } from '../types';
import {
  FRONT_PATH_ID,
  BACK_PATH_ID,
  MUSCLE_LABELS,
} from '../data/anatomy';
import { FRONT_BASE, FRONT_MUSCLES, type MusclePath } from '../data/anatomyFront';
import { BACK_BASE, BACK_MUSCLES } from '../data/anatomyBack';

export interface AnatomyViewerProps {
  /** Muscles to paint in the active (bright) colour. */
  highlightedMuscles: Set<MuscleId>;
  /** Muscles painted dimmer than the primary set (used for exercise secondary). */
  secondaryMuscles?: Set<MuscleId>;
  /** Called with the clicked muscle when interaction is enabled. */
  onMuscleClick?: (muscle: MuscleId) => void;
  /** Enables clicking muscle regions. Defaults to whether onMuscleClick exists. */
  interactiveAnatomy?: boolean;
}

type MuscleState = 'active' | 'secondary' | 'idle';

function stateFor(
  muscle: MuscleId,
  highlighted: Set<MuscleId>,
  secondary: Set<MuscleId> | undefined,
): MuscleState {
  if (highlighted.has(muscle)) return 'active';
  if (secondary?.has(muscle)) return 'secondary';
  return 'idle';
}

function Figure({
  view,
  base,
  muscles,
  highlighted,
  secondary,
  onMuscleClick,
  clickable,
}: {
  view: 'front' | 'back';
  base: string[];
  muscles: MusclePath[];
  highlighted: Set<MuscleId>;
  secondary?: Set<MuscleId>;
  onMuscleClick?: (muscle: MuscleId) => void;
  clickable: boolean;
}) {
  const label =
    view === 'front'
      ? 'Front view of the body showing highlighted muscle groups'
      : 'Back view of the body showing highlighted muscle groups';

  return (
    <figure className="anatomy-figure">
      <svg className="anatomy-svg" viewBox="0 0 220 470" role="img" aria-label={label}>
        <g className="anatomy-base" aria-hidden="true">
          {base.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>
        <g className="anatomy-muscles">
          {muscles.map(({ muscle, d }) => {
            const state = stateFor(muscle, highlighted, secondary);
            const id = view === 'front' ? FRONT_PATH_ID(muscle) : BACK_PATH_ID(muscle);
            return (
              <path
                key={muscle}
                id={id}
                d={d}
                data-muscle={muscle}
                data-view={view}
                data-state={state}
                className={`muscle muscle-${state}`}
                tabIndex={clickable ? 0 : undefined}
                role={clickable ? 'button' : undefined}
                aria-label={clickable ? MUSCLE_LABELS[muscle] : undefined}
                onClick={clickable && onMuscleClick ? () => onMuscleClick(muscle) : undefined}
                onKeyDown={
                  clickable && onMuscleClick
                    ? (e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onMuscleClick(muscle);
                        }
                      }
                    : undefined
                }
              />
            );
          })}
        </g>
      </svg>
      <figcaption className="anatomy-caption">{view === 'front' ? 'Front' : 'Back'}</figcaption>
    </figure>
  );
}

export function AnatomyViewer({
  highlightedMuscles,
  secondaryMuscles,
  onMuscleClick,
  interactiveAnatomy,
}: AnatomyViewerProps) {
  const clickable = (interactiveAnatomy ?? Boolean(onMuscleClick)) && Boolean(onMuscleClick);

  return (
    <div className="anatomy-viewer">
      <Figure
        view="front"
        base={FRONT_BASE}
        muscles={FRONT_MUSCLES}
        highlighted={highlightedMuscles}
        secondary={secondaryMuscles}
        onMuscleClick={onMuscleClick}
        clickable={clickable}
      />
      <Figure
        view="back"
        base={BACK_BASE}
        muscles={BACK_MUSCLES}
        highlighted={highlightedMuscles}
        secondary={secondaryMuscles}
        onMuscleClick={onMuscleClick}
        clickable={clickable}
      />
    </div>
  );
}
