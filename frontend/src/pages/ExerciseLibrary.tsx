// ---------------------------------------------------------------------------
// Page 2 — Exercise Library
// Browse, search and filter exercises with studio cards, anatomy maps,
// and add-to-plan actions.
// ---------------------------------------------------------------------------

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import type { Category, DayOfWeek, Difficulty, Equipment, Exercise } from '../types';
import { EXERCISES } from '../data/exercises';
import { MUSCLE_LABELS } from '../data/anatomy';
import { getExerciseMedia } from '../data/exerciseMedia';
import { CATEGORIES, DAYS, DIFFICULTIES, EQUIPMENT, labelOf } from '../data/meta';
import { ExerciseCard } from '../components/ExerciseCard';
import { ExerciseMuscleMap } from '../components/ExerciseMuscleMap';
import { CategoryIcon, CompassIcon, SearchIcon } from '../components/Icons';
import { Button, Chip, EmptyState, Field, Modal, Select } from '../components/ui';

const ALL = 'All' as const;

export function ExerciseLibrary() {
  const { preferences, addExerciseToPlan } = useApp();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category | typeof ALL>(ALL);
  const [difficulty, setDifficulty] = useState<Difficulty | typeof ALL>(ALL);
  const [equipment, setEquipment] = useState<Equipment | typeof ALL>(ALL);

  const [addTarget, setAddTarget] = useState<Exercise | null>(null);
  const [details, setDetails] = useState<Exercise | null>(null);
  const [chosenDay, setChosenDay] = useState<DayOfWeek>(preferences.days[0] ?? 'Mon');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return EXERCISES.filter((ex) => {
      const musclesText = [...(ex.primaryMuscles ?? []), ...(ex.secondaryMuscles ?? [])]
        .map((m) => MUSCLE_LABELS[m] || m)
        .join(' ')
        .toLowerCase();
      const matchQuery =
        q === '' ||
        ex.name.toLowerCase().includes(q) ||
        ex.instructions.toLowerCase().includes(q) ||
        ex.category.toLowerCase().includes(q) ||
        musclesText.includes(q);
      const matchCategory = category === ALL || ex.category === category;
      const matchDifficulty = difficulty === ALL || ex.difficulty === difficulty;
      const matchEquipment = equipment === ALL || ex.equipment === equipment;
      return matchQuery && matchCategory && matchDifficulty && matchEquipment;
    });
  }, [query, category, difficulty, equipment]);

  const resetFilters = () => {
    setQuery('');
    setCategory(ALL);
    setDifficulty(ALL);
    setEquipment(ALL);
  };

  const confirmAdd = () => {
    if (!addTarget) return;
    addExerciseToPlan(chosenDay, addTarget);
    setAddTarget(null);
  };

  return (
    <div className="page">
      {/* ------------------------------- Filters ------------------------------- */}
      <div className="filters-card">
        <div className="filters-top">
          <div className="search-wrap">
            <span className="search-icon" aria-hidden="true">
              <SearchIcon size={16} />
            </span>
            <input
              className="input search-input"
              placeholder="Search by exercise, muscle group, or keyword…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="filters-selects">
            <Select
              value={difficulty}
              onChange={(v) => setDifficulty(v as Difficulty | typeof ALL)}
              options={[
                { value: ALL, label: 'All difficulties' },
                ...DIFFICULTIES.map((d) => ({ value: d, label: d })),
              ]}
            />
            <Select
              value={equipment}
              onChange={(v) => setEquipment(v as Equipment | typeof ALL)}
              options={[
                { value: ALL, label: 'All equipment' },
                ...EQUIPMENT.map((e) => ({ value: e.value, label: e.label })),
              ]}
            />
          </div>
        </div>

        <div className="chip-row">
          <Chip active={category === ALL} onClick={() => setCategory(ALL)}>
            All categories
          </Chip>
          {CATEGORIES.map((c) => (
            <Chip
              key={c}
              icon={<CategoryIcon category={c} size={14} />}
              active={category === c}
              onClick={() => setCategory(c)}
            >
              {c}
            </Chip>
          ))}
        </div>

        <div className="filters-footer">
          <span className="muted small">
            Showing <strong>{results.length}</strong> of {EXERCISES.length} exercises
          </span>
          <div className="filters-footer-actions">
            <Link to="/finder" className="btn btn-secondary btn-sm">
              <span className="btn-icon">
                <CompassIcon size={14} />
              </span>
              <span>Try AI Exercise Finder</span>
            </Link>
            <Button variant="ghost" size="sm" onClick={resetFilters}>
              Reset filters
            </Button>
          </div>
        </div>
      </div>

      {/* ------------------------------- Results ------------------------------- */}
      {results.length === 0 ? (
        <EmptyState
          icon={<SearchIcon size={26} />}
          title="No exercises found"
          message="Try a different search term or clear the filters to browse the full studio library."
          action={
            <Button variant="primary" onClick={resetFilters}>
              Reset filters
            </Button>
          }
        />
      ) : (
        <div className="exercise-grid">
          {results.map((ex) => (
            <ExerciseCard key={ex.id} exercise={ex} onAdd={setAddTarget} onDetails={setDetails} />
          ))}
        </div>
      )}

      {/* ------------------------------ Add modal ------------------------------ */}
      <Modal
        open={addTarget !== null}
        title={addTarget ? `Add “${addTarget.name}” to your plan` : ''}
        onClose={() => setAddTarget(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setAddTarget(null)}>
              Cancel
            </Button>
            <Button variant="primary" onClick={confirmAdd}>
              Add to {chosenDay}
            </Button>
          </>
        }
      >
        <Field label="Which day?" hint="Rest days you pick will become training days.">
          <div className="chip-row">
            {DAYS.map((d) => (
              <Chip key={d.value} active={chosenDay === d.value} onClick={() => setChosenDay(d.value)}>
                {d.label}
              </Chip>
            ))}
          </div>
        </Field>
      </Modal>

      {/* ----------------------------- Details modal --------------------------- */}
      <Modal
        open={details !== null}
        title={details?.name ?? ''}
        onClose={() => setDetails(null)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setDetails(null)}>
              Close
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                setAddTarget(details);
                setDetails(null);
              }}
            >
              Add to plan
            </Button>
          </>
        }
      >
        {details && (
          <div className="details">
            <div className="details-hero">
              <img
                src={getExerciseMedia(details).src}
                alt={getExerciseMedia(details).alt}
                className="details-hero-img"
                referrerPolicy="no-referrer"
              />
            </div>
            <div className="details-meta-line">
              <span>{details.category}</span>
              <span aria-hidden="true">·</span>
              <span>{details.difficulty}</span>
              <span aria-hidden="true">·</span>
              <span>{labelOf(EQUIPMENT, details.equipment)}</span>
            </div>
            <p className="details-text">{details.instructions}</p>
            <div className="details-facts">
              <div>
                <span className="fact-key">Recommended</span>
                <span className="fact-val">{details.recommendation}</span>
              </div>
              <div>
                <span className="fact-key">Typical time</span>
                <span className="fact-val">~{details.estimatedMinutes} min</span>
              </div>
              <div>
                <span className="fact-key">Good for</span>
                <span className="fact-val">
                  {details.goals.length === 0
                    ? 'Any goal'
                    : details.goals.map((g) => g.replace('-', ' ')).join(', ')}
                </span>
              </div>
            </div>

            {(details.primaryMuscles?.length ?? 0) > 0 && (
              <div className="details-muscles">
                <div className="details-muscles-head">
                  <span className="fact-key">Muscles worked</span>
                  <div className="anatomy-legend">
                    <span className="legend-item">
                      <span className="legend-swatch legend-primary" /> Primary
                    </span>
                    <span className="legend-item">
                      <span className="legend-swatch legend-secondary" /> Secondary
                    </span>
                  </div>
                </div>
                <ExerciseMuscleMap
                  primaryMuscles={details.primaryMuscles ?? []}
                  secondaryMuscles={details.secondaryMuscles}
                />
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
