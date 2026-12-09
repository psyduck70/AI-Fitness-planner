// ---------------------------------------------------------------------------
// Page 1 — My Plan
// Personalized weekly schedule: preferences (goal / days / equipment),
// an auto-generated plan with rest days, and full editing controls.
// ---------------------------------------------------------------------------

import { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import type { DayOfWeek, Exercise, PlanActivity } from '../types';
import { CATEGORY_ICON, DAYS, EQUIPMENT, GOALS, labelOf } from '../data/meta';
import { dayMinutes } from '../logic/planner';
import { DAY_ORDER, currentWeekDates, formatShort } from '../utils/date';
import { AddExerciseModal } from '../components/AddExerciseModal';
import { EditActivityModal } from '../components/EditActivityModal';
import {
  Badge,
  Button,
  Card,
  Chip,
  ProgressBar,
  SectionHeader,
  Stat,
} from '../components/ui';

const MINUTE_OPTIONS = [20, 30, 45, 60, 75];

export function MyPlan() {
  const {
    preferences,
    plan,
    log,
    planSummary,
    generatingPlan,
    setGoal,
    toggleDay,
    toggleEquipment,
    setMinutes,
    regeneratePlan,
    addExerciseToPlan,
    removeActivity,
    updateActivity,
    moveActivity,
    toggleActivityComplete,
  } = useApp();

  const [addTo, setAddTo] = useState<DayOfWeek | null>(null);
  const [editing, setEditing] = useState<{ day: DayOfWeek; activity: PlanActivity } | null>(null);

  const weekDates = useMemo(currentWeekDates, []);

  // ---- weekly overview numbers ----
  const trainingDays = plan.filter((d) => !d.isRest);
  const totalActivities = plan.reduce((s, d) => s + d.activities.length, 0);
  const completedActivities = plan.reduce(
    (s, d) => s + d.activities.filter((a) => a.completed).length,
    0,
  );
  const totalMinutes = plan.reduce((s, d) => s + dayMinutes(d), 0);
  const loggedThisWeek = log.filter((e) => e.completed && weekDates.includes(e.date)).length;

  const restDayCount = plan.length - trainingDays.length;
  const completionPct = totalActivities === 0 ? 0 : (completedActivities / totalActivities) * 100;

  return (
    <div className="page">
      {/* ------------------------------- Overview ------------------------------ */}
      <div className="stat-grid">
        <Stat label="Training days" value={trainingDays.length} hint={`${restDayCount} rest days`} icon="🗓️" tone="green" />
        <Stat label="Planned exercises" value={totalActivities} hint="This week" icon="🏋️" tone="blue" />
        <Stat label="Planned time" value={`${totalMinutes} min`} hint="Across the week" icon="⏱️" tone="violet" />
        <Stat label="Completed" value={`${completedActivities}/${totalActivities}`} hint={`${loggedThisWeek} logged this week`} icon="✅" tone="amber" />
      </div>

      {/* ----------------------------- Preferences ----------------------------- */}
      <Card>
        <SectionHeader
          title="Your preferences"
          subtitle="Pick a goal, your available days and equipment. Regenerate anytime with AI."
          action={
            <Button
              variant="secondary"
              onClick={() => void regeneratePlan()}
              disabled={generatingPlan}
              icon="🔄"
            >
              {generatingPlan ? 'Generating…' : 'Regenerate plan'}
            </Button>
          }
        />

        <div className="pref-block">
          <div className="pref-label">Fitness goal</div>
          <div className="chip-row">
            {GOALS.map((g) => (
              <Chip
                key={g.value}
                icon={g.icon}
                title={g.description}
                active={preferences.goal === g.value}
                onClick={() => setGoal(g.value)}
              >
                {g.label}
              </Chip>
            ))}
          </div>
        </div>

        <div className="pref-block">
          <div className="pref-label">Available days</div>
          <div className="chip-row">
            {DAYS.map((d) => (
              <Chip key={d.value} active={preferences.days.includes(d.value)} onClick={() => toggleDay(d.value)}>
                {d.label}
              </Chip>
            ))}
          </div>
          <p className="pref-hint">
            Days you leave unselected become <strong>rest days</strong> automatically.
          </p>
        </div>

        <div className="pref-block">
          <div className="pref-label">Available equipment</div>
          <div className="chip-row">
            {EQUIPMENT.map((e) => (
              <Chip
                key={e.value}
                icon={e.icon}
                title={e.description}
                active={preferences.equipment.includes(e.value)}
                onClick={() => toggleEquipment(e.value)}
              >
                {e.label}
              </Chip>
            ))}
          </div>
        </div>

        <div className="pref-block">
          <div className="pref-label">Time per session</div>
          <div className="chip-row">
            {MINUTE_OPTIONS.map((m) => (
              <Chip key={m} active={preferences.minutesPerSession === m} onClick={() => setMinutes(m)}>
                {m} min
              </Chip>
            ))}
          </div>
        </div>

        <div className="plan-progress">
          <div className="plan-progress-head">
            <span>Weekly completion</span>
            <span>
              {completedActivities} of {totalActivities} exercises done
            </span>
          </div>
          <ProgressBar value={completionPct} tone="green" />
        </div>
      </Card>

      {/* ------------------------------- Schedule ------------------------------ */}
      <SectionHeader
        title="Weekly schedule"
        subtitle="Tap the circle to mark an exercise complete · use the pencil to edit or reschedule."
      />

      <div className="week-grid">
        {plan.map((day, index) => {
          const iso = weekDates[DAY_ORDER.indexOf(day.day)];
          const minutes = dayMinutes(day);
          const done = day.activities.filter((a) => a.completed).length;

          return (
            <div key={day.day} className={`day-card${day.isRest ? ' day-card-rest' : ''}`}>
              <div className="day-head">
                <div>
                  <div className="day-name">{labelOf(DAYS, day.day)}</div>
                  <div className="day-date">{formatShort(iso)}</div>
                </div>
                {day.isRest ? (
                  <Badge tone="neutral">Rest</Badge>
                ) : (
                  <Badge tone="green">{minutes} min</Badge>
                )}
              </div>

              {day.isRest ? (
                <div className="rest-block">
                  <div className="rest-icon">🧘</div>
                  <div className="rest-title">Rest &amp; Recovery</div>
                  <p className="rest-text">
                    Take it easy today — light stretching or a short walk is fine.
                  </p>
                </div>
              ) : (
                <>
                  <div className="day-focus">
                    {day.label}
                    {day.activities.length > 0 && (
                      <span className="day-done">
                        {done}/{day.activities.length} done
                      </span>
                    )}
                  </div>

                  {day.activities.length === 0 ? (
                    <p className="muted small">No exercises yet — add one below.</p>
                  ) : (
                    <ul className="activity-list">
                      {day.activities.map((a) => (
                        <li key={a.id} className={`activity-row${a.completed ? ' activity-done' : ''}`}>
                          <button
                            className={`check${a.completed ? ' check-on' : ''}`}
                            title={a.completed ? 'Mark as not done' : 'Mark as completed'}
                            onClick={() => toggleActivityComplete(day.day, a.id)}
                          >
                            {a.completed ? '✓' : ''}
                          </button>
                          <div className="activity-main">
                            <div className="activity-name">
                              <span className="activity-cat" title={a.category}>
                                {CATEGORY_ICON[a.category]}
                              </span>
                              {a.name}
                            </div>
                            <div className="activity-meta">
                              {a.reps > 0 ? `${a.sets} × ${a.reps} reps` : a.target} · {a.durationMin} min
                            </div>
                          </div>
                          <div className="activity-actions">
                            <button
                              className="icon-btn"
                              title="Edit or reschedule"
                              onClick={() => setEditing({ day: day.day, activity: a })}
                            >
                              ✏️
                            </button>
                            <button
                              className="icon-btn"
                              title="Remove"
                              onClick={() => removeActivity(day.day, a.id)}
                            >
                              🗑️
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}

              <div className="day-actions">
                <Button variant="ghost" size="sm" icon="＋" onClick={() => setAddTo(day.day)}>
                  Add exercise
                </Button>
                {!day.isRest && day.activities.length > 0 && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      const allDone = day.activities.every((a) => a.completed);
                      // Toggle every activity at once.
                      day.activities.forEach((a) => {
                        if (allDone ? a.completed : !a.completed) {
                          toggleActivityComplete(day.day, a.id);
                        }
                      });
                    }}
                  >
                    {day.activities.every((a) => a.completed) ? 'Unmark all' : 'Mark all done'}
                  </Button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* ------------------------------- AI note ------------------------------- */}
      <Card className="disclaimer">
        <div className="disclaimer-icon">🤖</div>
        <div>
          <h3 className="disclaimer-title">
            {planSummary ? 'Your AI workout strategy' : 'How this plan is generated'}
          </h3>
          {planSummary && <p className="disclaimer-text">{planSummary}</p>}
          <p className="disclaimer-text">
            Your schedule is tailored by AI from your onboarding profile, fitness goal, available
            days, and equipment while preserving rest days. These suggestions are for general
            fitness, not medical advice—consult a qualified healthcare professional if you have a
            health condition or injury.
          </p>
        </div>
      </Card>

      {/* ------------------------------- Modals -------------------------------- */}
      <AddExerciseModal
        open={addTo !== null}
        day={addTo}
        onClose={() => setAddTo(null)}
        onAdd={(day, exercise: Exercise) => addExerciseToPlan(day, exercise)}
      />
      <EditActivityModal
        open={editing !== null}
        day={editing?.day ?? null}
        activity={editing?.activity ?? null}
        onClose={() => setEditing(null)}
        onSave={updateActivity}
        onMove={moveActivity}
        onDelete={removeActivity}
      />
    </div>
  );
}
