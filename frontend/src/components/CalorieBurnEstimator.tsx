// ---------------------------------------------------------------------------
// Interactive Calorie Burn Estimator Widget
// Calculates estimated workout energy expenditure from duration, body weight,
// exercise intensity, and session style using standard MET formulas.
// ---------------------------------------------------------------------------

import { useEffect, useMemo, useState } from 'react';
import { useOptionalApp } from '../context/AppContext';
import { dayMinutes } from '../logic/planner';
import type { DayOfWeek } from '../types';
import {
  DEFAULT_WEIGHT_KG,
  FOCUS_OPTIONS,
  INTENSITY_OPTIONS,
  convertWeight,
  estimateCalories,
  getEffectiveMet,
  type IntensityLevel,
  type WeightUnit,
  type WorkoutFocus,
} from '../logic/calories';
import { FlameIcon } from './Icons';
import { Card, Chip, SectionHeader } from './ui';

const STORAGE_KEY = 'fitplanner:calorie-estimator:v1';
const DURATION_PRESETS = [15, 30, 45, 60] as const;

interface StoredPreferences {
  weight: number;
  unit: WeightUnit;
  intensity: IntensityLevel;
  focus: WorkoutFocus;
}

function getTodayKey(): DayOfWeek {
  const jsDay = new Date().getDay();
  const map: DayOfWeek[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  return map[jsDay];
}

function loadStored(): Partial<StoredPreferences> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<StoredPreferences>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function defaultFocusFromGoal(goal?: string): WorkoutFocus {
  if (goal === 'muscle-building') return 'strength';
  if (goal === 'endurance' || goal === 'weight-loss') return 'cardio';
  if (goal === 'flexibility') return 'flexibility';
  return 'balanced';
}

export interface CalorieBurnEstimatorProps {
  defaultDurationMin?: number;
  sessionsPerWeek?: number;
  className?: string;
}

export function CalorieBurnEstimator({
  defaultDurationMin,
  sessionsPerWeek,
  className = '',
}: CalorieBurnEstimatorProps) {
  const app = useOptionalApp();
  const stored = useMemo(loadStored, []);

  const planSessionMinutes = defaultDurationMin ?? app?.preferences.minutesPerSession ?? 40;
  const activeSessionsPerWeek =
    sessionsPerWeek ?? Math.max(1, app?.preferences.days.length ?? 3);

  const todayMinutes = useMemo(() => {
    if (!app?.plan?.length) return 0;
    const todayKey = getTodayKey();
    const todayDay = app.plan.find((d) => d.day === todayKey);
    return todayDay && !todayDay.isRest ? dayMinutes(todayDay) : 0;
  }, [app?.plan]);

  const [unit, setUnit] = useState<WeightUnit>(
    stored.unit === 'lbs' || stored.unit === 'kg' ? stored.unit : 'kg',
  );
  const [weightInput, setWeightInput] = useState<string>(() => {
    const initialWeight =
      typeof stored.weight === 'number' && Number.isFinite(stored.weight) && stored.weight > 0
        ? stored.weight
        : unit === 'lbs'
          ? convertWeight(DEFAULT_WEIGHT_KG, 'kg', 'lbs')
          : DEFAULT_WEIGHT_KG;
    return String(initialWeight);
  });
  const [durationInput, setDurationInput] = useState<string>(() => String(planSessionMinutes));
  const [intensity, setIntensity] = useState<IntensityLevel>(
    stored.intensity && INTENSITY_OPTIONS.some((o) => o.id === stored.intensity)
      ? stored.intensity
      : 'moderate',
  );
  const [focus, setFocus] = useState<WorkoutFocus>(
    stored.focus && FOCUS_OPTIONS.some((o) => o.id === stored.focus)
      ? stored.focus
      : defaultFocusFromGoal(app?.preferences.goal),
  );

  const numericWeight = Number(weightInput);
  const numericDuration = Number(durationInput);
  const safeSliderDuration = Number.isFinite(numericDuration)
    ? Math.max(5, Math.min(120, Math.round(numericDuration)))
    : planSessionMinutes;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      const payload: StoredPreferences = {
        weight:
          Number.isFinite(numericWeight) && numericWeight > 0
            ? numericWeight
            : unit === 'lbs'
              ? 154
              : DEFAULT_WEIGHT_KG,
        unit,
        intensity,
        focus,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota errors cleanly.
    }
  }, [focus, intensity, numericWeight, unit]);

  const handleUnitChange = (nextUnit: WeightUnit) => {
    if (nextUnit === unit) return;
    const current = Number.isFinite(numericWeight) && numericWeight > 0 ? numericWeight : DEFAULT_WEIGHT_KG;
    const converted = convertWeight(current, unit, nextUnit);
    setUnit(nextUnit);
    setWeightInput(String(converted));
  };

  const result = useMemo(
    () =>
      estimateCalories({
        durationMin: Number.isFinite(numericDuration) ? numericDuration : 0,
        weight: Number.isFinite(numericWeight) ? numericWeight : DEFAULT_WEIGHT_KG,
        unit,
        intensity,
        focus,
        sessionsPerWeek: activeSessionsPerWeek,
      }),
    [activeSessionsPerWeek, focus, intensity, numericDuration, numericWeight, unit],
  );

  const maxComparisonKcal = Math.max(
    1,
    ...result.comparisonByIntensity.map((item) => item.kcal),
  );

  const isWeightInvalid = weightInput.trim() !== '' && (!Number.isFinite(numericWeight) || numericWeight <= 0);

  return (
    <Card className={`calorie-card ${className}`.trim()}>
      <SectionHeader
        title="Calorie Burn Estimator"
        subtitle="Adjust duration, body weight, and intensity to estimate workout energy burn."
        action={
          <span className="calorie-header-meta">
            {result.effectiveMet} MET · {result.kcalPerMin} kcal/min
          </span>
        }
      />

      <div className="calorie-grid">
        {/* ------------------------ Interactive Controls ------------------------ */}
        <div className="calorie-controls">
          <div className="calorie-top-inputs">
            <div className="calorie-control-block">
              <div className="calorie-label-row">
                <label className="field-label" htmlFor="calorie-weight-input">
                  Body weight
                </label>
                <div className="calorie-unit-switch" role="group" aria-label="Weight unit">
                  <button
                    type="button"
                    className={`calorie-unit-btn${unit === 'kg' ? ' active' : ''}`}
                    aria-pressed={unit === 'kg'}
                    onClick={() => handleUnitChange('kg')}
                  >
                    kg
                  </button>
                  <button
                    type="button"
                    className={`calorie-unit-btn${unit === 'lbs' ? ' active' : ''}`}
                    aria-pressed={unit === 'lbs'}
                    onClick={() => handleUnitChange('lbs')}
                  >
                    lbs
                  </button>
                </div>
              </div>

              <div className="calorie-number-wrap">
                <input
                  id="calorie-weight-input"
                  className="input calorie-number-input"
                  type="number"
                  min={unit === 'kg' ? 25 : 55}
                  max={unit === 'kg' ? 250 : 550}
                  step={unit === 'kg' ? '0.5' : '1'}
                  value={weightInput}
                  onChange={(e) => setWeightInput(e.target.value)}
                />
                <span className="calorie-input-suffix">{unit}</span>
              </div>
              {isWeightInvalid && (
                <span className="calorie-field-note">Using 70 kg baseline until a valid weight is entered.</span>
              )}
            </div>

            <div className="calorie-control-block">
              <div className="calorie-label-row">
                <label className="field-label" htmlFor="calorie-duration-input">
                  Workout duration
                </label>
                <span className="calorie-duration-readout">{result.durationMin} min</span>
              </div>

              <div className="calorie-number-wrap">
                <input
                  id="calorie-duration-input"
                  className="input calorie-number-input"
                  type="number"
                  min={1}
                  max={300}
                  step={5}
                  value={durationInput}
                  onChange={(e) => setDurationInput(e.target.value)}
                />
                <span className="calorie-input-suffix">min</span>
              </div>

              <input
                aria-label="Workout duration slider"
                className="calorie-slider"
                type="range"
                min={5}
                max={120}
                step={5}
                value={safeSliderDuration}
                onChange={(e) => setDurationInput(e.target.value)}
              />
            </div>
          </div>

          <div className="calorie-quick-row">
            <span className="calorie-sub-label">Quick duration</span>
            <div className="chip-row">
              {DURATION_PRESETS.map((mins) => (
                <Chip
                  key={mins}
                  active={result.durationMin === mins}
                  onClick={() => setDurationInput(String(mins))}
                >
                  {mins}m
                </Chip>
              ))}
              <Chip
                active={result.durationMin === planSessionMinutes && !DURATION_PRESETS.includes(planSessionMinutes as 15 | 30 | 45 | 60)}
                onClick={() => setDurationInput(String(planSessionMinutes))}
                title="Use your weekly plan session target"
              >
                Plan ({planSessionMinutes}m)
              </Chip>
              {todayMinutes > 0 && todayMinutes !== planSessionMinutes && (
                <Chip
                  active={result.durationMin === todayMinutes}
                  onClick={() => setDurationInput(String(todayMinutes))}
                  title="Use today's scheduled workout duration"
                >
                  Today ({todayMinutes}m)
                </Chip>
              )}
            </div>
          </div>

          <div className="calorie-control-block">
            <span className="calorie-sub-label">Exercise intensity</span>
            <div className="calorie-intensity-grid" role="group" aria-label="Exercise intensity">
              {INTENSITY_OPTIONS.map((opt) => {
                const selected = intensity === opt.id;
                const previewMet = getEffectiveMet(opt.id, focus);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    className={`calorie-intensity-btn${selected ? ' active' : ''}`}
                    onClick={() => setIntensity(opt.id)}
                  >
                    <div className="calorie-intensity-top">
                      <span className="calorie-intensity-name">{opt.label}</span>
                      <span className="calorie-intensity-met">{previewMet} MET</span>
                    </div>
                    <span className="calorie-intensity-cue">{opt.cue}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="calorie-quick-row">
            <span className="calorie-sub-label">Workout style</span>
            <div className="chip-row">
              {FOCUS_OPTIONS.map((opt) => (
                <Chip
                  key={opt.id}
                  active={focus === opt.id}
                  onClick={() => setFocus(opt.id)}
                >
                  {opt.label}
                </Chip>
              ))}
            </div>
          </div>
        </div>

        {/* --------------------------- Live Breakdown --------------------------- */}
        <div className="calorie-output" aria-live="polite">
          <div className="calorie-result-head">
            <span className="calorie-result-eyebrow">
              <FlameIcon size={15} />
              <span>Estimated Burn</span>
            </span>
            <span className="calorie-result-weight">{result.weightKg} kg</span>
          </div>

          <div className="calorie-result-figure">
            <strong className="calorie-result-kcal" data-testid="calorie-total">
              {result.totalKcal.toLocaleString()}
            </strong>
            <span className="calorie-result-unit">kcal</span>
          </div>

          <p className="calorie-result-meta">
            {result.kcalPerMin} kcal/min · Typical range {result.rangeLowKcal.toLocaleString()}–
            {result.rangeHighKcal.toLocaleString()} kcal
          </p>

          <div className="calorie-weekly-row">
            <span className="calorie-weekly-label">
              Weekly pace ({result.sessionsPerWeek} session{result.sessionsPerWeek === 1 ? '' : 's'})
            </span>
            <strong className="calorie-weekly-val" data-testid="calorie-weekly">
              {result.weeklyKcal.toLocaleString()} kcal / wk
            </strong>
          </div>

          <div className="calorie-compare">
            <div className="calorie-compare-title">Same session across intensities</div>
            <div className="calorie-compare-list">
              {result.comparisonByIntensity.map((item) => {
                const pct = Math.max(6, Math.round((item.kcal / maxComparisonKcal) * 100));
                const isSelected = item.id === intensity;
                return (
                  <div
                    key={item.id}
                    className={`calorie-compare-row${isSelected ? ' active' : ''}`}
                  >
                    <span className="calorie-compare-name">{item.label}</span>
                    <div className="calorie-compare-track">
                      <div
                        className={`calorie-compare-fill${isSelected ? ' active' : ''}`}
                        style={{ width: item.kcal === 0 ? '0%' : `${pct}%` }}
                      />
                    </div>
                    <span className="calorie-compare-kcal">{item.kcal} kcal</span>
                  </div>
                );
              })}
            </div>
          </div>

          <p className="calorie-note">
            Calculated via standard MET equations (MET × 3.5 × weight kg ÷ 200 × minutes). Individual
            burn varies with age, fitness level, and pacing.
          </p>
        </div>
      </div>
    </Card>
  );
}
