import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { CalorieBurnEstimator } from './CalorieBurnEstimator';

describe('CalorieBurnEstimator', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  afterEach(() => {
    cleanup();
  });

  it('updates calorie burn immediately when duration, weight, and intensity change', () => {
    render(<CalorieBurnEstimator defaultDurationMin={40} sessionsPerWeek={3} />);

    // Baseline: 70 kg, 40 min, moderate (5.0 MET) -> 245 kcal, weekly 735 kcal
    expect(screen.getByTestId('calorie-total')).toHaveTextContent('245');
    expect(screen.getByTestId('calorie-weekly')).toHaveTextContent('735 kcal / wk');

    // Change intensity to Vigorous (8.0 MET -> 392 kcal)
    fireEvent.click(screen.getByRole('button', { name: /Vigorous/i }));
    expect(screen.getByTestId('calorie-total')).toHaveTextContent('392');

    // Change duration via quick chip to 60m -> 588 kcal
    fireEvent.click(screen.getByRole('button', { name: '60m' }));
    expect(screen.getByTestId('calorie-total')).toHaveTextContent('588');

    // Change body weight to 80 kg -> 672 kcal
    const weightInput = screen.getByLabelText('Body weight');
    fireEvent.change(weightInput, { target: { value: '80' } });
    expect(screen.getByTestId('calorie-total')).toHaveTextContent('672');
  });

  it('converts weight smoothly when toggling between kg and lbs', () => {
    render(<CalorieBurnEstimator defaultDurationMin={30} sessionsPerWeek={4} />);

    const weightInput = screen.getByLabelText('Body weight') as HTMLInputElement;
    expect(weightInput.value).toBe('70');

    fireEvent.click(screen.getByRole('button', { name: 'lbs' }));
    expect(weightInput.value).toBe('154');
    // 30 min moderate at 154 lbs (~69.85 kg) = ~183 kcal
    expect(screen.getByTestId('calorie-total')).toHaveTextContent('183');

    fireEvent.click(screen.getByRole('button', { name: 'kg' }));
    expect(Number(weightInput.value)).toBeCloseTo(69.9, 1);
  });

  it('adjusts estimated burn when switching workout style and handles invalid duration cleanly', () => {
    render(<CalorieBurnEstimator defaultDurationMin={45} sessionsPerWeek={3} />);

    const baseline = Number(screen.getByTestId('calorie-total').textContent?.replace(/,/g, ''));
    fireEvent.click(screen.getByRole('button', { name: 'Cardio' }));
    const cardioBurn = Number(screen.getByTestId('calorie-total').textContent?.replace(/,/g, ''));
    expect(cardioBurn).toBeGreaterThan(baseline);

    const durationInput = screen.getByLabelText('Workout duration');
    fireEvent.change(durationInput, { target: { value: '' } });
    expect(screen.getByTestId('calorie-total')).toHaveTextContent('0');
  });
});
