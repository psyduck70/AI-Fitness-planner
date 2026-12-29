// ---------------------------------------------------------------------------
// FitPlanner AI Assistant conversational service.
//
// Uses Gemini (`gemini-3.5-flash-lite`) with structured function calling to answer
// questions from the authenticated user's real FitPlanner records and Exercise
// Library, and safely update the user's own weekly plan or workout log.
// ---------------------------------------------------------------------------

import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import { AiServiceError } from './aiPlanner.js';
import {
  getUserFitnessContext,
  getUserWorkoutProgress,
  logCompletedWorkoutForUser,
  searchExerciseLibrary,
  updateUserWeeklyPlan,
} from './fitnessTools.js';

const MODEL_NAME = 'gemini-3.5-flash-lite';

const CHAT_TOOLS = [
  {
    functionDeclarations: [
      {
        name: 'get_my_fitness_profile',
        description:
          "Retrieve the logged-in user's actual preferences (goal, available days, equipment, minutes per session), onboarding profile, and current 7-day workout schedule.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            includeSchedule: {
              type: Type.BOOLEAN,
              description: 'Whether to include the 7-day workout schedule (defaults to true).',
            },
          },
        },
      },
      {
        name: 'get_my_workout_progress',
        description:
          "Retrieve the logged-in user's actual completed workout counts, weekly consistency, planned vs completed exercises, total minutes, and recent workout logs.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            period: {
              type: Type.STRING,
              description: 'Time window: "this_week", "last_7_days", or "all_time".',
            },
          },
        },
      },
      {
        name: 'search_exercise_library',
        description:
          'Search the FitPlanner Exercise Library for exercises, instructions, primary/secondary muscles, sets/reps recommendations, common mistakes, and alternatives by muscle, equipment, category, or name.',
        parameters: {
          type: Type.OBJECT,
          properties: {
            query: {
              type: Type.STRING,
              description: 'Exercise name or keyword, e.g. "bench press", "squat", "row", "plank".',
            },
            category: {
              type: Type.STRING,
              description: 'Optional category: Cardio, Strength, Flexibility, or Core.',
            },
            equipment: {
              type: Type.STRING,
              description: 'Optional equipment filter: none, dumbbells, resistance-bands, or full-gym.',
            },
            muscle: {
              type: Type.STRING,
              description: 'Optional muscle target, e.g. chest, triceps, glutes, quads, abs, lats.',
            },
            difficulty: {
              type: Type.STRING,
              description: 'Optional difficulty: Beginner, Intermediate, or Advanced.',
            },
          },
        },
      },
      {
        name: 'update_my_workout_plan',
        description:
          "Modify the logged-in user's weekly workout plan or preferences in the FitPlanner database when they explicitly ask to add/remove an exercise, set a rest day, or change goal/days/equipment/session duration.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            action: {
              type: Type.STRING,
              description:
                'One of: "add_exercise", "remove_exercise", "set_rest_day", or "update_preferences".',
            },
            day: {
              type: Type.STRING,
              description: 'Day of week: Mon, Tue, Wed, Thu, Fri, Sat, or Sun.',
            },
            exerciseId: {
              type: Type.STRING,
              description: 'Exact exerciseId from search_exercise_library (for add/remove).',
            },
            sets: { type: Type.INTEGER },
            reps: { type: Type.INTEGER },
            goal: {
              type: Type.STRING,
              description:
                'For update_preferences: weight-loss, muscle-building, general-fitness, flexibility, or endurance.',
            },
            days: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description: 'For update_preferences: array of training days like ["Mon","Wed","Fri"].',
            },
            equipment: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
              description:
                'For update_preferences: array of "none", "dumbbells", "resistance-bands", "full-gym".',
            },
            minutesPerSession: { type: Type.INTEGER },
          },
          required: ['action'],
        },
      },
      {
        name: 'log_completed_workout',
        description:
          "Record a completed workout in the logged-in user's Workout Log when they explicitly ask to log an exercise they finished.",
        parameters: {
          type: Type.OBJECT,
          properties: {
            exerciseId: {
              type: Type.STRING,
              description: 'Exact exerciseId from search_exercise_library.',
            },
            exerciseName: {
              type: Type.STRING,
              description: 'Fallback exercise name if custom.',
            },
            reps: { type: Type.INTEGER },
            durationSeconds: { type: Type.INTEGER },
            notes: { type: Type.STRING },
          },
          required: ['exerciseName'],
        },
      },
    ],
  },
];

const SYSTEM_INSTRUCTION = [
  'You are FitPlanner AI Assistant, a friendly, encouraging personal fitness coach built into the FitPlanner website.',
  'Audience: beginner adult exercisers and college students. Explain concepts clearly in simple, practical, concise language.',
  '',
  'Core Rules:',
  '1. ALWAYS use the FitPlanner tools (`get_my_fitness_profile`, `get_my_workout_progress`, `search_exercise_library`) to look up the logged-in user’s real goals, equipment, available days, weekly schedule, exercise instructions/muscles, and completed workouts. NEVER invent or guess user workout counts or records.',
  '2. When explaining exercises, include primary and secondary muscles, simple form cues, recommended sets/reps, and common mistakes to avoid. When recommending alternatives (e.g., alternatives to squats), check the user’s available equipment and experience level.',
  '3. Only call `update_my_workout_plan` or `log_completed_workout` when the user clearly asks to update their schedule, preferences, or workout log.',
  '4. Safety & Realism: Avoid unrealistic promises (like rapid spot-fat loss). Never diagnose injuries or medical conditions. If the user mentions pain, injury, dizziness, pregnancy, or medical conditions, encourage consulting a qualified healthcare professional.',
  '5. Keep replies well-structured, concise, and easy to skim in a compact chat window.',
].join('\n');

function getGeminiClient() {
  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    throw new AiServiceError(
      'FitPlanner AI Assistant requires GEMINI_API_KEY in Settings > Secrets.',
      500,
      'MissingApiKey',
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isTransientGeminiError(err) {
  const status = Number(err?.status) || 0;
  const msg = String(err?.message || '');
  if ([429, 500, 502, 503, 504].includes(status)) return true;
  if (/UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|temporarily|ECONNRESET|ETIMEDOUT|fetch failed/i.test(msg)) {
    return true;
  }
  return false;
}

async function generateChatContentWithRetry(ai, params, maxAttempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await ai.models.generateContent(params);
    } catch (err) {
      lastError = err;
      if (!isTransientGeminiError(err) || attempt === maxAttempts) {
        throw err;
      }
      const delayMs = 450 * Math.pow(2, attempt - 1) + Math.floor(Math.random() * 200);
      console.warn(
        `[chatbotService] Transient Gemini error (attempt ${attempt}/${maxAttempts}, status=${err?.status || 'unknown'}), retrying in ${delayMs}ms...`,
      );
      await new Promise((resolve) => setTimeout(resolve, delayMs));
    }
  }
  throw lastError;
}

function mapChatAiError(err) {
  if (err instanceof AiServiceError) return err;
  const status = Number(err?.status) || 500;
  const msg = String(err?.message || '');
  console.error(`[chatbotService] Gemini chat error (status=${status}): ${msg.slice(0, 300)}`);

  if (/API_KEY_INVALID|API key not valid|invalid api key/i.test(msg)) {
    return new AiServiceError(
      'The configured Gemini API key appears invalid. Please check Settings > Secrets.',
      400,
      'API_KEY_INVALID',
    );
  }
  if (status === 400) {
    return new AiServiceError(
      'The AI assistant request was rejected by Gemini. Please try rephrasing or starting a new chat.',
      400,
      'INVALID_ARGUMENT',
    );
  }
  if (status === 403 || msg.includes('PERMISSION_DENIED')) {
    return new AiServiceError(
      'Gemini API access was denied for the current key. Please check Settings > Secrets.',
      403,
      'PERMISSION_DENIED',
    );
  }
  if (status === 429 || msg.includes('RESOURCE_EXHAUSTED')) {
    return new AiServiceError(
      'AI assistant quota was temporarily exceeded. Please try again in a moment.',
      429,
      'RESOURCE_EXHAUSTED',
    );
  }
  if (status === 503 || msg.includes('UNAVAILABLE') || msg.includes('high demand')) {
    return new AiServiceError(
      'FitPlanner AI Assistant is experiencing temporary high demand. Please try again in a moment.',
      503,
      'ServiceUnavailable',
    );
  }
  return new AiServiceError(
    'Unable to reach FitPlanner AI Assistant right now. Please try again.',
    500,
    'AiUpstreamError',
  );
}

/**
 * Process a single user chat message with multi-turn conversation context and
 * strict per-user database tool execution.
 */
export async function runFitnessChatbotTurn({ userId, message, history = [] }) {
  const ai = getGeminiClient();

  const contents = [
    ...history.slice(-14).map((turn) => ({
      role: turn.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: turn.text }],
    })),
    { role: 'user', parts: [{ text: message }] },
  ];

  const toolsUsed = new Set();
  let planUpdated = false;

  const MAX_TOOL_ROUNDS = 4;

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const allowTools = round < MAX_TOOL_ROUNDS;
    let response;
    try {
      response = await generateChatContentWithRetry(ai, {
        model: MODEL_NAME,
        contents,
        config: {
          systemInstruction: SYSTEM_INSTRUCTION,
          ...(allowTools ? { tools: CHAT_TOOLS } : {}),
          thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
        },
      });
    } catch (err) {
      throw mapChatAiError(err);
    }

    const candidateContent = response.candidates?.[0]?.content;
    const functionCalls = response.functionCalls || [];

    if (functionCalls.length === 0 || !allowTools) {
      const reply = (response.text ?? '').trim();
      return {
        reply:
          reply ||
          'I retrieved your fitness information, though I could not compose a full reply. Please try asking again.',
        toolsUsed: [...toolsUsed],
        planUpdated,
      };
    }

    if (candidateContent) {
      contents.push(candidateContent);
    }

    const functionResponseParts = [];

    for (const call of functionCalls) {
      const name = call.name;
      const args = call.args || {};
      toolsUsed.add(name);
      let resultPayload;

      try {
        switch (name) {
          case 'get_my_fitness_profile':
            resultPayload = await getUserFitnessContext(userId);
            break;
          case 'get_my_workout_progress':
            resultPayload = await getUserWorkoutProgress(userId, args.period || 'this_week');
            break;
          case 'search_exercise_library':
            resultPayload = searchExerciseLibrary(args);
            break;
          case 'update_my_workout_plan': {
            const updated = await updateUserWeeklyPlan(userId, args);
            if (updated?.planUpdated) planUpdated = true;
            resultPayload = updated;
            break;
          }
          case 'log_completed_workout': {
            const logged = await logCompletedWorkoutForUser(userId, args);
            if (logged?.planUpdated) planUpdated = true;
            resultPayload = logged;
            break;
          }
          default:
            resultPayload = { ok: false, error: `Unknown tool: ${name}` };
        }
      } catch (toolErr) {
        resultPayload = {
          ok: false,
          error: toolErr?.message || 'Tool execution failed.',
        };
      }

      functionResponseParts.push({
        functionResponse: {
          id: call.id,
          name,
          response: { result: resultPayload },
        },
      });
    }

    contents.push({ role: 'user', parts: functionResponseParts });
  }

  return {
    reply: 'How else can I help with your FitPlanner workouts today?',
    toolsUsed: [...toolsUsed],
    planUpdated,
  };
}
