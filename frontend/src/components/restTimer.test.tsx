import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RestTimer } from './RestTimer';

describe('RestTimer component', () => {
  beforeEach(() => {
    window.localStorage.clear();
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-09T10:00:00.000Z'));
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('starts, counts down, pauses, resumes, and resets cleanly', () => {
    render(<RestTimer contextLabel="Upper Body" />);

    expect(screen.getByText('01:00')).toBeInTheDocument();
    expect(screen.getByText('Ready')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Start rest' }));
    expect(screen.getByText('Resting')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(10_000);
    });
    expect(screen.getByText('00:50')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Pause' }));
    expect(screen.getByText('Paused')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(5_000);
    });
    expect(screen.getByText('00:50')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Reset' }));
    expect(screen.getByText('01:00')).toBeInTheDocument();
    expect(screen.getByText('Ready')).toBeInTheDocument();
  });

  it('switches presets, adjusts +/-15s, and marks rest complete at 00:00', () => {
    render(<RestTimer />);

    fireEvent.click(screen.getByRole('button', { name: '30s' }));
    expect(screen.getByText('00:30')).toBeInTheDocument();
    expect(screen.getByText('Resting')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Subtract 15 seconds' }));
    expect(screen.getByText('00:15')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Add 15 seconds' }));
    expect(screen.getByText('00:30')).toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(30_250);
    });
    expect(screen.getByText('00:00')).toBeInTheDocument();
    expect(screen.getByText('Rest complete — ready for your next set')).toBeInTheDocument();
    expect(screen.getByTestId('rest-set-count')).toHaveTextContent('1 rest done');
  });

  it('toggles sound preference and increments completed rests on Next set rest', () => {
    render(<RestTimer />);

    const soundBtn = screen.getByRole('button', { name: /Chime on/i });
    expect(soundBtn).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(soundBtn);
    expect(screen.getByRole('button', { name: /Muted/i })).toHaveAttribute('aria-pressed', 'false');

    fireEvent.click(screen.getByRole('button', { name: 'Next set rest' }));
    expect(screen.getByTestId('rest-set-count')).toHaveTextContent('1 rest done');
    expect(screen.getByText('Resting')).toBeInTheDocument();
  });
});
