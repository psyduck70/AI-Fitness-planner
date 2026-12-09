// ---------------------------------------------------------------------------
// Page 5 — AI Exercise Finder
// Natural-language & interactive-anatomy exercise discovery powered by
// FitPlanner AI (/api/exercises/find) with direct View Exercise + Add to Plan.
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { findExercisesWithAI } from '../api/client';
import { useApp } from '../context/AppContext';
import { EXERCISES, EXERCISE_MAP } from '../data/exercises';
import { GROUP_LABELS, MUSCLE_LABELS } from '../data/anatomy';
import { getExerciseMedia } from '../data/exerciseMedia';
import { CATEGORIES, DAYS, DIFFICULTIES, EQUIPMENT, labelOf } from '../data/meta';
import type {
  Category,
  DayOfWeek,
  Difficulty,
  Equipment,
  Exercise,
  ExerciseRecommendation,
  MuscleGroup,
} from '../types';
import { ExerciseMuscleMap } from '../components/ExerciseMuscleMap';
import { MuscleSelector } from '../components/MuscleSelector';
import {
  CategoryIcon,
  CompassIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  TargetIcon,
} from '../components/Icons';
import { Button, Card, Chip, EmptyState, Field, Modal, Select } from '../components/ui';

const ALL = 'All' as const;

const PROMPT_SUGGESTIONS = [
  'Upper body strength with dumbbells',
  'Low-impact core stability at home',
  'Beginner glutes and legs routine',
  'Quick mobility stretch after sitting',
];

function localSmartSearch(params: {
  query: string;
  muscleGroup: MuscleGroup | typeof ALL;
  equipment: Equipment | typeof ALL;
  difficulty: Difficulty | typeof ALL;
  category: Category | typeof ALL;
}): { summary: string; recommendations: ExerciseRecommendation[] } {
  const q = params.query.trim().toLowerCase();
  const matched = EXERCISES.filter((ex) => {
    if (params.category !== ALL && ex.category !== params.category) return false;
    if (params.difficulty !== ALL && ex.difficulty !== params.difficulty) return false;
    if (params.equipment !== ALL && ex.equipment !== params.equipment) return false;
    if (q) {
      const hay = `${ex.name} ${ex.category} ${ex.instructions} ${(ex.primaryMuscles ?? []).join(' ')}`.toLowerCase();
      if (!q.split(/\s+/).some((t) => hay.includes(t))) return false;
    }
    return true;
  }).slice(0, 6);

  const list = matched.length > 0 ? matched : EXERCISES.slice(0, 6);
  return {
    summary: `Found ${list.length} exercises matching your studio selection.`,
    recommendations: list.map((ex) => ({
      exerciseId: ex.id,
      matchReason: `Primary focus on ${(ex.primaryMuscles ?? []).map((m) => MUSCLE_LABELS[m] || m).join(', ') || ex.category}.`,
      suggestedSetsReps: ex.recommendation,
      coachTip: 'Maintain steady breathing and controlled tempo through the full range of motion.',
    })),
  };
}

export function AiExerciseFinder() {
  const { preferences, addExerciseToPlan, setChatbotOpen } = useApp();

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category | typeof ALL>(ALL);
  const [equipment, setEquipment] = useState<Equipment | typeof ALL>(ALL);
  const [difficulty, setDifficulty] = useState<Difficulty | typeof ALL>(ALL);
  const [selectedGroups, setSelectedGroups] = useState<MuscleGroup[]>([]);
  const [showAnatomy, setShowAnatomy] = useState(false);

  const [loading, setLoading] = useState(false);
  const [summary, setSummary] = useState(
    'Describe your training focus or filter by muscle group, equipment, and difficulty.',
  );
  const [mode, setMode] = useState<'ai' | 'smart-match'>('ai');
  const [recommendations, setRecommendations] = useState<ExerciseRecommendation[]>([]);

  const [details, setDetails] = useState<Exercise | null>(null);
  const [addTarget, setAddTarget] = useState<Exercise | null>(null);
  const [chosenDay, setChosenDay] = useState<DayOfWeek>(preferences.days[0] ?? 'Mon');

  const activeMuscleGroup: MuscleGroup | typeof ALL =
    selectedGroups.length > 0 ? selectedGroups[selectedGroups.length - 1] : ALL;

  const runSearch = useCallback(
    async (overrideQuery?: string) => {
      const effectiveQuery = overrideQuery !== undefined ? overrideQuery : query;
      setLoading(true);
      try {
        const res = await findExercisesWithAI({
          query: effectiveQuery,
          muscleGroup: activeMuscleGroup,
          equipment,
          difficulty,
          category,
        });
        setSummary(res.summary);
        setMode(res.mode);
        setRecommendations(res.recommendations);
      } catch {
        const fallback = localSmartSearch({
          query: effectiveQuery,
          muscleGroup: activeMuscleGroup,
          equipment,
          difficulty,
          category,
        });
        setSummary(fallback.summary);
        setMode('smart-match');
        setRecommendations(fallback.recommendations);
      } finally {
        setLoading(false);
      }
    },
    [activeMuscleGroup, category, difficulty, equipment, query],
  );

  // Run initial studio recommendations on first load.
  useEffect(() => {
    void runSearch('');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    void runSearch();
  }

  function handleSuggestion(prompt: string) {
    setQuery(prompt);
    void runSearch(prompt);
  }

  function confirmAdd() {
    if (!addTarget) return;
    addExerciseToPlan(chosenDay, addTarget);
    setAddTarget(null);
  }

  return (
    <div className="page">
      {/* --------------------------- Search & AI Controls --------------------------- */}
      <Card className="finder-panel">
        <form className="finder-form" onSubmit={handleSubmit}>
          <div className="finder-input-row">
            <div className="search-wrap finder-search-wrap">
              <span className="search-icon" aria-hidden="true">
                <SparklesIcon size={16} />
              </span>
              <input
                type="text"
                className="input search-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Ask AI: e.g. 'gentle lower back stretch' or 'dumbbell upper body'…"
                aria-label="Describe exercises you want to find"
              />
            </div>
            <Button type="submit" variant="primary" disabled={loading} icon={<SearchIcon size={15} />}>
              {loading ? 'Finding…' : 'Find exercises'}
            </Button>
          </div>

          <div className="finder-filters-row">
            <div className="chip-row">
              <Chip active={category === ALL} onClick={() => setCategory(ALL)}>
                All types
              </Chip>
              {CATEGORIES.map((c) => (
                <Chip
                  key={c}
                  active={category === c}
                  onClick={() => setCategory(c)}
                  icon={<CategoryIcon category={c} size={14} />}
                >
                  {c}
                </Chip>
              ))}
            </div>

            <div className="finder-selects">
              <Select
                value={equipment}
                onChange={(v) => setEquipment(v as Equipment | typeof ALL)}
                options={[
                  { value: ALL, label: 'Any equipment' },
                  ...EQUIPMENT.map((e) => ({ value: e.value, label: e.label })),
                ]}
              />
              <Select
                value={difficulty}
                onChange={(v) => setDifficulty(v as Difficulty | typeof ALL)}
                options={[
                  { value: ALL, label: 'Any level' },
                  ...DIFFICULTIES.map((d) => ({ value: d, label: d })),
                ]}
              />
              <Button
                variant={showAnatomy ? 'primary' : 'secondary'}
                size="sm"
                icon={<TargetIcon size={14} />}
                onClick={() => setShowAnatomy((v) => !v)}
              >
                {showAnatomy
                  ? 'Hide anatomy map'
                  : selectedGroups.length > 0
                    ? `Muscle: ${GROUP_LABELS[selectedGroups[selectedGroups.length - 1]]}`
                    : 'Target by muscle'}
              </Button>
            </div>
          </div>

          <div className="finder-prompts">
            <span className="finder-prompts-label">Try:</span>
            <div className="chip-row">
              {PROMPT_SUGGESTIONS.map((prompt) => (
                <Chip key={prompt} active={query === prompt} onClick={() => handleSuggestion(prompt)}>
                  {prompt}
                </Chip>
              ))}
            </div>
          </div>
        </form>

        {showAnatomy && (
          <div className="finder-anatomy-drawer">
            <div className="finder-anatomy-head">
              <div>
                <h2 className="section-title">Select muscle focus</h2>
                <p className="section-subtitle">
                  Tap a muscle group on the body or buttons below, then run Find exercises.
                </p>
              </div>
              {selectedGroups.length > 0 && (
                <Button variant="ghost" size="sm" onClick={() => setSelectedGroups([])}>
                  Clear muscle selection
                </Button>
              )}
            </div>
            <MuscleSelector
              value={selectedGroups}
              onChange={(next) => {
                // Keep most recently chosen group when narrowing finder results
                setSelectedGroups(next.slice(-1));
              }}
            />
          </div>
        )}
      </Card>

      {/* ------------------------------ AI Summary Bar ------------------------------ */}
      <div className="finder-summary-bar">
        <div className="finder-summary-icon" aria-hidden="true">
          <SparklesIcon size={17} />
        </div>
        <div className="finder-summary-copy">
          <div className="finder-summary-kicker">
            <span>{mode === 'ai' ? 'FitPlanner AI Match' : 'Studio Match'}</span>
            <span aria-hidden="true">·</span>
            <span>{recommendations.length} recommendations</span>
          </div>
          <p className="finder-summary-text">{summary}</p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          icon={<CompassIcon size={14} />}
          onClick={() => setChatbotOpen(true)}
        >
          Ask follow-up in AI Chat
        </Button>
      </div>

      {/* --------------------------- Recommendation Cards --------------------------- */}
      {loading && recommendations.length === 0 ? (
        <div className="finder-grid">
          {[1, 2, 3].map((n) => (
            <div key={n} className="finder-skeleton" />
          ))}
        </div>
      ) : recommendations.length === 0 ? (
        <EmptyState
          icon={<CompassIcon size={28} />}
          title="No recommendations yet"
          message="Enter a training goal, choose equipment, or tap a muscle group above to discover tailored movements."
          action={
            <Button variant="primary" onClick={() => void runSearch('')}>
              Show studio picks
            </Button>
          }
        />
      ) : (
        <div className="finder-grid">
          {recommendations.map((rec) => {
            const exercise = EXERCISE_MAP[rec.exerciseId];
            if (!exercise) return null;
            const media = getExerciseMedia(exercise);
            const primaryList = (exercise.primaryMuscles ?? [])
              .map((m) => MUSCLE_LABELS[m] || m)
              .join(', ');

            return (
              <article key={exercise.id} className="finder-card">
                <div
                  className="exercise-media"
                  onClick={() => setDetails(exercise)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setDetails(exercise);
                    }
                  }}
                >
                  <img
                    src={media.src}
                    alt={media.alt}
                    className="exercise-media-img"
                    loading="lazy"
                    referrerPolicy="no-referrer"
                  />
                  <span className="exercise-media-cat">
                    <SparklesIcon size={13} />
                    <span>AI Recommended</span>
                  </span>
                </div>

                <div className="finder-card-body">
                  <div className="exercise-kicker">
                    <span>{exercise.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{exercise.difficulty}</span>
                    <span aria-hidden="true">·</span>
                    <span>{labelOf(EQUIPMENT, exercise.equipment)}</span>
                  </div>

                  <h3 className="exercise-name">{exercise.name}</h3>
                  <p className="finder-match-reason">{rec.matchReason}</p>

                  <div className="finder-coach-box">
                    <div className="finder-coach-row">
                      <span className="fact-key">Suggested volume</span>
                      <strong className="fact-val">{rec.suggestedSetsReps}</strong>
                    </div>
                    <div className="finder-coach-row">
                      <span className="fact-key">Muscles</span>
                      <span className="fact-val">{primaryList || exercise.category}</span>
                    </div>
                    <p className="finder-coach-tip">{rec.coachTip}</p>
                  </div>

                  <div className="exercise-card-actions">
                    <Button variant="secondary" size="sm" onClick={() => setDetails(exercise)}>
                      View Exercise
                    </Button>
                    <Button
                      variant="primary"
                      size="sm"
                      icon={<PlusIcon size={14} />}
                      onClick={() => setAddTarget(exercise)}
                    >
                      Add to plan
                    </Button>
                  </div>
                </div>
              </article>
            );
          })}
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
