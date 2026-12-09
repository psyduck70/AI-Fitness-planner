import { describe, expect, it } from 'vitest';
import {
  clampDuration,
  convertWeight,
  estimateCalories,
  getEffectiveMet,
  toWeightKg,
} from './calories';

describe('calorie burn estimator logic', () => {
  it('computes expected MET-based calories for moderate mixed workout', () => {
    // 5.0 MET * 3.5 * 70 kg / 200 = 6.125 kcal/min -> 40 min = 245 kcal
    const result = estimateCalories({
      durationMin: 40,
      weight: 70,
      unit: 'kg',
      intensity: 'moderate',
      focus: 'balanced',
      sessionsPerWeek: 4,
    });

    expect(result.effectiveMet).toBe(5.0);
    expect(result.kcalPerMin).toBe(6.1);
    expect(result.totalKcal).toBe(245);
    expect(result.weeklyKcal).toBe(980);
    expect(result.rangeLowKcal).toBeLessThan(result.totalKcal);
    expect(result.rangeHighKcal).toBeGreaterThan(result.totalKcal);
    expect(result.comparisonByIntensity).toHaveLength(4);
  });

  it('scales correctly between kg and lbs for equivalent body mass', () => {
    const kgResult = estimateCalories({
      durationMin: 30,
      weight: 70,
      unit: 'kg',
      intensity: 'vigorous',
      focus: 'cardio',
    });
    const lbsEquivalent = convertWeight(70, 'kg', 'lbs');
    const lbsResult = estimateCalories({
      durationMin: 30,
      weight: lbsEquivalent,
      unit: 'lbs',
      intensity: 'vigorous',
      focus: 'cardio',
    });

    expect(lbsEquivalent).toBe(154);
    expect(Math.abs(kgResult.totalKcal - lbsResult.totalKcal)).toBeLessThanOrEqual(3);
  });

  it('adjusts MET cleanly across workout focus and intensity tiers', () => {
    const mobilityLight = getEffectiveMet('light', 'flexibility');
    const cardioHiit = getEffectiveMet('hiit', 'cardio');

    expect(mobilityLight).toBe(2.3);
    expect(cardioHiit).toBe(11.8);
    expect(cardioHiit).toBeGreaterThan(mobilityLight);
  });

  it('handles invalid, negative, and extreme edge inputs without NaN', () => {
    expect(toWeightKg(Number.NaN, 'kg')).toBe(70);
    expect(toWeightKg(-10, 'lbs')).toBe(70);
    expect(clampDuration(Number.NaN)).toBe(0);
    expect(clampDuration(999)).toBe(300);

    const zeroDuration = estimateCalories({
      durationMin: 0,
      weight: -5,
      unit: 'kg',
      intensity: 'moderate',
      focus: 'strength',
      sessionsPerWeek: 0,
    });

    expect(zeroDuration.totalKcal).toBe(0);
    expect(zeroDuration.weeklyKcal).toBe(0);
    expect(zeroDuration.sessionsPerWeek).toBe(1);
    expect(Number.isNaN(zeroDuration.kcalPerMin)).toBe(false);
  });
});
