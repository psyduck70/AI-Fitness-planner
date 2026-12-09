// ---------------------------------------------------------------------------
// Interactive Rest Timer Widget
// Helps users time recovery breaks between sets across Active Plan & Workout Log.
// Persists running timer state in localStorage so switching pages keeps the
// exact countdown active without losing progress.
// ---------------------------------------------------------------------------

import { useCallback, useEffect, useState } from 'react';
import { useOptionalApp } from '../context/AppContext';
import {
  DEFAULT_REST_SECONDS,
  MAX_REST_SECONDS,
  MIN_REST_SECONDS,
  REST_PRESETS,
  adjustSeconds,
  clampRestSeconds,
  computeRemainingSeconds,
  formatRestTime,
  playRestCompleteChime,
} from '../logic/restTimer';
import {
  CheckCircleIcon,
  PauseIcon,
  PlayIcon,
  RefreshIcon,
  VolumeIcon,
  VolumeOffIcon,
} from './Icons';
import { Button, Chip, ProgressRing, SectionHeader } from './ui';
import { Card } from './ui';

const STORAGE_KEY = 'fitplanner:rest-timer:v1';
const SYNC_EVENT = 'fitplanner:rest-timer-sync';

type TimerStatus = 'idle' | 'running' | 'paused' | 'done';

interface PersistedTimerState {
  targetSeconds: number;
  status: TimerStatus;
  endTimestampMs: number | null;
  pausedRemainingSeconds: number;
  completedSets: number;
  soundEnabled: boolean;
}

const DEFAULT_STATE: PersistedTimerState = {
  targetSeconds: DEFAULT_REST_SECONDS,
  status: 'idle',
  endTimestampMs: null,
  pausedRemainingSeconds: DEFAULT_REST_SECONDS,
  completedSets: 0,
  soundEnabled: true,
};

function loadTimerState(): PersistedTimerState {
  if (typeof window === 'undefined') return DEFAULT_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATE;
    const parsed = JSON.parse(raw) as Partial<PersistedTimerState>;
    const targetSeconds = clampRestSeconds(parsed.targetSeconds ?? DEFAULT_REST_SECONDS);
    const status: TimerStatus =
      parsed.status === 'running' ||
      parsed.status === 'paused' ||
      parsed.status === 'done' ||
      parsed.status === 'idle'
        ? parsed.status
        : 'idle';
    const endTimestampMs =
      typeof parsed.endTimestampMs === 'number' && Number.isFinite(parsed.endTimestampMs)
        ? parsed.endTimestampMs
        : null;
    const pausedRemainingSeconds =
      typeof parsed.pausedRemainingSeconds === 'number' &&
      Number.isFinite(parsed.pausedRemainingSeconds)
        ? Math.max(0, Math.round(parsed.pausedRemainingSeconds))
        : targetSeconds;
    const completedSets =
      typeof parsed.completedSets === 'number' && Number.isFinite(parsed.completedSets)
        ? Math.max(0, Math.round(parsed.completedSets))
        : 0;
    const soundEnabled = typeof parsed.soundEnabled === 'boolean' ? parsed.soundEnabled : true;

    if (status === 'running' && endTimestampMs !== null) {
      const rem = computeRemainingSeconds(endTimestampMs);
      if (rem === 0) {
        return {
          targetSeconds,
          status: 'done',
          endTimestampMs: null,
          pausedRemainingSeconds: 0,
          completedSets,
          soundEnabled,
        };
      }
    }

    return {
      targetSeconds,
      status,
      endTimestampMs,
      pausedRemainingSeconds,
      completedSets,
      soundEnabled,
    };
  } catch {
    return DEFAULT_STATE;
  }
}

export interface RestTimerProps {
  /** Optional active exercise or focus label (e.g. from Today's Workout). */
  contextLabel?: string;
  className?: string;
}

export function RestTimer({ contextLabel, className = '' }: RestTimerProps) {
  const app = useOptionalApp();
  const [timer, setTimer] = useState<PersistedTimerState>(loadTimerState);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [customInput, setCustomInput] = useState<string>(() => String(loadTimerState().targetSeconds));

  const persist = useCallback((next: PersistedTimerState) => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(SYNC_EVENT, { detail: next }));
    } catch {
      // Ignore storage errors gracefully.
    }
  }, []);

  const commitState = useCallback(
    (updater: (prev: PersistedTimerState) => PersistedTimerState) => {
      setTimer((prev) => {
        const next = updater(prev);
        persist(next);
        return next;
      });
    },
    [persist],
  );

  // Sync if another mounted instance or tab updates the timer.
  useEffect(() => {
    const onSync = (event: Event) => {
      const custom = event as CustomEvent<PersistedTimerState>;
      if (custom.detail) {
        setTimer(custom.detail);
      }
    };
    window.addEventListener(SYNC_EVENT, onSync);
    return () => window.removeEventListener(SYNC_EVENT, onSync);
  }, []);

  // Tick every 250ms while running so display aligns cleanly with wall clock.
  useEffect(() => {
    if (timer.status !== 'running') return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 250);
    return () => window.clearInterval(id);
  }, [timer.status]);

  const remainingSeconds =
    timer.status === 'running'
      ? computeRemainingSeconds(timer.endTimestampMs, nowMs)
      : timer.status === 'done'
        ? 0
        : timer.status === 'paused'
          ? timer.pausedRemainingSeconds
          : timer.targetSeconds;

  // Transition running -> done cleanly when countdown reaches 0.
  useEffect(() => {
    if (timer.status !== 'running') return;
    if (remainingSeconds > 0) return;

    if (timer.soundEnabled) {
      playRestCompleteChime();
    }
    app?.pushToast('success', 'Rest break complete — ready for your next set.');

    commitState((prev) => ({
      ...prev,
      status: 'done',
      endTimestampMs: null,
      pausedRemainingSeconds: 0,
      completedSets: prev.completedSets + 1,
    }));
  }, [app, commitState, remainingSeconds, timer.soundEnabled, timer.status]);

  const handleSelectPreset = (seconds: number) => {
    const clamped = clampRestSeconds(seconds);
    setCustomInput(String(clamped));
    const endMs = Date.now() + clamped * 1000;
    setNowMs(Date.now());
    commitState((prev) => ({
      ...prev,
      targetSeconds: clamped,
      status: 'running',
      endTimestampMs: endMs,
      pausedRemainingSeconds: clamped,
    }));
  };

  const handleApplyTargetOnly = (seconds: number) => {
    const clamped = clampRestSeconds(seconds);
    setCustomInput(String(clamped));
    commitState((prev) => ({
      ...prev,
      targetSeconds: clamped,
      status: 'idle',
      endTimestampMs: null,
      pausedRemainingSeconds: clamped,
    }));
  };

  const handleStartOrResume = () => {
    const baseSeconds =
      timer.status === 'paused' && timer.pausedRemainingSeconds > 0
        ? timer.pausedRemainingSeconds
        : timer.targetSeconds;
    const now = Date.now();
    setNowMs(now);
    commitState((prev) => ({
      ...prev,
      status: 'running',
      endTimestampMs: now + baseSeconds * 1000,
      pausedRemainingSeconds: baseSeconds,
    }));
  };

  const handlePause = () => {
    const rem = computeRemainingSeconds(timer.endTimestampMs, Date.now());
    commitState((prev) => ({
      ...prev,
      status: 'paused',
      endTimestampMs: null,
      pausedRemainingSeconds: rem,
    }));
  };

  const handleReset = () => {
    commitState((prev) => ({
      ...prev,
      status: 'idle',
      endTimestampMs: null,
      pausedRemainingSeconds: prev.targetSeconds,
    }));
  };

  const handleAdjustRemaining = (delta: number) => {
    const now = Date.now();
    if (timer.status === 'running') {
      const currentRem = computeRemainingSeconds(timer.endTimestampMs, now);
      const nextRem = Math.max(5, adjustSeconds(currentRem, delta));
      setNowMs(now);
      commitState((prev) => ({
        ...prev,
        targetSeconds: Math.max(prev.targetSeconds, nextRem),
        endTimestampMs: now + nextRem * 1000,
        pausedRemainingSeconds: nextRem,
      }));
      return;
    }

    const base = timer.status === 'paused' ? timer.pausedRemainingSeconds : timer.targetSeconds;
    const nextSeconds = clampRestSeconds(adjustSeconds(base, delta));
    setCustomInput(String(nextSeconds));
    commitState((prev) => ({
      ...prev,
      targetSeconds: timer.status === 'paused' ? prev.targetSeconds : nextSeconds,
      pausedRemainingSeconds: nextSeconds,
      status: timer.status === 'done' ? 'idle' : timer.status,
    }));
  };

  const handleLogSetAndRestart = () => {
    const now = Date.now();
    setNowMs(now);
    commitState((prev) => ({
      ...prev,
      completedSets: prev.status === 'done' ? prev.completedSets : prev.completedSets + 1,
      status: 'running',
      endTimestampMs: now + prev.targetSeconds * 1000,
      pausedRemainingSeconds: prev.targetSeconds,
    }));
  };

  const handleToggleSound = () => {
    commitState((prev) => ({
      ...prev,
      soundEnabled: !prev.soundEnabled,
    }));
  };

  const handleResetSets = () => {
    commitState((prev) => ({
      ...prev,
      completedSets: 0,
    }));
  };

  const ringProgress =
    timer.targetSeconds <= 0
      ? 0
      : timer.status === 'done'
        ? 100
        : Math.round((remainingSeconds / timer.targetSeconds) * 100);

  const statusText =
    timer.status === 'running'
      ? 'Resting'
      : timer.status === 'paused'
        ? 'Paused'
        : timer.status === 'done'
          ? 'Time is up'
          : 'Ready';

  const subtitle = contextLabel
    ? `Time your recovery breaks between sets · ${contextLabel}`
    : 'Time your recovery breaks between sets and keep consistent pacing.';

  return (
    <Card className={`rest-timer-card ${className}`.trim()}>
      <SectionHeader
        title="Rest Timer"
        subtitle={subtitle}
        action={
          <div className="rest-timer-header-meta">
            <span className="rest-timer-set-count" data-testid="rest-set-count">
              {timer.completedSets} rest{timer.completedSets === 1 ? '' : 's'} done
            </span>
            {timer.completedSets > 0 && (
              <button
                type="button"
                className="rest-timer-clear-sets"
                onClick={handleResetSets}
                title="Reset completed rest counter"
              >
                Clear
              </button>
            )}
            <button
              type="button"
              className={`rest-timer-sound-btn${timer.soundEnabled ? ' active' : ''}`}
              onClick={handleToggleSound}
              aria-pressed={timer.soundEnabled}
              title={timer.soundEnabled ? 'Mute completion chime' : 'Enable completion chime'}
            >
              {timer.soundEnabled ? <VolumeIcon size={14} /> : <VolumeOffIcon size={14} />}
              <span>{timer.soundEnabled ? 'Chime on' : 'Muted'}</span>
            </button>
          </div>
        }
      />

      <div className="rest-timer-grid">
        {/* --------------------- Countdown Display Panel --------------------- */}
        <div
          className={`rest-timer-display${timer.status === 'done' ? ' rest-timer-display-done' : ''}`}
          aria-live="polite"
        >
          <ProgressRing
            value={ringProgress}
            size={136}
            stroke={9}
            label={formatRestTime(remainingSeconds)}
            sublabel={statusText}
          />

          <div className="rest-timer-nudge-row">
            <button
              type="button"
              className="rest-timer-nudge-btn"
              onClick={() => handleAdjustRemaining(-15)}
              aria-label="Subtract 15 seconds"
            >
              -15s
            </button>
            <button
              type="button"
              className="rest-timer-nudge-btn"
              onClick={() => handleAdjustRemaining(15)}
              aria-label="Add 15 seconds"
            >
              +15s
            </button>
          </div>

          {timer.status === 'done' && (
            <div className="rest-timer-done-msg">
              <CheckCircleIcon size={15} />
              <span>Rest complete — ready for your next set</span>
            </div>
          )}
        </div>

        {/* ------------------------- Controls Panel -------------------------- */}
        <div className="rest-timer-controls">
          <div className="rest-timer-block">
            <span className="rest-timer-label">Quick rest presets (starts immediately)</span>
            <div className="chip-row">
              {REST_PRESETS.map((preset) => (
                <Chip
                  key={preset.seconds}
                  active={timer.targetSeconds === preset.seconds}
                  title={preset.hint}
                  onClick={() => handleSelectPreset(preset.seconds)}
                >
                  {preset.label}
                </Chip>
              ))}
            </div>
          </div>

          <div className="rest-timer-custom-row">
            <label className="rest-timer-label" htmlFor="rest-timer-custom-seconds">
              Custom rest (seconds)
            </label>
            <div className="rest-timer-custom-controls">
              <input
                id="rest-timer-custom-seconds"
                type="number"
                min={MIN_REST_SECONDS}
                max={MAX_REST_SECONDS}
                step={5}
                className="input rest-timer-custom-input"
                value={customInput}
                onChange={(e) => {
                  const val = e.target.value;
                  setCustomInput(val);
                  const num = Number(val);
                  if (Number.isFinite(num) && num >= MIN_REST_SECONDS && num <= MAX_REST_SECONDS) {
                    handleApplyTargetOnly(num);
                  }
                }}
              />
              <Button
                variant="secondary"
                size="sm"
                onClick={() => handleSelectPreset(Number(customInput) || DEFAULT_REST_SECONDS)}
              >
                Set &amp; start
              </Button>
            </div>
          </div>

          <div className="rest-timer-actions">
            {timer.status === 'running' ? (
              <Button variant="primary" icon={<PauseIcon size={15} />} onClick={handlePause}>
                Pause
              </Button>
            ) : (
              <Button variant="primary" icon={<PlayIcon size={15} />} onClick={handleStartOrResume}>
                {timer.status === 'paused'
                  ? 'Resume'
                  : timer.status === 'done'
                    ? 'Restart rest'
                    : 'Start rest'}
              </Button>
            )}

            <Button
              variant="secondary"
              icon={<RefreshIcon size={15} />}
              onClick={handleReset}
              disabled={timer.status === 'idle' && remainingSeconds === timer.targetSeconds}
            >
              Reset
            </Button>

            <Button
              variant="ghost"
              icon={<CheckCircleIcon size={15} />}
              onClick={handleLogSetAndRestart}
            >
              Next set rest
            </Button>
          </div>
        </div>
      </div>
    </Card>
  );
}
