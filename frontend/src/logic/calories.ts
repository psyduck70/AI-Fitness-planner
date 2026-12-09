// ---------------------------------------------------------------------------
// Calorie Burn Estimator logic using Compendium of Physical Activities METs.
// Standard equation: kcal/min = (MET * 3.5 * weightKg) / 200.
// ---------------------------------------------------------------------------

export type WeightUnit = 'kg' | 'lbs';
export type IntensityLevel = 'light' | 'moderate' | 'vigorous' | 'hiit';
export type WorkoutFocus = 'balanced' | 'strength' | 'cardio' | 'core' | 'flexibility';

export interface IntensityOption {
  id: IntensityLevel;
  label: string;
  baseMet: number;
  cue: string;
}

export interface FocusOption {
  id: WorkoutFocus;
  label: string;
  multiplier: number;
}

export const INTENSITY_OPTIONS: readonly IntensityOption[] = [
  {
    id: 'light',
    label: 'Light',
    baseMet: 3.2,
    cue: 'Easy pace, steady breathing',
  },
  {
    id: 'moderate',
    label: 'Moderate',
    baseMet: 5.0,
    cue: 'Focused effort, brisk tempo',
  },
  {
    id: 'vigorous',
    label: 'Vigorous',
    baseMet: 8.0,
    cue: 'Hard effort, short sentences',
  },
  {
    id: 'hiit',
    label: 'Max / HIIT',
    baseMet: 10.5,
    cue: 'All-out intervals, minimal rest',
  },
] as const;

export const FOCUS_OPTIONS: readonly FocusOption[] = [
  { id: 'balanced', label: 'Mixed', multiplier: 1.0 },
  { id: 'cardio', label: 'Cardio', multiplier: 1.12 },
  { id: 'strength', label: 'Strength', multiplier: 0.95 },
  { id: 'core', label: 'Core', multiplier: 0.9 },
  { id: 'flexibility', label: 'Mobility', multiplier: 0.72 },
] as const;

const LB_TO_KG = 0.45359237;
export const DEFAULT_WEIGHT_KG = 70;
export const MIN_WEIGHT_KG = 25;
export const MAX_WEIGHT_KG = 250;
export const MIN_DURATION_MIN = 0;
export const MAX_DURATION_MIN = 300;

export function roundTo(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

export function convertWeight(value: number, from: WeightUnit, to: WeightUnit): number {
  if (!Number.isFinite(value) || value <= 0) {
    return to === 'kg' ? DEFAULT_WEIGHT_KG : Math.round(DEFAULT_WEIGHT_KG / LB_TO_KG);
  }
  if (from === to) return roundTo(value, 1);
  if (from === 'kg' && to === 'lbs') {
    return Math.round(value / LB_TO_KG);
  }
  return roundTo(value * LB_TO_KG, 1);
}

export function toWeightKg(weight: number, unit: WeightUnit): number {
  if (!Number.isFinite(weight) || weight <= 0) return DEFAULT_WEIGHT_KG;
  const rawKg = unit === 'lbs' ? weight * LB_TO_KG : weight;
  return Math.min(MAX_WEIGHT_KG, Math.max(MIN_WEIGHT_KG, rawKg));
}

export function clampDuration(minutes: number): number {
  if (!Number.isFinite(minutes) || minutes <= 0) return MIN_DURATION_MIN;
  return Math.min(MAX_DURATION_MIN, Math.round(minutes));
}

export function getEffectiveMet(intensity: IntensityLevel, focus: WorkoutFocus): number {
  const intensityOpt = INTENSITY_OPTIONS.find((item) => item.id === intensity) ?? INTENSITY_OPTIONS[1];
  const focusOpt = FOCUS_OPTIONS.find((item) => item.id === focus) ?? FOCUS_OPTIONS[0];
  const adjusted = intensityOpt.baseMet * focusOpt.multiplier;
  return roundTo(Math.min(14.5, Math.max(2.0, adjusted)), 1);
}

export interface CalorieEstimateInput {
  durationMin: number;
  weight: number;
  unit: WeightUnit;
  intensity: IntensityLevel;
  focus: WorkoutFocus;
  sessionsPerWeek?: number;
}

export interface IntensityComparisonItem {
  id: IntensityLevel;
  label: string;
  met: number;
  kcal: number;
}

export interface CalorieEstimateResult {
  weightKg: number;
  durationMin: number;
  effectiveMet: number;
  kcalPerMin: number;
  totalKcal: number;
  rangeLowKcal: number;
  rangeHighKcal: number;
  weeklyKcal: number;
  sessionsPerWeek: number;
  comparisonByIntensity: IntensityComparisonItem[];
}

export function estimateCalories({
  durationMin,
  weight,
  unit,
  intensity,
  focus,
  sessionsPerWeek = 3,
}: CalorieEstimateInput): CalorieEstimateResult {
  const weightKg = toWeightKg(weight, unit);
  const safeDuration = clampDuration(durationMin);
  const safeSessions = Math.max(1, Math.min(7, Math.round(Number.isFinite(sessionsPerWeek) ? sessionsPerWeek : 3)));
  const effectiveMet = getEffectiveMet(intensity, focus);

  const kcalPerMinRaw = (effectiveMet * 3.5 * weightKg) / 200;
  const totalRaw = kcalPerMinRaw * safeDuration;
  const totalKcal = Math.round(totalRaw);
  const rangeLowKcal = Math.round(totalRaw * 0.88);
  const rangeHighKcal = Math.round(totalRaw * 1.12);

  const comparisonByIntensity: IntensityComparisonItem[] = INTENSITY_OPTIONS.map((option) => {
    const met = getEffectiveMet(option.id, focus);
    const kcal = Math.round(((met * 3.5 * weightKg) / 200) * safeDuration);
    return {
      id: option.id,
      label: option.label,
      met,
      kcal,
    };
  });

  return {
    weightKg: roundTo(weightKg, 1),
    durationMin: safeDuration,
    effectiveMet,
    kcalPerMin: roundTo(kcalPerMinRaw, 1),
    totalKcal,
    rangeLowKcal,
    rangeHighKcal,
    weeklyKcal: totalKcal * safeSessions,
    sessionsPerWeek: safeSessions,
    comparisonByIntensity,
  };
}
