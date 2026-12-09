// ---------------------------------------------------------------------------
// Rest Timer domain logic & formatting helpers.
// Wall-clock timestamp math prevents drift if the browser tab is throttled.
// ---------------------------------------------------------------------------

export const REST_PRESETS = [
  { seconds: 30, label: '30s', hint: 'Quick / circuit' },
  { seconds: 45, label: '45s', hint: 'Hypertrophy' },
  { seconds: 60, label: '60s', hint: 'Standard' },
  { seconds: 90, label: '90s', hint: 'Strength' },
  { seconds: 120, label: '2m', hint: 'Heavy sets' },
  { seconds: 180, label: '3m', hint: 'Peak lift' },
] as const;

export const DEFAULT_REST_SECONDS = 60;
export const MIN_REST_SECONDS = 5;
export const MAX_REST_SECONDS = 600;

export function clampRestSeconds(seconds: number): number {
  if (!Number.isFinite(seconds)) return DEFAULT_REST_SECONDS;
  return Math.min(MAX_REST_SECONDS, Math.max(MIN_REST_SECONDS, Math.round(seconds)));
}

export function formatRestTime(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(Number.isFinite(totalSeconds) ? totalSeconds : 0));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function computeRemainingSeconds(endTimestampMs: number | null, nowMs: number = Date.now()): number {
  if (endTimestampMs === null || !Number.isFinite(endTimestampMs)) return 0;
  return Math.max(0, Math.ceil((endTimestampMs - nowMs) / 1000));
}

export function adjustSeconds(currentSeconds: number, delta: number): number {
  if (!Number.isFinite(currentSeconds)) return DEFAULT_REST_SECONDS;
  return Math.min(MAX_REST_SECONDS, Math.max(0, Math.round(currentSeconds + delta)));
}

export function playRestCompleteChime(): void {
  if (typeof window === 'undefined') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const notes = [587.33, 880]; // D5 -> A5 calm studio chime
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.16);
      gain.gain.setValueAtTime(0.0001, now + idx * 0.16);
      gain.gain.exponentialRampToValueAtTime(0.14, now + idx * 0.16 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.16 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.16);
      osc.stop(now + idx * 0.16 + 0.38);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 900);
  } catch {
    // Ignore autoplay/Web Audio restrictions gracefully.
  }
}
