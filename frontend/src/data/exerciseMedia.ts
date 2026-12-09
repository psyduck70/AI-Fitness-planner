// ---------------------------------------------------------------------------
// Studio photography asset mapping for every exercise in the library.
// Uses bundled local Vite imports generated for the warm ivory & sage studio
// theme, with descriptive alt text so every exercise card renders crisp imagery.
// ---------------------------------------------------------------------------

import cardioImg from '../assets/images/exercise_cardio_studio.jpg';
import strengthImg from '../assets/images/exercise_strength_studio.jpg';
import dumbbellsImg from '../assets/images/exercise_dumbbells_studio.jpg';
import flexibilityImg from '../assets/images/exercise_flexibility_studio.jpg';
import coreImg from '../assets/images/exercise_core_studio.jpg';
import type { Exercise } from '../types';

export interface ExerciseMedia {
  src: string;
  alt: string;
}

export function getExerciseMedia(exercise: Exercise): ExerciseMedia {
  if (exercise.category === 'Cardio') {
    return {
      src: cardioImg,
      alt: `${exercise.name} studio conditioning demonstration`,
    };
  }
  if (exercise.category === 'Flexibility') {
    return {
      src: flexibilityImg,
      alt: `${exercise.name} mobility and stretching session in sunlit studio`,
    };
  }
  if (exercise.category === 'Core') {
    return {
      src: coreImg,
      alt: `${exercise.name} core stability mat exercise`,
    };
  }
  if (
    exercise.equipment === 'dumbbells' ||
    exercise.equipment === 'full-gym' ||
    exercise.equipment === 'resistance-bands'
  ) {
    return {
      src: dumbbellsImg,
      alt: `${exercise.name} weighted strength training setup`,
    };
  }
  return {
    src: strengthImg,
    alt: `${exercise.name} functional strength movement in studio`,
  };
}
