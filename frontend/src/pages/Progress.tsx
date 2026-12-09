// ---------------------------------------------------------------------------
// Page 4 — Progress
// Weekly & monthly activity summary, charts, consistency and streak.
// Every metric is derived strictly from the user's own workout log.
// ---------------------------------------------------------------------------

import { useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { CalorieBurnEstimator } from '../components/CalorieBurnEstimator';
import { BarChart, ComparisonBar, type Metric } from '../components/charts';
import {
  ActivityIcon,
  CalendarIcon,
  CheckCircleIcon,
  ClockIcon,
  FlameIcon,
  InfoIcon,
  TargetIcon,
} from '../components/Icons';
import { Card, Chip, EmptyState, ProgressBar, ProgressRing, SectionHeader, Stat } from '../components/ui';
import {
  dailySeries,
  plannedVsCompleted,
  summarize,
  weeklyConsistency,
  weeklySeries,
} from '../logic/stats';
import { formatDuration } from '../utils/date';

export function Progress() {
  const { log, plan } = useApp();

  const [metric, setMetric] = useState<Metric>('completed');
  const [range, setRange] = useState<7 | 30>(7);

  const summary = useMemo(() => summarize(log), [log]);
  const consistency = useMemo(() => weeklyConsistency(plan, log), [plan, log]);
  const comparison = useMemo(() => plannedVsCompleted(plan, log), [plan, log]);
  const daily = useMemo(() => dailySeries(log, range), [log, range]);
  const weekly = useMemo(() => weeklySeries(log, 4), [log]);

  const hasData = log.length > 0;

  return (
    <div className="page">
      {/* --------------------------- Key statistics ---------------------------- */}
      <div className="stat-grid">
        <Stat
          label="Completed workouts"
          value={summary.completedEntries}
          hint="All time"
          icon={<CheckCircleIcon size={18} />}
          tone="green"
        />
        <Stat
          label="Total duration"
          value={formatDuration(summary.totalSeconds)}
          hint="Completed only"
          icon={<ClockIcon size={18} />}
          tone="blue"
        />
        <Stat
          label="Weekly consistency"
          value={`${consistency}%`}
          hint="Plan days hit this week"
          icon={<TargetIcon size={18} />}
          tone="violet"
        />
        <Stat
          label="Current streak"
          value={`${summary.streak} day${summary.streak === 1 ? '' : 's'}`}
          hint="Consecutive workout days"
          icon={<FlameIcon size={18} />}
          tone="amber"
        />
        <Stat
          label="Completion rate"
          value={`${summary.completionRate}%`}
          hint="Of all logged entries"
          icon={<ActivityIcon size={18} />}
          tone="green"
        />
        <Stat
          label="Active days"
          value={summary.activeDays}
          hint="Days with a completed workout"
          icon={<CalendarIcon size={18} />}
          tone="blue"
        />
      </div>

      {/* ------------------------- Rings + comparison -------------------------- */}
      <div className="progress-split">
        <Card>
          <SectionHeader title="Progress indicators" subtitle="Completion rate and weekly consistency" />
          <div className="ring-row">
            <div className="ring-block">
              <ProgressRing value={summary.completionRate} sublabel="Completion" />
              <p className="ring-caption">Share of logged entries marked completed.</p>
            </div>
            <div className="ring-block">
              <ProgressRing value={consistency} sublabel="Consistency" size={132} />
              <p className="ring-caption">Plan training days completed this week.</p>
            </div>
          </div>
        </Card>

        <Card>
          <SectionHeader title="Planned vs completed" subtitle="This week (Mon–Sun)" />
          <ComparisonBar
            label="Training sessions"
            planned={comparison.plannedSessions}
            completed={comparison.completedSessions}
          />
          <ComparisonBar
            label="Exercises logged"
            planned={comparison.plannedActivities}
            completed={comparison.completedEntries}
          />
          <div className="compare-summary">
            <ProgressBar value={consistency} tone="green" />
            <p className="muted small">
              You completed {comparison.completedSessions} of {comparison.plannedSessions} planned sessions this week.
            </p>
          </div>
        </Card>
      </div>

      {/* -------------------------------- Charts ------------------------------- */}
      <Card>
        <SectionHeader
          title="Activity over time"
          subtitle="Completed workouts and time spent, from your log"
          action={
            <div className="chip-row">
              <Chip active={metric === 'completed'} onClick={() => setMetric('completed')}>
                Workouts
              </Chip>
              <Chip active={metric === 'minutes'} onClick={() => setMetric('minutes')}>
                Minutes
              </Chip>
            </div>
          }
        />

        <div className="chart-toggle">
          <Chip active={range === 7} onClick={() => setRange(7)}>
            Last 7 days
          </Chip>
          <Chip active={range === 30} onClick={() => setRange(30)}>
            Last 30 days
          </Chip>
        </div>

        {hasData ? (
          <BarChart
            points={daily}
            metric={metric}
            tone="green"
            unit={metric === 'minutes' ? 'min' : 'workouts'}
          />
        ) : (
          <EmptyState
            icon={<ActivityIcon size={26} />}
            title="No activity yet"
            message="Once you log workouts, your daily activity chart will appear here."
          />
        )}
      </Card>

      <Card>
        <SectionHeader title="Weekly summary" subtitle="Completed workouts per week (last 4 weeks)" />
        {hasData ? (
          <BarChart points={weekly} metric="completed" tone="violet" unit="workouts" />
        ) : (
          <EmptyState
            icon={<CalendarIcon size={26} />}
            title="Nothing to summarise yet"
            message="Log a few workouts and your weekly totals will show up here."
          />
        )}
      </Card>

      {/* ---------------------- Calorie Burn Estimator ------------------------- */}
      <CalorieBurnEstimator />

      {/* ------------------------------- Disclaimer ---------------------------- */}
      <Card className="disclaimer">
        <div className="disclaimer-icon">
          <InfoIcon size={18} />
        </div>
        <div>
          <h3 className="disclaimer-title">A note about your progress</h3>
          <p className="disclaimer-text">
            Activity counts, time spent, and consistency come strictly from the workouts you have
            logged. Calorie burn figures in the estimator use standard MET equations for general
            wellness guidance rather than medical or nutritional prescriptions.
          </p>
        </div>
      </Card>

      {!hasData && (
        <div className="center">
          <p className="muted">Tip: head to the Workout Log to record your first session.</p>
        </div>
      )}
    </div>
  );
}
