// ---------------------------------------------------------------------------
// Default preferences and initial schedule builder for newly registered users.
// ---------------------------------------------------------------------------

const DAY_ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const DAY_PRESETS = {
  1: ['Wed'],
  2: ['Tue', 'Fri'],
  3: ['Mon', 'Wed', 'Fri'],
  4: ['Mon', 'Tue', 'Thu', 'Fri'],
  5: ['Mon', 'Tue', 'Wed', 'Fri', 'Sat'],
  6: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
  7: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
};

const SEED_EXERCISES = [
  {
    id: 'ex-brisk-walk',
    name: 'Brisk Walk',
    category: 'Cardio',
    equipment: 'none',
    estimatedMinutes: 20,
    sets: 1,
    reps: 0,
    target: '20 min',
    goals: ['weight-loss', 'general-fitness', 'endurance'],
  },
  {
    id: 'ex-jumping-jacks',
    name: 'Jumping Jacks',
    category: 'Cardio',
    equipment: 'none',
    estimatedMinutes: 5,
    sets: 3,
    reps: 30,
    target: '3 x 30 reps',
    goals: ['weight-loss', 'general-fitness', 'endurance'],
  },
  {
    id: 'ex-bodyweight-squat',
    name: 'Bodyweight Squat',
    category: 'Strength',
    equipment: 'none',
    estimatedMinutes: 7,
    sets: 3,
    reps: 12,
    target: '3 x 12 reps',
    goals: ['muscle-building', 'general-fitness', 'weight-loss'],
  },
  {
    id: 'ex-pushup',
    name: 'Push-up',
    category: 'Strength',
    equipment: 'none',
    estimatedMinutes: 6,
    sets: 3,
    reps: 10,
    target: '3 x 10 reps',
    goals: ['muscle-building', 'general-fitness'],
  },
  {
    id: 'ex-plank',
    name: 'Forearm Plank',
    category: 'Core',
    equipment: 'none',
    estimatedMinutes: 5,
    sets: 3,
    reps: 0,
    target: '3 x 30s hold',
    goals: ['general-fitness', 'weight-loss', 'muscle-building'],
  },
  {
    id: 'ex-dumbbell-row',
    name: 'Dumbbell Row',
    category: 'Strength',
    equipment: 'dumbbells',
    estimatedMinutes: 8,
    sets: 3,
    reps: 10,
    target: '3 x 10 reps',
    goals: ['muscle-building', 'general-fitness'],
  },
  {
    id: 'ex-cat-cow',
    name: 'Cat-Cow Stretch',
    category: 'Flexibility',
    equipment: 'none',
    estimatedMinutes: 4,
    sets: 2,
    reps: 10,
    target: '2 x 10 reps',
    goals: ['flexibility', 'general-fitness'],
  },
  {
    id: 'ex-hamstring-stretch',
    name: 'Seated Hamstring Stretch',
    category: 'Flexibility',
    equipment: 'none',
    estimatedMinutes: 4,
    sets: 2,
    reps: 0,
    target: '2 x 30s each side',
    goals: ['flexibility', 'general-fitness'],
  },
];

export const DEFAULT_PREFERENCES = {
  goal: 'general-fitness',
  days: ['Mon', 'Wed', 'Fri'],
  equipment: ['none', 'dumbbells'],
  minutesPerSession: 40,
};

export function mapMotivationToGoal(motivation) {
  switch (motivation) {
    case 'Lose Fat':
      return 'weight-loss';
    case 'Build Muscle':
    case 'Get Stronger':
      return 'muscle-building';
    default:
      return 'general-fitness';
  }
}

export function daysForFrequency(daysPerWeek) {
  const count = Math.max(1, Math.min(7, Number(daysPerWeek) || 3));
  return [...DAY_PRESETS[count]];
}

export function buildDefaultPlan(preferences = DEFAULT_PREFERENCES) {
  const activeDays = new Set(preferences.days || DEFAULT_PREFERENCES.days);
  const equipment = new Set(preferences.equipment || DEFAULT_PREFERENCES.equipment);
  const pool = SEED_EXERCISES.filter(
    (ex) => ex.equipment === 'none' || equipment.has(ex.equipment),
  );
  const goalMatches = pool.filter((ex) => ex.goals.includes(preferences.goal));
  const candidates = goalMatches.length >= 3 ? goalMatches : pool;

  let cursor = 0;
  return DAY_ORDER.map((day, idx) => {
    if (!activeDays.has(day)) {
      return {
        day,
        isRest: true,
        label: 'Rest & Recovery',
        activities: [],
      };
    }

    const activities = [];
    let minutes = 0;
    const budget = Math.max(15, Number(preferences.minutesPerSession) || 30);

    for (let i = 0; i < Math.min(4, candidates.length); i++) {
      const ex = candidates[(cursor + i) % candidates.length];
      if (minutes + ex.estimatedMinutes > budget + 10 && activities.length >= 2) break;
      activities.push({
        id: `act-${day.toLowerCase()}-${idx}-${i}`,
        exerciseId: ex.id,
        name: ex.name,
        category: ex.category,
        durationMin: ex.estimatedMinutes,
        sets: ex.sets,
        reps: ex.reps,
        target: ex.target,
        completed: false,
      });
      minutes += ex.estimatedMinutes;
    }
    cursor += 2;

    return {
      day,
      isRest: false,
      label: idx % 2 === 0 ? 'Full Body' : 'Strength & Conditioning',
      activities,
    };
  });
}

export function createInitialFitnessState(preferences = DEFAULT_PREFERENCES) {
  return {
    preferences: { ...preferences },
    plan: buildDefaultPlan(preferences),
    log: [],
    variant: 0,
  };
}
