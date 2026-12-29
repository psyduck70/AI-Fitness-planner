// ---------------------------------------------------------------------------
// AI Exercise Finder service using Gemini (`gemini-3.5-flash-lite`) with
// deterministic catalog-matching fallback so search always returns curated
// exercises grounded strictly in FitPlanner's Exercise Library.
// ---------------------------------------------------------------------------

import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { EXERCISE_BY_ID, EXERCISES_CATALOG, MUSCLE_DISPLAY_NAMES } from './exerciseCatalog.js';
import { getUserFitnessContext } from './fitnessTools.js';

const MODEL_NAME = 'gemini-3.5-flash-lite';

const GROUP_TO_MUSCLES = {
  abs: ['rectus_abdominis', 'obliques'],
  arms: ['biceps', 'triceps', 'forearms'],
  back: ['traps', 'rhomboids', 'lats', 'lower_back'],
  chest: ['pectorals'],
  glutes: ['gluteus_maximus', 'gluteus_medius'],
  legs: ['quadriceps', 'hamstrings', 'calves', 'adductors'],
  shoulder: ['deltoid_front', 'deltoid_side', 'deltoid_rear'],
  full_body: Object.keys(MUSCLE_DISPLAY_NAMES),
};

const FINDER_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    summary: {
      type: Type.STRING,
      description: 'Concise 1-2 sentence coaching explanation of the selected exercises.',
    },
    recommendations: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          exerciseId: {
            type: Type.STRING,
            description: 'Exact exercise ID from the FitPlanner Exercise Catalog.',
          },
          matchReason: {
            type: Type.STRING,
            description: '1 concise sentence explaining why this movement fits the request.',
          },
          suggestedSetsReps: {
            type: Type.STRING,
            description: 'Personalized volume recommendation, e.g. "3 sets x 10 reps".',
          },
          coachTip: {
            type: Type.STRING,
            description: 'Practical 1-sentence form or progression cue.',
          },
        },
        required: ['exerciseId', 'matchReason', 'suggestedSetsReps', 'coachTip'],
      },
    },
  },
  required: ['summary', 'recommendations'],
};

function scoreCatalogMatch(ex, filters) {
  let score = 0;
  const query = (filters.query || '').toLowerCase();
  const tokens = query.split(/\s+/).filter((t) => t.length >= 2);
  const allMuscles = [...(ex.primaryMuscles || []), ...(ex.secondaryMuscles || [])];

  if (filters.category && filters.category !== 'All') {
    if (ex.category !== filters.category) return -1;
    score += 4;
  }
  if (filters.difficulty && filters.difficulty !== 'All') {
    if (ex.difficulty !== filters.difficulty) return -1;
    score += 3;
  }
  if (filters.equipment && filters.equipment !== 'All') {
    const allowed = filters.equipment;
    if (ex.equipment !== allowed && !(allowed !== 'none' && ex.equipment === 'none')) {
      return -1;
    }
    if (ex.equipment === allowed) score += 4;
  }

  if (filters.muscleGroup && filters.muscleGroup !== 'All') {
    const targetIds = GROUP_TO_MUSCLES[filters.muscleGroup] || [filters.muscleGroup];
    const primaryHit = (ex.primaryMuscles || []).some((m) => targetIds.includes(m));
    const secondaryHit = (ex.secondaryMuscles || []).some((m) => targetIds.includes(m));
    if (!primaryHit && !secondaryHit) return -1;
    if (primaryHit) score += 8;
    else if (secondaryHit) score += 4;
  }

  if (tokens.length > 0) {
    const muscleWords = allMuscles.map((m) => MUSCLE_DISPLAY_NAMES[m] || m).join(' ');
    const haystack = [
      ex.name,
      ex.category,
      ex.equipment,
      ex.difficulty,
      ex.instructions,
      ex.goals.join(' '),
      muscleWords,
    ]
      .join(' ')
      .toLowerCase();

    for (const token of tokens) {
      if (ex.name.toLowerCase().includes(token)) score += 6;
      else if (muscleWords.toLowerCase().includes(token)) score += 5;
      else if (haystack.includes(token)) score += 3;
    }
  } else {
    score += 1;
  }

  if (filters.userGoal && ex.goals.includes(filters.userGoal)) {
    score += 2;
  }

  return score;
}

function buildFallbackRecommendations(filters) {
  const scored = EXERCISES_CATALOG.map((ex) => ({ ex, score: scoreCatalogMatch(ex, filters) }))
    .filter((row) => row.score > 0)
    .sort((a, b) => b.score - a.score);

  const picked = (scored.length > 0 ? scored : EXERCISES_CATALOG.slice(0, 6).map((ex) => ({ ex, score: 1 }))).slice(0, 6);

  const recommendations = picked.map(({ ex }) => ({
    exerciseId: ex.id,
    matchReason: `Targets ${(ex.primaryMuscles || []).map((m) => MUSCLE_DISPLAY_NAMES[m] || m).join(' and ')} with ${ex.equipment === 'none' ? 'zero equipment' : ex.equipment.replace('-', ' ')}.`,
    suggestedSetsReps: ex.recommendation,
    coachTip: ex.commonMistakes?.[0]
      ? `Avoid ${ex.commonMistakes[0].charAt(0).toLowerCase()}${ex.commonMistakes[0].slice(1)} by moving with steady control.`
      : 'Focus on controlled tempo and steady breathing throughout every rep.',
  }));

  const parts = [];
  if (filters.muscleGroup && filters.muscleGroup !== 'All') {
    parts.push(`${filters.muscleGroup.replace('_', ' ')} focus`);
  }
  if (filters.equipment && filters.equipment !== 'All') {
    parts.push(filters.equipment === 'none' ? 'bodyweight setup' : filters.equipment.replace('-', ' '));
  }
  if (filters.query) {
    parts.push(`"${filters.query}"`);
  }

  return {
    summary:
      parts.length > 0
        ? `Curated ${recommendations.length} exercises matched to your ${parts.join(', ')} criteria.`
        : `Selected ${recommendations.length} balanced movements aligned with your current training profile.`,
    mode: 'smart-match',
    recommendations,
  };
}

/**
 * Find tailored exercises using Gemini + user context, falling back seamlessly
 * to deterministic ranked matching if GEMINI_API_KEY is missing or unavailable.
 */
export async function findExercisesWithAI({
  userId,
  query = '',
  muscleGroup = 'All',
  equipment = 'All',
  difficulty = 'All',
  category = 'All',
}) {
  const context = await getUserFitnessContext(userId).catch(() => null);
  const userGoal = context?.preferences?.goal || 'general-fitness';

  const filters = {
    query,
    muscleGroup,
    equipment,
    difficulty,
    category,
    userGoal,
  };

  // Pre-filter candidate pool so strict equipment/category/difficulty filters are respected.
  const candidates = EXERCISES_CATALOG.filter((ex) => {
    if (category && category !== 'All' && ex.category !== category) return false;
    if (difficulty && difficulty !== 'All' && ex.difficulty !== difficulty) return false;
    if (equipment && equipment !== 'All') {
      if (ex.equipment !== equipment && !(equipment !== 'none' && ex.equipment === 'none')) {
        return false;
      }
    }
    return true;
  });

  const pool = candidates.length > 0 ? candidates : EXERCISES_CATALOG;
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();

  if (!apiKey) {
    return buildFallbackRecommendations(filters);
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { 'User-Agent': 'aistudio-build' },
      },
    });

    const catalogLines = pool
      .map(
        (ex) =>
          `- ${ex.id} | ${ex.name} | category=${ex.category} | equipment=${ex.equipment} | difficulty=${ex.difficulty} | default=${ex.recommendation} | primary=${(ex.primaryMuscles || []).join(',')} | secondary=${(ex.secondaryMuscles || []).join(',')}`,
      )
      .join('\n');

    const prompt = [
      'Recommend 4 to 6 exercises from the FitPlanner catalog below that best fit this request.',
      '',
      `Search Prompt: ${query || 'Balanced workout recommendations for today'}`,
      `Target Muscle Focus: ${muscleGroup}`,
      `Equipment Filter: ${equipment}`,
      `Category Filter: ${category}`,
      `Difficulty Filter: ${difficulty}`,
      `User Goal: ${userGoal}`,
      `User Experience: ${context?.onboardingProfile?.experienceLevel || 'Beginner'}`,
      `User Available Equipment: ${(context?.preferences?.equipment || ['none']).join(', ')}`,
      '',
      'Allowed Exercise Catalog (use ONLY exact exerciseId values from this list):',
      catalogLines,
    ].join('\n');

    let response;
    for (let attempt = 1; attempt <= 2; attempt++) {
      try {
        response = await ai.models.generateContent({
          model: MODEL_NAME,
          contents: prompt,
          config: {
            systemInstruction:
              'You are FitPlanner AI Coach. Select the best matching exercises strictly from the provided catalog IDs and explain concisely why each fits.',
            responseMimeType: 'application/json',
            responseSchema: FINDER_SCHEMA,
            thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
          },
        });
        break;
      } catch (retryErr) {
        const status = Number(retryErr?.status) || 0;
        if (attempt === 2 || (status >= 400 && status < 500 && status !== 429)) {
          throw retryErr;
        }
        await new Promise((r) => setTimeout(r, 450));
      }
    }

    let rawText = (response.text ?? '').trim();
    if (rawText.startsWith('```')) {
      rawText = rawText.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    }
    const parsed = JSON.parse(rawText);

    const seen = new Set();
    const validRecs = [];
    for (const item of parsed?.recommendations || []) {
      const ex = EXERCISE_BY_ID[item?.exerciseId];
      if (!ex || seen.has(ex.id)) continue;
      seen.add(ex.id);
      validRecs.push({
        exerciseId: ex.id,
        matchReason:
          typeof item.matchReason === 'string' && item.matchReason.trim()
            ? item.matchReason.trim().slice(0, 220)
            : `Matches your ${ex.category.toLowerCase()} training focus.`,
        suggestedSetsReps:
          typeof item.suggestedSetsReps === 'string' && item.suggestedSetsReps.trim()
            ? item.suggestedSetsReps.trim().slice(0, 60)
            : ex.recommendation,
        coachTip:
          typeof item.coachTip === 'string' && item.coachTip.trim()
            ? item.coachTip.trim().slice(0, 220)
            : 'Move with steady control and full range of motion.',
      });
      if (validRecs.length >= 6) break;
    }

    if (validRecs.length === 0) {
      return buildFallbackRecommendations(filters);
    }

    return {
      summary:
        typeof parsed?.summary === 'string' && parsed.summary.trim()
          ? parsed.summary.trim().slice(0, 320)
          : `Selected ${validRecs.length} exercises tailored to your search.`,
      mode: 'ai',
      recommendations: validRecs,
    };
  } catch (err) {
    console.warn(
      `[exerciseFinder] Falling back to catalog match (status=${err?.status || 'unknown'}): ${err?.message || err}`,
    );
    return buildFallbackRecommendations(filters);
  }
}
