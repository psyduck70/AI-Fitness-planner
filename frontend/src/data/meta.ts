// ---------------------------------------------------------------------------
// Static metadata: the selectable options (goals, equipment, days, categories)
// and small display helpers used across the app.
// ---------------------------------------------------------------------------

import type { Category, DayOfWeek, Difficulty, Equipment, Goal } from '../types';

export interface Option<T extends string> {
  value: T;
  label: string;
  /** Emoji icon kept as plain text so no icon font/library is required. */
  icon: string;
  description?: string;
}

export const GOALS: Option<Goal>[] = [
  {
    value: 'weight-loss',
    label: 'Weight Loss',
    icon: '🔥',
    description: 'Higher cardio volume to help burn calories.',
  },
  {
    value: 'muscle-building',
    label: 'Muscle Building',
    icon: '💪',
    description: 'Strength-focused work with more sets and reps.',
  },
  {
    value: 'general-fitness',
    label: 'General Fitness',
    icon: '🎯',
    description: 'A balanced mix of cardio and strength.',
  },
  {
    value: 'flexibility',
    label: 'Flexibility',
    icon: '🧘',
    description: 'Mobility and stretching to improve range of motion.',
  },
  {
    value: 'endurance',
    label: 'Endurance',
    icon: '🏃',
    description: 'Longer, steady sessions to build stamina.',
  },
];

export const EQUIPMENT: Option<Equipment>[] = [
  { value: 'none', label: 'No Equipment', icon: '🤸', description: 'Bodyweight training only.' },
  { value: 'dumbbells', label: 'Dumbbells', icon: '🏋️', description: 'A pair of adjustable dumbbells.' },
  {
    value: 'resistance-bands',
    label: 'Resistance Bands',
    icon: '🎗️',
    description: 'Elastic bands / tubes.',
  },
  { value: 'full-gym', label: 'Full Gym', icon: '🏟️', description: 'Access to machines and free weights.' },
];

export const DAYS: Option<DayOfWeek>[] = [
  { value: 'Mon', label: 'Monday', icon: 'Mon' },
  { value: 'Tue', label: 'Tuesday', icon: 'Tue' },
  { value: 'Wed', label: 'Wednesday', icon: 'Wed' },
  { value: 'Thu', label: 'Thursday', icon: 'Thu' },
  { value: 'Fri', label: 'Friday', icon: 'Fri' },
  { value: 'Sat', label: 'Saturday', icon: 'Sat' },
  { value: 'Sun', label: 'Sunday', icon: 'Sun' },
];

export const CATEGORIES: Category[] = ['Cardio', 'Strength', 'Flexibility', 'Core'];

export const DIFFICULTIES: Difficulty[] = ['Beginner', 'Intermediate', 'Advanced'];

/** Icon per exercise category, used on cards and filters. */
export const CATEGORY_ICON: Record<Category, string> = {
  Cardio: '❤️',
  Strength: '🏋️',
  Flexibility: '🤸',
  Core: '🎯',
};

/** Short focus label used when naming a generated training day. */
export const GOAL_DAY_LABEL: Record<Goal, string> = {
  'weight-loss': 'Fat Burn',
  'muscle-building': 'Strength',
  'general-fitness': 'Full Body',
  flexibility: 'Mobility',
  endurance: 'Endurance',
};

/** Look up a label for any option value, falling back to the raw value. */
export function labelOf<T extends string>(options: Option<T>[], value: T): string {
  return options.find((o) => o.value === value)?.label ?? value;
}

export function iconOf<T extends string>(options: Option<T>[], value: T): string {
  return options.find((o) => o.value === value)?.icon ?? '•';
}
