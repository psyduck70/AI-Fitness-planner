import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { Layout } from './components/Layout';
import { MyPlan } from './pages/MyPlan';
import { ExerciseLibrary } from './pages/ExerciseLibrary';
import { WorkoutLog } from './pages/WorkoutLog';
import { Progress } from './pages/Progress';
import { Onboarding } from './pages/Onboarding';

// Route table: every page shares the same Layout (nav + top bar).
export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route element={<Layout />}>
            <Route index element={<MyPlan />} />
            <Route path="/library" element={<ExerciseLibrary />} />
            <Route path="/log" element={<WorkoutLog />} />
            <Route path="/progress" element={<Progress />} />
            <Route path="/get-started" element={<Onboarding />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
