// ---------------------------------------------------------------------------
// Page 1 — My Plan (Dashboard)
// Welcome section, personalized summary, upcoming workout / rest day indicator,
// progress indicators, quick AI Assistant access, preferences & weekly schedule.
// ---------------------------------------------------------------------------

import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useOptionalAuth } from '../context/AuthContext';
import type { DayOfWeek, Exercise, PlanActivity } from '../types';
import { DAYS, EQUIPMENT, GOALS, labelOf } from '../data/meta';
import { dayMinutes } from '../logic/planner';
import { weeklyConsistency } from '../logic/stats';
import { DAY_ORDER, currentWeekDates, formatLong, formatShort, todayISO } from '../utils/date';
import { AddExerciseModal } from '../components/AddExerciseModal';
import { CalorieBurnEstimator } from '../components/CalorieBurnEstimator';
import { EditActivityModal } from '../components/EditActivityModal';
import { RestTimer } from '../components/RestTimer';
import {
  CalendarIcon,
  CategoryIcon,
  CheckCircleIcon,
  CheckIcon,
  ClockIcon,
  CompassIcon,
  DumbbellIcon,
  EditIcon,
  LeafIcon,
  PlusIcon,
  RefreshIcon,
  SparklesIcon,
  SunIcon,
  TrashIcon,
} from '../components/Icons';
import {
  Button,
  Card,
  Chip,
  ProgressBar,
  ProgressRing,
  SectionHeader,
  Stat,
} from '../components/ui';

const MINUTE_OPTIONS = [20, 30, 45, 60, 75];

function getTodayDayOfWeek(): DayOfWeek {
  const jsDay = new Date().getDay(); // 0=Sun, 1=Mon...
  const map: DayOfWeek[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return map[jsDay];
}

export function MyPlan() {
  const auth = useOptionalAuth();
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
    setChatbotOpen,
  } = useApp();

  const [addTo, setAddTo] = useState<DayOfWeek | null>(null);
  const [editing, setEditing] = useState<{ day: DayOfWeek; activity: PlanActivity } | null>(null);

  const weekDates = useMemo(currentWeekDates, []);
  const todayKey = useMemo(getTodayDayOfWeek, []);
  const todayDateStr = useMemo(() => formatLong(todayISO()), []);

  // ---- weekly overview numbers ----
  const trainingDays = plan.filter((d) => !d.isRest);
  const totalActivities = plan.reduce((s, d) => s + d.activities.length, 0);
  const completedActivities = plan.reduce(
    (s, d) => s + d.activities.filter((a) => a.completed).length,
    0,
  );
  const totalMinutes = plan.reduce((s, d) => s + dayMinutes(d), 0);
  const loggedThisWeek = log.filter((e) => e.completed && weekDates.includes(e.date)).length;
  const consistency = useMemo(() => weeklyConsistency(plan, log), [plan, log]);

  const restDayCount = plan.length - trainingDays.length;
  const completionPct = totalActivities === 0 ? 0 : Math.round((completedActivities / totalActivities) * 100);

  // ---- today & next upcoming workout ----
  const todayIndex = DAY_ORDER.indexOf(todayKey);
  const todayPlan = plan.find((d) => d.day === todayKey) ?? plan[0];
  const nextWorkoutDay = useMemo(() => {
    for (let offset = 0; offset < 7; offset++) {
      const candidateKey = DAY_ORDER[(todayIndex + offset) % 7];
      const dayObj = plan.find((d) => d.day === candidateKey);
      if (dayObj && !dayObj.isRest && dayObj.activities.length > 0) {
        return { day: dayObj, isToday: offset === 0 };
      }
    }
    return null;
  }, [plan, todayIndex]);

  const firstName = auth?.user?.fullName?.trim().split(' ')[0] || 'Athlete';
  const goalLabel = labelOf(GOALS, preferences.goal);
  const nextPendingExercise = nextWorkoutDay?.day.activities.find((a) => !a.completed)?.name;
  const activeRestContext = nextWorkoutDay
    ? nextPendingExercise
      ? `Next: ${nextPendingExercise}`
      : nextWorkoutDay.day.label
    : undefined;

  return (
    <div className="page">
      {/* --------------------------- Welcome Dashboard Hero ------------------------- */}
      <section className="dashboard-hero">
        <div className="dashboard-hero-main">
          <div className="dashboard-kicker">
            <SunIcon size={14} />
            <span>{todayDateStr}</span>
            <span aria-hidden="true">·</span>
            <span>{goalLabel} Focus</span>
          </div>
          <h1 className="dashboard-welcome">Welcome back, {firstName}</h1>
          <p className="dashboard-summary-text">
            {planSummary ||
              `Your personalized ${trainingDays.length}-day ${goalLabel.toLowerCase()} routine balances ${totalActivities} planned exercises with ${restDayCount} intentional recovery day${restDayCount === 1 ? '' : 's'}.`}
          </p>
          <div className="dashboard-hero-actions">
            <Button
              variant="primary"
              icon={<SparklesIcon size={15} />}
              onClick={() => setChatbotOpen(true)}
            >
              Ask AI Fitness Assistant
            </Button>
            <Link to="/finder" className="btn btn-secondary btn-md">
              <span className="btn-icon">
                <CompassIcon size={15} />
              </span>
              <span>AI Exercise Finder</span>
            </Link>
          </div>
        </div>

        <div className="dashboard-hero-ring">
          <ProgressRing
            value={completionPct}
            size={128}
            stroke={10}
            label={`${completionPct}%`}
            sublabel="Weekly plan"
          />
          <div className="dashboard-ring-meta">
            <div className="dashboard-ring-row">
              <span>Exercises done</span>
              <strong>
                {completedActivities}/{totalActivities}
              </strong>
            </div>
            <div className="dashboard-ring-row">
              <span>Consistency</span>
              <strong>{consistency}%</strong>
            </div>
            <div className="dashboard-ring-row">
              <span>Session target</span>
              <strong>{preferences.minutesPerSession} min</strong>
            </div>
          </div>
        </div>
      </section>

      {/* --------------------- Upcoming Workout & Rest Indicator -------------------- */}
      <div className="dashboard-spotlight-grid">
        <Card className="spotlight-card">
          <div className="spotlight-head">
            <span className="spotlight-eyebrow">
              <CalendarIcon size={14} />
              <span>{nextWorkoutDay?.isToday ? "Today's Workout" : 'Upcoming Workout'}</span>
            </span>
            {nextWorkoutDay && (
              <span className="spotlight-meta-inline">
                {labelOf(DAYS, nextWorkoutDay.day.day)} · {dayMinutes(nextWorkoutDay.day)} min
              </span>
            )}
          </div>

          {nextWorkoutDay ? (
            <>
              <h2 className="spotlight-title">{nextWorkoutDay.day.label}</h2>
              <p className="spotlight-sub">
                {nextWorkoutDay.day.activities.filter((a) => a.completed).length} of{' '}
                {nextWorkoutDay.day.activities.length} movements completed
              </p>

              <ul className="spotlight-list">
                {nextWorkoutDay.day.activities.slice(0, 4).map((act) => (
                  <li key={act.id} className={`spotlight-item${act.completed ? ' spotlight-item-done' : ''}`}>
                    <button
                      type="button"
                      className={`check${act.completed ? ' check-on' : ''}`}
                      onClick={() => toggleActivityComplete(nextWorkoutDay.day.day, act.id)}
                      aria-label={act.completed ? `Unmark ${act.name}` : `Mark ${act.name} complete`}
                    >
                      {act.completed ? <CheckIcon size={12} /> : null}
                    </button>
                    <span className="spotlight-item-name">{act.name}</span>
                    <span className="spotlight-item-target">
                      {act.reps > 0 ? `${act.sets} × ${act.reps}` : act.target}
                    </span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <div className="spotlight-empty">
              <h2 className="spotlight-title">No training sessions scheduled</h2>
              <p className="spotlight-sub">
                Select training days in preferences below or generate an AI plan to populate your week.
              </p>
            </div>
          )}
        </Card>

        <Card className={`spotlight-card${todayPlan?.isRest ? ' spotlight-rest-active' : ''}`}>
          <div className="spotlight-head">
            <span className="spotlight-eyebrow">
              <LeafIcon size={14} />
              <span>Today · {labelOf(DAYS, todayKey)}</span>
            </span>
            <span className="spotlight-meta-inline">
              {todayPlan?.isRest ? 'Rest Day' : 'Training Day'}
            </span>
          </div>

          {todayPlan?.isRest ? (
            <div className="rest-indicator-body">
              <div className="rest-indicator-badge">
                <LeafIcon size={20} />
              </div>
              <h2 className="spotlight-title">Rest &amp; Recovery Day</h2>
              <p className="spotlight-sub">
                Today is an intentional recovery day. Light mobility work, hydration, or a relaxed
                walk helps you come back stronger for {nextWorkoutDay ? labelOf(DAYS, nextWorkoutDay.day.day) : 'your next session'}.
              </p>
              <div className="rest-indicator-footer">
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<PlusIcon size={14} />}
                  onClick={() => setAddTo(todayKey)}
                >
                  Add light mobility
                </Button>
              </div>
            </div>
          ) : (
            <div className="rest-indicator-body">
              <div className="rest-indicator-badge active">
                <DumbbellIcon size={20} />
              </div>
              <h2 className="spotlight-title">Active Studio Day</h2>
              <p className="spotlight-sub">
                You have {todayPlan?.activities.length ?? 0} planned exercises today ({dayMinutes(todayPlan)} min
                estimated), with {restDayCount} recovery day{restDayCount === 1 ? '' : 's'} scheduled this week.
              </p>
              <div className="rest-indicator-footer">
                <Button
                  size="sm"
                  variant="secondary"
                  icon={<SparklesIcon size={14} />}
                  onClick={() => setChatbotOpen(true)}
                >
                  Ask coach for warm-up
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* ----------------------------- Rest Timer ------------------------------ */}
      <RestTimer contextLabel={activeRestContext} />

      {/* ------------------------------- Overview Stats ------------------------------ */}
      <div className="stat-grid">
        <Stat
          label="Training days"
          value={trainingDays.length}
          hint={`${restDayCount} rest days scheduled`}
          icon={<CalendarIcon size={18} />}
          tone="green"
        />
        <Stat
          label="Planned exercises"
          value={totalActivities}
          hint="Across this week"
          icon={<DumbbellIcon size={18} />}
          tone="blue"
        />
        <Stat
          label="Weekly volume"
          value={`${totalMinutes} min`}
          hint="Estimated training time"
          icon={<ClockIcon size={18} />}
          tone="violet"
        />
        <Stat
          label="Completed"
          value={`${completedActivities}/${totalActivities}`}
          hint={`${loggedThisWeek} logged this week`}
          icon={<CheckCircleIcon size={18} />}
          tone="amber"
        />
      </div>

      {/* ------------------------- Calorie Burn Estimator ---------------------- */}
      <CalorieBurnEstimator />

      {/* ----------------------------- Preferences ----------------------------- */}
      <Card>
        <SectionHeader
          title="Weekly Plan Preferences"
          subtitle="Adjust your fitness goal, available days, equipment, or regenerate with AI."
          action={
            <Button
              variant="secondary"
              onClick={() => void regeneratePlan()}
              disabled={generatingPlan}
              icon={<RefreshIcon size={15} />}
            >
              {generatingPlan ? 'Generating…' : 'Regenerate AI plan'}
            </Button>
          }
        />

        <div className="pref-block">
          <div className="pref-label">Fitness goal</div>
          <div className="chip-row">
            {GOALS.map((g) => (
              <Chip
                key={g.value}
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
          <div className="pref-label">Training days</div>
          <div className="chip-row">
            {DAYS.map((d) => (
              <Chip
                key={d.value}
                active={preferences.days.includes(d.value)}
                onClick={() => toggleDay(d.value)}
              >
                {d.label}
              </Chip>
            ))}
          </div>
          <p className="pref-hint">
            Unselected days automatically stay <strong>Rest &amp; Recovery</strong> days.
          </p>
        </div>

        <div className="pref-block">
          <div className="pref-label">Available equipment</div>
          <div className="chip-row">
            {EQUIPMENT.map((e) => (
              <Chip
                key={e.value}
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
            <span>Weekly progress</span>
            <span>
              {completedActivities} of {totalActivities} exercises completed
            </span>
          </div>
          <ProgressBar value={completionPct} tone="green" />
        </div>
      </Card>

      {/* ------------------------------- Schedule ------------------------------ */}
      <SectionHeader
        title="Weekly Schedule"
        subtitle="Check off completed movements, edit sets or days, or add exercises from the library."
      />

      <div className="week-grid">
        {plan.map((day) => {
          const iso = weekDates[DAY_ORDER.indexOf(day.day)];
          const minutes = dayMinutes(day);
          const done = day.activities.filter((a) => a.completed).length;
          const isToday = day.day === todayKey;

          return (
            <div
              key={day.day}
              className={`day-card${day.isRest ? ' day-card-rest' : ''}${isToday ? ' day-card-today' : ''}`}
            >
              <div className="day-head">
                <div>
                  <div className="day-name">
                    {labelOf(DAYS, day.day)}
                    {isToday && <span className="day-today-tag">Today</span>}
                  </div>
                  <div className="day-date">{formatShort(iso)}</div>
                </div>
                <span className={`day-duration-label${day.isRest ? ' rest' : ''}`}>
                  {day.isRest ? 'Rest' : `${minutes} min`}
                </span>
              </div>

              {day.isRest ? (
                <div className="rest-block">
                  <div className="rest-icon">
                    <LeafIcon size={20} />
                  </div>
                  <div className="rest-title">Rest &amp; Recovery</div>
                  <p className="rest-text">
                    Take it easy today — light stretching or a short walk is plenty.
                  </p>
                </div>
              ) : (
                <>
                  <div className="day-focus">
                    <span>{day.label}</span>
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
                            type="button"
                            className={`check${a.completed ? ' check-on' : ''}`}
                            title={a.completed ? 'Mark as not done' : 'Mark as completed'}
                            onClick={() => toggleActivityComplete(day.day, a.id)}
                          >
                            {a.completed ? <CheckIcon size={12} /> : null}
                          </button>
                          <div className="activity-main">
                            <div className="activity-name">
                              <span className="activity-cat" title={a.category}>
                                <CategoryIcon category={a.category} size={14} />
                              </span>
                              <span>{a.name}</span>
                            </div>
                            <div className="activity-meta">
                              {a.reps > 0 ? `${a.sets} × ${a.reps} reps` : a.target} · {a.durationMin} min
                            </div>
                          </div>
                          <div className="activity-actions">
                            <button
                              type="button"
                              className="icon-btn"
                              title="Edit or reschedule"
                              onClick={() => setEditing({ day: day.day, activity: a })}
                            >
                              <EditIcon size={14} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn"
                              title="Remove"
                              onClick={() => removeActivity(day.day, a.id)}
                            >
                              <TrashIcon size={14} />
                            </button>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}

              <div className="day-actions">
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<PlusIcon size={14} />}
                  onClick={() => setAddTo(day.day)}
                >
                  Add exercise
                </Button>
                {!day.isRest && day.activities.length > 0 && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      const allDone = day.activities.every((a) => a.completed);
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
        <div className="disclaimer-icon">
          <SparklesIcon size={18} />
        </div>
        <div>
          <h3 className="disclaimer-title">
            {planSummary ? 'Your AI workout strategy' : 'How this plan is tailored'}
          </h3>
          {planSummary && <p className="disclaimer-text">{planSummary}</p>}
          <p className="disclaimer-text">
            Your schedule is tailored by AI from your profile, fitness goal, available days, and
            equipment while preserving recovery days. These suggestions are for general wellness,
            not medical advice.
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
