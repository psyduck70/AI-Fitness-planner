// ---------------------------------------------------------------------------
// Onboarding / "Get Started" questionnaire & saved studio profile view.
//
// Collects fitness profile answers on first visit and generates a personalized
// AI weekly schedule. When revisited by an already-onboarded user from the
// navigation bar, displays their saved profile and quick actions.
// ---------------------------------------------------------------------------

import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { createUser, listUsers } from '../api/client';
import {
  ActivityIcon,
  BrandMark,
  CheckCircleIcon,
  DumbbellIcon,
  FlameIcon,
  RefreshIcon,
  SparklesIcon,
  TargetIcon,
} from '../components/Icons';
import { MuscleSelector } from '../components/MuscleSelector';
import { Button, Field, Select, TextInput } from '../components/ui';
import { useApp } from '../context/AppContext';
import { useOptionalAuth } from '../context/AuthContext';
import { GROUP_LABELS, MUSCLE_GROUP_VALUES } from '../data/anatomy';
import {
  ACTIVITY_LEVELS,
  EXPERIENCE_LEVELS,
  MOTIVATIONS,
  type QuestionOption,
} from '../data/onboarding';
import type {
  ActivityLevel,
  ExperienceLevel,
  Motivation,
  MuscleGroup,
  OnboardingSubmission,
  UserRecord,
} from '../types';

type StepId = 'name' | 'motivation' | 'experience' | 'activity' | 'focus' | 'days' | 'duration';

interface Step {
  id: StepId;
  title: string;
  subtitle: string;
}

const STEPS: Step[] = [
  { id: 'name', title: 'What should we call you?', subtitle: 'We use your name to personalise your plan' },
  { id: 'motivation', title: 'Choose your motivation', subtitle: 'This shapes the workouts we recommend' },
  { id: 'experience', title: 'What is your experience level?', subtitle: 'Select your experience level' },
  { id: 'activity', title: 'How active are you currently?', subtitle: 'Choose your current activity level' },
  {
    id: 'focus',
    title: 'Where do you want to focus?',
    subtitle: 'Choose focus areas for your routine',
  },
  {
    id: 'days',
    title: 'How many times per week to workout?',
    subtitle: 'Choose how many days per week you want to train',
  },
  { id: 'duration', title: 'How long do you want to workout?', subtitle: 'Set the duration for your session' },
];

const HOUR_OPTIONS = [0, 1, 2, 3].map((h) => ({ value: String(h), label: `${h} hr` }));
const MINUTE_OPTIONS = Array.from({ length: 12 }, (_, i) => {
  const m = i * 5;
  return { value: String(m), label: `${m} min` };
});

function formatMinutes(total: number): string {
  const h = Math.floor(total / 60);
  const m = total % 60;
  if (h === 0) return `${m} min`;
  if (m === 0) return `${h} hr`;
  return `${h} hr ${m} min`;
}

function renderOptionIcon(value: string) {
  switch (value) {
    case 'Lose Fat':
      return <FlameIcon size={18} />;
    case 'Build Muscle':
      return <DumbbellIcon size={18} />;
    case 'Get Stronger':
      return <TargetIcon size={18} />;
    case 'All':
      return <SparklesIcon size={18} />;
    default:
      return <ActivityIcon size={18} />;
  }
}

function OptionCards({
  options,
  value,
  onSelect,
}: {
  options: QuestionOption<string>[];
  value: string | null;
  onSelect: (value: string) => void;
}) {
  return (
    <div className="onb-options">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          className={`onb-option${value === opt.value ? ' onb-option-active' : ''}`}
          onClick={() => onSelect(opt.value)}
          aria-pressed={value === opt.value}
        >
          <span className="onb-option-main">
            <span className="onb-option-label">{opt.label}</span>
            {opt.description && <span className="onb-option-desc">{opt.description}</span>}
          </span>
          <span className="onb-option-icon" aria-hidden="true">
            {renderOptionIcon(opt.value)}
          </span>
        </button>
      ))}
    </div>
  );
}

export function Onboarding() {
  const navigate = useNavigate();
  const auth = useOptionalAuth();
  const { pushToast, reloadFitnessData, regeneratePlan, generatingPlan } = useApp();

  const [stepIndex, setStepIndex] = useState(0);
  const [fullName, setFullName] = useState(() => auth?.user?.fullName || '');
  const [motivation, setMotivation] = useState<Motivation | null>(null);
  const [experienceLevel, setExperienceLevel] = useState<ExperienceLevel | null>(null);
  const [activityLevel, setActivityLevel] = useState<ActivityLevel | null>(null);
  const [focusAreas, setFocusAreas] = useState<MuscleGroup[]>([]);
  const [daysPerWeek, setDaysPerWeek] = useState(4);
  const [hours, setHours] = useState(1);
  const [minutes, setMinutes] = useState(20);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [savedUser, setSavedUser] = useState<UserRecord | null>(null);
  const [existingRecord, setExistingRecord] = useState<UserRecord | null>(null);

  const isAlreadyOnboarded = Boolean(auth?.user?.onboardingCompleted && !savedUser);

  useEffect(() => {
    if (!isAlreadyOnboarded) return;
    let cancelled = false;
    void listUsers()
      .then((res) => {
        if (!cancelled && res.users?.[0]) {
          setExistingRecord(res.users[0]);
        }
      })
      .catch(() => {
        // Fallback smoothly if record list is unavailable.
      });
    return () => {
      cancelled = true;
    };
  }, [isAlreadyOnboarded]);

  if (isAlreadyOnboarded) {
    const profile = existingRecord;
    const groups = profile?.focusAreas ?? [];
    const focusLabel =
      groups.length === MUSCLE_GROUP_VALUES.length
        ? 'Full Body'
        : groups.length > 0
          ? groups.map((g) => GROUP_LABELS[g] || g).join(', ')
          : 'Balanced Full Body';

    return (
      <div className="onb">
        <div className="onb-success">
          <div className="onb-success-icon" aria-hidden="true">
            <CheckCircleIcon size={28} />
          </div>
          <h1 className="onb-success-title">
            Your FitPlanner Profile, {auth?.user?.fullName?.split(' ')[0] || 'Athlete'}
          </h1>
          <p className="onb-subtitle">
            Your onboarding setup is complete and powers your personalized weekly schedule. You can
            adjust goals, days, and equipment anytime on My Plan or regenerate with AI below.
          </p>

          {profile && (
            <>
              <div className="onb-id-card">
                <span className="onb-id-label">Studio Member ID</span>
                <span className="onb-id-value">{profile.userId}</span>
              </div>

              <ul className="onb-summary">
                <li>
                  <span>Motivation</span>
                  <span>{profile.motivation}</span>
                </li>
                <li>
                  <span>Experience</span>
                  <span>{profile.experienceLevel}</span>
                </li>
                <li>
                  <span>Activity level</span>
                  <span>{profile.activityLevel}</span>
                </li>
                <li>
                  <span>Focus areas</span>
                  <span>{focusLabel}</span>
                </li>
                <li>
                  <span>Days per week</span>
                  <span>{profile.daysPerWeek}x</span>
                </li>
                <li>
                  <span>Session duration</span>
                  <span>{formatMinutes(profile.sessionDuration)}</span>
                </li>
              </ul>
            </>
          )}

          <div className="onb-actions">
            <Button
              variant="secondary"
              icon={<RefreshIcon size={15} />}
              disabled={generatingPlan}
              onClick={() => void regeneratePlan()}
            >
              {generatingPlan ? 'Generating AI plan…' : 'Regenerate AI plan'}
            </Button>
            <Button variant="primary" onClick={() => navigate('/')}>
              Go to My Plan
            </Button>
          </div>
        </div>
      </div>
    );
  }

  const step = STEPS[stepIndex];
  const isLastStep = stepIndex === STEPS.length - 1;
  const totalMinutes = hours * 60 + minutes;

  const canContinue = (() => {
    switch (step.id) {
      case 'name':
        return fullName.trim().length >= 2;
      case 'motivation':
        return motivation !== null;
      case 'experience':
        return experienceLevel !== null;
      case 'activity':
        return activityLevel !== null;
      case 'focus':
        return focusAreas.length > 0;
      case 'days':
        return true;
      case 'duration':
        return totalMinutes >= 5;
      default:
        return false;
    }
  })();

  function goNext() {
    if (!canContinue) return;
    setStepIndex((i) => Math.min(i + 1, STEPS.length - 1));
  }

  function goBack() {
    setError('');
    setStepIndex((i) => Math.max(i - 1, 0));
  }

  async function submit() {
    if (!motivation || !experienceLevel || !activityLevel) {
      setError('Please answer every question before continuing.');
      return;
    }
    const payload: OnboardingSubmission = {
      fullName: fullName.trim(),
      motivation,
      experienceLevel,
      activityLevel,
      focusAreas,
      daysPerWeek,
      sessionDuration: totalMinutes,
    };

    setSubmitting(true);
    setError('');
    try {
      const response = await createUser(payload);
      if (!response?.user) {
        throw new Error('Could not save your profile. Please try again.');
      }
      setSavedUser(response.user);
      await Promise.all([auth?.refreshUser(), reloadFitnessData()]);
      pushToast('success', 'Your personalized AI workout plan is ready.');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not save your details.';
      setError(message);
      pushToast('error', message);
    } finally {
      setSubmitting(false);
    }
  }

  async function copyId() {
    if (!savedUser) return;
    try {
      await navigator.clipboard.writeText(savedUser.userId);
      pushToast('success', 'User ID copied to clipboard.');
    } catch {
      pushToast('error', 'Could not copy — please copy the ID manually.');
    }
  }

  if (savedUser) {
    return (
      <div className="onb">
        <div className="onb-success">
          <div className="onb-success-icon" aria-hidden="true">
            <CheckCircleIcon size={28} />
          </div>
          <h2 className="onb-success-title">
            You&apos;re all set, {savedUser.fullName.split(' ')[0]}!
          </h2>
          <p className="onb-subtitle">
            Your profile was saved and your personalized AI workout plan has been generated for your
            account.
          </p>

          <div className="onb-id-card">
            <span className="onb-id-label">Your unique user ID</span>
            <span className="onb-id-value">{savedUser.userId}</span>
            <button type="button" className="onb-btn onb-btn-ghost onb-btn-sm" onClick={copyId}>
              Copy ID
            </button>
          </div>

          <ul className="onb-summary">
            <li>
              <span>Motivation</span>
              <span>{savedUser.motivation}</span>
            </li>
            <li>
              <span>Experience</span>
              <span>{savedUser.experienceLevel}</span>
            </li>
            <li>
              <span>Activity level</span>
              <span>{savedUser.activityLevel}</span>
            </li>
            <li>
              <span>Focus areas</span>
              <span>
                {focusAreas.length === MUSCLE_GROUP_VALUES.length
                  ? 'Full Body'
                  : focusAreas.map((g) => GROUP_LABELS[g]).join(', ')}
              </span>
            </li>
            <li>
              <span>Days per week</span>
              <span>{savedUser.daysPerWeek}x</span>
            </li>
            <li>
              <span>Session duration</span>
              <span>{formatMinutes(savedUser.sessionDuration)}</span>
            </li>
          </ul>

          <div className="onb-actions">
            <button type="button" className="onb-btn onb-btn-primary" onClick={() => navigate('/')}>
              Go to my plan
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="onb">
      <div className="onb-head">
        <div className="onb-brand">
          <span className="onb-brand-mark">
            <BrandMark size={17} />
          </span>
          <span>FitPlanner</span>
        </div>
        <div className="onb-step-count">
          Step {stepIndex + 1} of {STEPS.length}
        </div>
      </div>

      <div className="onb-progress">
        <div className="onb-progress-bar">
          <div
            className="onb-progress-fill"
            style={{ width: `${(stepIndex / (STEPS.length - 1)) * 100}%` }}
          />
        </div>
        <div className="onb-progress-steps">
          {STEPS.map((s, i) => (
            <span
              key={s.id}
              className={`onb-dot${i < stepIndex ? ' onb-dot-done' : ''}${
                i === stepIndex ? ' onb-dot-current' : ''
              }`}
            >
              {i < stepIndex ? '✓' : i + 1}
            </span>
          ))}
        </div>
      </div>

      <h1 className="onb-title">{step.title}</h1>
      <p className="onb-subtitle">{step.subtitle}</p>

      <div className="onb-body">
        {step.id === 'name' && (
          <div className="onb-narrow">
            <Field label="Full name">
              <TextInput value={fullName} onChange={setFullName} placeholder="e.g. Alex Carter" />
            </Field>
          </div>
        )}

        {step.id === 'motivation' && (
          <OptionCards
            options={MOTIVATIONS}
            value={motivation}
            onSelect={(v) => setMotivation(v as Motivation)}
          />
        )}

        {step.id === 'experience' && (
          <OptionCards
            options={EXPERIENCE_LEVELS}
            value={experienceLevel}
            onSelect={(v) => setExperienceLevel(v as ExperienceLevel)}
          />
        )}

        {step.id === 'activity' && (
          <OptionCards
            options={ACTIVITY_LEVELS}
            value={activityLevel}
            onSelect={(v) => setActivityLevel(v as ActivityLevel)}
          />
        )}

        {step.id === 'focus' && (
          <MuscleSelector value={focusAreas} onChange={setFocusAreas} />
        )}

        {step.id === 'days' && (
          <div className="onb-slider-card">
            <div className="onb-eyebrow">OPTIMAL RESULTS</div>
            <p className="onb-slider-note">
              Our recommended {daysPerWeek} day workout is designed for optimal results and balanced
              progress.
            </p>
            <div className="onb-slider-value">{daysPerWeek}X</div>
            <div className="onb-slider-caption">WORKOUTS A WEEK</div>
            <input
              type="range"
              min={1}
              max={7}
              value={daysPerWeek}
              className="onb-range"
              onChange={(e) => setDaysPerWeek(Number(e.target.value))}
            />
          </div>
        )}

        {step.id === 'duration' && (
          <div className="onb-duration">
            <div className="onb-duration-head">
              <span>HOURS</span>
              <span>MINUTES</span>
            </div>
            <div className="onb-duration-body">
              <Select
                value={String(hours)}
                onChange={(v) => setHours(Number(v))}
                options={HOUR_OPTIONS}
              />
              <Select
                value={String(minutes)}
                onChange={(v) => setMinutes(Number(v))}
                options={MINUTE_OPTIONS}
              />
            </div>
            <div className="onb-duration-total">First workout: {formatMinutes(totalMinutes)}</div>
          </div>
        )}
      </div>

      {error && <div className="onb-error">{error}</div>}

      <div className="onb-actions">
        {stepIndex > 0 && (
          <button type="button" className="onb-btn onb-btn-ghost" onClick={goBack} disabled={submitting}>
            Back
          </button>
        )}
        {isLastStep ? (
          <button
            type="button"
            className="onb-btn onb-btn-primary"
            onClick={submit}
            disabled={!canContinue || submitting}
          >
            {submitting ? 'Generating AI plan…' : 'Finish & generate AI plan'}
          </button>
        ) : (
          <button type="button" className="onb-btn onb-btn-primary" onClick={goNext} disabled={!canContinue}>
            Continue
          </button>
        )}
      </div>
    </div>
  );
}
