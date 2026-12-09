// ---------------------------------------------------------------------------
// Static option lists for the onboarding questionnaire. The labels must match
// the values the backend validates (see backend/src/server.js).
// ---------------------------------------------------------------------------

import type { ActivityLevel, ExperienceLevel, Motivation } from '../types';

export interface QuestionOption<T extends string> {
  value: T;
  label: string;
  /** Optional supporting line shown under the label. */
  description?: string;
  icon: string;
}

export const MOTIVATIONS: QuestionOption<Motivation>[] = [
  { value: 'Lose Fat', label: 'Lose Fat', icon: '⚖️' },
  { value: 'Build Muscle', label: 'Build Muscle', icon: '💪' },
  { value: 'Get Stronger', label: 'Get Stronger', icon: '🏋️' },
  { value: 'All', label: 'All', icon: '🎯' },
  { value: 'Other', label: 'Other', icon: '✨' },
];

export const EXPERIENCE_LEVELS: QuestionOption<ExperienceLevel>[] = [
  {
    value: 'Beginner',
    label: 'Beginner',
    description: "I'm new or have only tried it for a bit",
    icon: '📶',
  },
  {
    value: 'Intermediate',
    label: 'Intermediate',
    description: "I've lifted weights before",
    icon: '📶',
  },
  {
    value: 'Advanced',
    label: 'Advanced',
    description: "I've stuck to a balanced routine for years",
    icon: '📶',
  },
];

export const ACTIVITY_LEVELS: QuestionOption<ActivityLevel>[] = [
  {
    value: 'Sedentary',
    label: 'Sedentary',
    description: 'Little or no exercise, Office job',
    icon: '📊',
  },
  {
    value: 'Light Active',
    label: 'Light Active',
    description: 'Light exercise / sports 1-2 days/week',
    icon: '📊',
  },
  {
    value: 'Moderate Active',
    label: 'Moderate Active',
    description: 'Moderate exercise / sports 6-7 days/week',
    icon: '📊',
  },
  {
    value: 'Very Active',
    label: 'Very Active',
    description: 'Hard exercise every day',
    icon: '📊',
  },
  {
    value: 'Extra Active',
    label: 'Extra Active',
    description: 'Hard exercise 2 or more times per day',
    icon: '📊',
  },
];
