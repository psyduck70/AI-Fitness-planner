import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { AppProvider } from './context/AppContext';
import { ThemeProvider } from './context/ThemeContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Layout } from './components/Layout';
import { GuestOnlyRoute, ProtectedRoute } from './components/RouteGuards';
import { MyPlan } from './pages/MyPlan';
import { ExerciseLibrary } from './pages/ExerciseLibrary';
import { AiExerciseFinder } from './pages/AiExerciseFinder';
import { WorkoutLog } from './pages/WorkoutLog';
import { Progress } from './pages/Progress';
import { Onboarding } from './pages/Onboarding';
import { Login } from './pages/Login';
import { SignUp } from './pages/SignUp';
import { ForgotPassword } from './pages/ForgotPassword';
import { ResetPassword } from './pages/ResetPassword';

// Route table: guest-only authentication pages + session-protected dashboard pages.
export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <AuthProvider>
          <AppProvider>
            <BrowserRouter>
              <Routes>
                <Route element={<GuestOnlyRoute />}>
                  <Route path="/login" element={<Login />} />
                  <Route path="/signup" element={<SignUp />} />
                  <Route path="/forgot-password" element={<ForgotPassword />} />
                  <Route path="/reset-password" element={<ResetPassword />} />
                </Route>

                <Route element={<ProtectedRoute />}>
                  <Route element={<Layout />}>
                    <Route index element={<MyPlan />} />
                    <Route path="/library" element={<ExerciseLibrary />} />
                    <Route path="/finder" element={<AiExerciseFinder />} />
                    <Route path="/log" element={<WorkoutLog />} />
                    <Route path="/progress" element={<Progress />} />
                    <Route path="/get-started" element={<Onboarding />} />
                  </Route>
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </AppProvider>
        </AuthProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
