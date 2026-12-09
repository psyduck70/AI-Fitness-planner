import { describe, expect, it } from 'vitest';
import {
  adjustSeconds,
  clampRestSeconds,
  computeRemainingSeconds,
  formatRestTime,
} from './restTimer';

describe('rest timer logic', () => {
  it('formats seconds into zero-padded MM:SS display', () => {
    expect(formatRestTime(0)).toBe('00:00');
    expect(formatRestTime(45)).toBe('00:45');
    expect(formatRestTime(60)).toBe('01:00');
    expect(formatRestTime(150)).toBe('02:30');
    expect(formatRestTime(-5)).toBe('00:00');
  });

  it('clamps preset/custom rest durations to valid physiological bounds', () => {
    expect(clampRestSeconds(1)).toBe(5);
    expect(clampRestSeconds(90)).toBe(90);
    expect(clampRestSeconds(1200)).toBe(600);
    expect(clampRestSeconds(Number.NaN)).toBe(60);
  });

  it('computes wall-clock remaining seconds accurately and clamps adjustments', () => {
    const start = 1_000_000;
    const end = start + 60_000;

    expect(computeRemainingSeconds(end, start)).toBe(60);
    expect(computeRemainingSeconds(end, start + 15_200)).toBe(45);
    expect(computeRemainingSeconds(end, start + 65_000)).toBe(0);
    expect(computeRemainingSeconds(null, start)).toBe(0);

    expect(adjustSeconds(30, 15)).toBe(45);
    expect(adjustSeconds(10, -15)).toBe(0);
    expect(adjustSeconds(595, 15)).toBe(600);
  });
});
