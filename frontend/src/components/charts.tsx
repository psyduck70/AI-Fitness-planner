// ---------------------------------------------------------------------------
// Lightweight chart components built with plain HTML/CSS (no chart library).
// Keeping them dependency-free keeps the bundle small and the code easy to read.
// ---------------------------------------------------------------------------

import type { SeriesPoint } from '../logic/stats';

export type Metric = 'completed' | 'minutes';

function valueOf(point: SeriesPoint, metric: Metric): number {
  return metric === 'completed' ? point.completed : Math.round(point.seconds / 60);
}

export function BarChart({
  points,
  metric,
  tone = 'green',
  unit,
}: {
  points: SeriesPoint[];
  metric: Metric;
  tone?: 'green' | 'blue' | 'violet';
  unit?: string;
}) {
  const max = Math.max(1, ...points.map((p) => valueOf(p, metric)));

  return (
    <div className="bar-chart">
      <div className="bar-chart-grid">
        {points.map((p) => {
          const value = valueOf(p, metric);
          const height = Math.max(4, Math.round((value / max) * 100));
          return (
            <div className="bar-col" key={p.iso + p.label}>
              <div className="bar-value">{value > 0 ? value : ''}</div>
              <div className="bar-track">
                <div
                  className={`bar-fill bar-${tone}`}
                  style={{ height: `${height}%` }}
                  title={`${p.label}: ${value}${unit ? ' ' + unit : ''}`}
                />
              </div>
              <div className="bar-label">{p.label}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Two-sided comparison bar: planned vs completed for the week. */
export function ComparisonBar({
  planned,
  completed,
  label,
}: {
  planned: number;
  completed: number;
  label: string;
}) {
  const max = Math.max(planned, completed, 1);
  return (
    <div className="compare-row">
      <div className="compare-label">{label}</div>
      <div className="compare-bars">
        <div className="compare-line">
          <span className="compare-caption">Planned</span>
          <div className="compare-track">
            <div className="compare-fill compare-planned" style={{ width: `${(planned / max) * 100}%` }} />
          </div>
          <span className="compare-count">{planned}</span>
        </div>
        <div className="compare-line">
          <span className="compare-caption">Completed</span>
          <div className="compare-track">
            <div className="compare-fill compare-done" style={{ width: `${(completed / max) * 100}%` }} />
          </div>
          <span className="compare-count">{completed}</span>
        </div>
      </div>
    </div>
  );
}
