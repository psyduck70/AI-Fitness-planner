// ---------------------------------------------------------------------------
// Onboarding "Focus areas" step — gating, persistence and submit payload.
// ---------------------------------------------------------------------------

import { beforeEach, describe, expect, it, vi, type Mock } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Onboarding } from './Onboarding';
import { AppProvider } from '../context/AppContext';
import { createUser } from '../api/client';

// The wizard posts to the backend on submit; keep the tests offline.
vi.mock('../api/client', () => ({
  createUser: vi.fn(),
  listUsers: vi.fn(),
}));

function renderOnboarding() {
  return render(
    <MemoryRouter initialEntries={['/get-started']}>
      <AppProvider>
        <Onboarding />
      </AppProvider>
    </MemoryRouter>,
  );
}

/** The wizard's bottom action bar (Back / Continue / Finish). */
const wizardActions = () => document.querySelector('.onb-actions') as HTMLElement;

/** Answer the first four steps so the wizard lands on "Focus areas". */
function advanceToFocus() {
  fireEvent.change(screen.getByPlaceholderText('e.g. Alex Carter'), {
    target: { value: 'Alex Carter' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  fireEvent.click(screen.getByRole('button', { name: /Lose Fat/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  fireEvent.click(screen.getByRole('button', { name: /Beginner/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
  fireEvent.click(screen.getByRole('button', { name: /Sedentary/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Continue' }));
}

const litFront = () =>
  document.querySelector('path.muscle[data-view="front"][data-muscle="rectus_abdominis"]')
    ?.getAttribute('data-state');

beforeEach(() => {
  (createUser as Mock).mockReset();
  (createUser as Mock).mockResolvedValue({
    message: 'User saved.',
    userId: 'FP-000042',
    user: {
      userId: 'FP-000042',
      fullName: 'Alex Carter',
      motivation: 'Lose Fat',
      experienceLevel: 'Beginner',
      activityLevel: 'Sedentary',
      focusAreas: ['abs'],
      daysPerWeek: 4,
      sessionDuration: 80,
      createdAt: '2026-01-01T00:00:00.000Z',
    },
  });
});

describe('Onboarding — Focus areas step', () => {
  it('disables Continue until at least one focus area is selected', () => {
    renderOnboarding();
    advanceToFocus();

    expect(
      screen.getByRole('heading', { name: /Where do you want to focus/ }),
    ).toBeInTheDocument();
    expect(within(wizardActions()).getByRole('button', { name: 'Continue' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Abs' }));

    expect(within(wizardActions()).getByRole('button', { name: 'Continue' })).toBeEnabled();
  });

  it('restores the selection when navigating back to the step', () => {
    renderOnboarding();
    advanceToFocus();

    fireEvent.click(screen.getByRole('button', { name: 'Abs' }));
    fireEvent.click(within(wizardActions()).getByRole('button', { name: 'Continue' })); // -> days
    fireEvent.click(within(wizardActions()).getByRole('button', { name: 'Back' })); // <- focus

    expect(screen.getByRole('button', { name: 'Abs' })).toHaveAttribute('aria-pressed', 'true');
    expect(litFront()).toBe('active');
  });

  it('saves focusAreas with the submission', async () => {
    renderOnboarding();
    advanceToFocus();

    fireEvent.click(screen.getByRole('button', { name: 'Abs' }));
    fireEvent.click(screen.getByRole('button', { name: 'Chest' }));

    fireEvent.click(within(wizardActions()).getByRole('button', { name: 'Continue' })); // -> days
    fireEvent.click(within(wizardActions()).getByRole('button', { name: 'Continue' })); // -> duration
    fireEvent.click(screen.getByRole('button', { name: /Finish/ }));

    await waitFor(() => expect(createUser).toHaveBeenCalledTimes(1));

    const payload = (createUser as Mock).mock.calls[0][0];
    expect(payload.focusAreas).toEqual(['abs', 'chest']);
    expect(payload.fullName).toBe('Alex Carter');
  });
});
