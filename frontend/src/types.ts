// ---------------------------------------------------------------------------
// Shared domain types for the Personal Fitness Planner frontend.
// These mirror the database schema described in the project spec so that the
// Phase 2 backend can reuse the exact same shapes.
// ---------------------------------------------------------------------------

/** Fitness goal selected by the user on the My Plan page. */
export type Goal =
  | 'weight-loss'
  | 'muscle-building'
  | 'general-fitness'
  | 'flexibility'
  | 'endurance';

/** Equipment the user has access to. */
export type Equipment = 'none' | 'dumbbells' | 'resistance-bands' | 'full-gym';

/** Exercise categories shown in the Exercise Library. */
export type Category = 'Cardio' | 'Strength' | 'Flexibility' | 'Core';

/** Difficulty levels used across the app. */
export type Difficulty = 'Beginner' | 'Intermediate' | 'Advanced';

// ---------------------------------------------------------------------------
// Anatomy / muscle selection.
// ---------------------------------------------------------------------------

/**
 * Logical muscle identifiers. A single muscle may have a shape on the front
 * view, the back view, or both (see `MUSCLE_VIEWS` in `data/anatomy.ts`).
 */
export type MuscleId =
  // Front
  | 'pectorals'
  | 'rectus_abdominis'
  | 'obliques'
  | 'biceps'
  | 'quadriceps'
  | 'adductors'
  | 'deltoid_front'
  // Back
  | 'traps'
  | 'rhomboids'
  | 'lats'
  | 'lower_back'
  | 'triceps'
  | 'gluteus_maximus'
  | 'gluteus_medius'
  | 'hamstrings'
  | 'deltoid_rear'
  // Both views
  | 'deltoid_side'
  | 'forearms'
  | 'calves';

/** Selectable focus areas. `full_body` is derived, never stored as a "real" group. */
export type MuscleGroup =
  | 'abs'
  | 'arms'
  | 'back'
  | 'chest'
  | 'glutes'
  | 'legs'
  | 'shoulder'
  | 'full_body';

/** A saved onboarding focus area (same union as a muscle group). */
export type FocusArea = MuscleGroup;

/** Days of the week. Order matters for rendering the weekly schedule. */
export type DayOfWeek = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';

/** An exercise definition from the library (maps to the `exercises` table). */
export interface Exercise {
  id: string;
  name: string;
  category: Category;
  /** Primary equipment required. `none` means bodyweight only. */
  equipment: Equipment;
  /** Optional secondary equipment so an exercise can match several setups. */
  equipmentAlt?: Equipment[];
  difficulty: Difficulty;
  instructions: string;
  /** Human readable recommendation, e.g. "3 sets x 12 reps" or "20 minutes". */
  recommendation: string;
  /** Default reps used when the exercise is added to a plan or log. */
  defaultReps: number;
  /** Default duration in seconds used when added to a plan or log. */
  defaultDurationSec: number;
  /** Rough duration of the whole exercise in minutes (used for scheduling). */
  estimatedMinutes: number;
  /** Which goals this exercise suits. Empty means "suits every goal". */
  goals: Goal[];
  /** Muscles the exercise primarily trains (drives the muscle map). */
  primaryMuscles?: MuscleId[];
  /** Muscles the exercise works secondarily (shown slightly dimmer). */
  secondaryMuscles?: MuscleId[];
}

/** A single activity inside a plan day (maps to the `sets` table). */
export interface PlanActivity {
  id: string;
  exerciseId: string;
  name: string;
  category: Category;
  /** Planned duration of the whole activity in minutes. */
  durationMin: number;
  sets: number;
  reps: number;
  /** Display string, e.g. "3 x 12 reps". */
  target: string;
  completed: boolean;
}

/** One day of the weekly schedule. */
export interface PlanDay {
  day: DayOfWeek;
  isRest: boolean;
  /** Optional label, e.g. "Rest & Recovery" or a focus like "Upper Body". */
  label: string;
  activities: PlanActivity[];
}

/** A logged workout record (maps to `workouts` + `sets`). */
export interface LogEntry {
  id: string;
  /** ISO date string, YYYY-MM-DD. */
  date: string;
  exerciseId: string;
  exerciseName: string;
  reps: number;
  durationSeconds: number;
  completed: boolean;
  notes: string;
  createdAt: string;
}

/** User preferences (maps to the `preferences` table). */
export interface Preferences {
  goal: Goal;
  days: DayOfWeek[];
  equipment: Equipment[];
  /** Total minutes the user wants to spend per session. */
  minutesPerSession: number;
}

/** Simple toast messages for success / error feedback. */
export interface Toast {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

// ---------------------------------------------------------------------------
// Onboarding questionnaire (stored by the backend in an Excel workbook).
// ---------------------------------------------------------------------------

/** "Choose your motivation" answer. */
export type Motivation = 'Lose Fat' | 'Build Muscle' | 'Get Stronger' | 'All' | 'Other';

/** "What is your experience level?" answer. */
export type ExperienceLevel = 'Beginner' | 'Intermediate' | 'Advanced';

/** "How active are you currently?" answer. */
export type ActivityLevel =
  | 'Sedentary'
  | 'Light Active'
  | 'Moderate Active'
  | 'Very Active'
  | 'Extra Active';

/** Payload posted to `POST /api/users` when onboarding is submitted. */
export interface OnboardingSubmission {
  fullName: string;
  motivation: Motivation;
  experienceLevel: ExperienceLevel;
  activityLevel: ActivityLevel;
  /** Number of training days per week (1-7). */
  daysPerWeek: number;
  /** Session length in minutes. */
  sessionDuration: number;
  /** Focus areas chosen in the "Focus areas" step (Full Body = all 7 groups). */
  focusAreas: FocusArea[];
}

/** A user record as stored/returned by the backend (one row in users.xlsx). */
export interface UserRecord extends OnboardingSubmission {
  /** Unique ID generated by the backend, e.g. "FP-000001". */
  userId: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// Authentication & per-user fitness data types.
// ---------------------------------------------------------------------------

/** Sanitized authenticated user profile returned by `/api/auth/*`. */
export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  createdAt: string;
  updatedAt: string;
  onboardingCompleted: boolean;
}

export interface SignupPayload {
  fullName: string;
  email: string;
  password: string;
  confirmPassword: string;
  acceptedTerms: boolean;
}

export interface LoginPayload {
  email: string;
  password: string;
  rememberMe: boolean;
}

export interface ResetPasswordPayload {
  token: string;
  password: string;
  confirmPassword: string;
}

export interface FitnessStatePayload {
  preferences: Preferences;
  plan: PlanDay[];
  log: LogEntry[];
  variant: number;
  planSummary?: string;
  onboardingProfile?: UserRecord | null;
}

export type ChatRole = 'user' | 'assistant';

export interface ChatMessage {
  id: string;
  role: ChatRole;
  text: string;
  createdAt: string;
}

export interface ChatResponsePayload {
  reply: string;
  toolsUsed: string[];
  planUpdated: boolean;
}

export interface ExerciseFinderRequest {
  query: string;
  muscleGroup?: MuscleGroup | 'All';
  equipment?: Equipment | 'All';
  difficulty?: Difficulty | 'All';
  category?: Category | 'All';
}

export interface ExerciseRecommendation {
  exerciseId: string;
  matchReason: string;
  suggestedSetsReps: string;
  coachTip: string;
}

export interface ExerciseFinderResponse {
  summary: string;
  mode: 'ai' | 'smart-match';
  recommendations: ExerciseRecommendation[];
}

