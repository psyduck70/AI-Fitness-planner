// ---------------------------------------------------------------------------
// Muscle selector behaviour — asserted on the SVG paths that are actually lit
// per view (front / back), not just on button state.
// ---------------------------------------------------------------------------

import { useState } from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MuscleSelector } from './MuscleSelector';
import { GROUP_LABELS, GROUP_MUSCLES, MUSCLE_GROUP_VALUES, MUSCLE_VIEWS } from '../data/anatomy';
import type { MuscleGroup, MuscleId } from '../types';

/** A controlled wrapper so the selector behaves like it does in the app. */
function Harness({ initial = [] }: { initial?: MuscleGroup[] }) {
  const [value, setValue] = useState<MuscleGroup[]>(initial);
  return <MuscleSelector value={value} onChange={setValue} />;
}

/** The muscles whose path is in the "active" state for a given view. */
function lit(view: 'front' | 'back'): string[] {
  return Array.from(
    document.querySelectorAll<SVGPathElement>(
      `path.muscle[data-view="${view}"][data-state="active"]`,
    ),
  )
    .map((p) => p.getAttribute('data-muscle') ?? '')
    .sort();
}

/** Expected lit muscles for a set of groups, limited to muscles that view has. */
function expected(groups: MuscleGroup[], view: 'front' | 'back'): string[] {
  const set = new Set<MuscleId>();
  groups.forEach((g) => GROUP_MUSCLES[g].forEach((m) => set.add(m)));
  return [...set].filter((m) => MUSCLE_VIEWS[m][view]).sort();
}

const clickGroup = (group: MuscleGroup) =>
  fireEvent.click(screen.getByRole('button', { name: GROUP_LABELS[group] }));

describe('MuscleSelector — one group at a time', () => {
  it.each(MUSCLE_GROUP_VALUES)('%s lights exactly its mapped muscles', (group) => {
    render(<Harness />);
    clickGroup(group);

    expect(lit('front')).toEqual(expected([group], 'front'));
    expect(lit('back')).toEqual(expected([group], 'back'));
  });

  it('Abs lights only front paths', () => {
    render(<Harness />);
    clickGroup('abs');

    expect(lit('front')).toEqual(['obliques', 'rectus_abdominis']);
    expect(lit('back')).toEqual([]);
  });

  it('Glutes lights only back paths', () => {
    render(<Harness />);
    clickGroup('glutes');

    expect(lit('front')).toEqual([]);
    expect(lit('back')).toEqual(['gluteus_maximus', 'gluteus_medius']);
  });

  it('Shoulder lights front and back paths', () => {
    render(<Harness />);
    clickGroup('shoulder');

    expect(lit('front')).toEqual(['deltoid_front', 'deltoid_side']);
    expect(lit('back')).toEqual(['deltoid_rear', 'deltoid_side']);
  });
});

describe('MuscleSelector — multi select', () => {
  it('Chest + Arms + Glutes lights the union on both views', () => {
    render(<Harness />);
    clickGroup('chest');
    clickGroup('arms');
    clickGroup('glutes');

    expect(lit('front')).toEqual(expected(['chest', 'arms', 'glutes'], 'front'));
    expect(lit('back')).toEqual(expected(['chest', 'arms', 'glutes'], 'back'));
    // Sanity: chest is front-only, glutes are back-only.
    expect(lit('front')).toContain('pectorals');
    expect(lit('back')).toContain('gluteus_maximus');
  });

  it('deselecting a group removes only its muscles', () => {
    render(<Harness />);
    clickGroup('chest');
    clickGroup('arms');
    clickGroup('glutes');

    clickGroup('arms'); // toggle off

    expect(lit('front')).toEqual(expected(['chest', 'glutes'], 'front'));
    expect(lit('back')).toEqual(expected(['chest', 'glutes'], 'back'));
    // No arm muscles remain lit on either view.
    expect(lit('front')).not.toContain('biceps');
    expect(lit('front')).not.toContain('forearms');
    expect(lit('back')).not.toContain('triceps');
  });
});

describe('MuscleSelector — Full Body (derived)', () => {
  it('Full Body on lights everything, off restores the previous selection', () => {
    render(<Harness />);
    clickGroup('chest');
    clickGroup('abs');

    clickGroup('full_body'); // on
    expect(lit('front')).toEqual(expected(MUSCLE_GROUP_VALUES, 'front'));
    expect(lit('back')).toEqual(expected(MUSCLE_GROUP_VALUES, 'back'));

    clickGroup('full_body'); // off -> restore
    expect(lit('front')).toEqual(expected(['abs', 'chest'], 'front'));
    expect(lit('back')).toEqual(expected(['abs', 'chest'], 'back'));
  });

  it('Full Body off clears everything when there was no previous selection', () => {
    render(<Harness />);
    clickGroup('full_body'); // on from empty
    clickGroup('full_body'); // off

    expect(lit('front')).toEqual([]);
    expect(lit('back')).toEqual([]);
    expect(screen.getByRole('button', { name: 'Full Body' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
  });

  it('clicking one group while Full Body is on deselects only it and turns Full Body off', () => {
    render(<Harness />);
    clickGroup('full_body'); // select all
    clickGroup('arms'); // drop arms only

    expect(screen.getByRole('button', { name: 'Full Body' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    const remaining = MUSCLE_GROUP_VALUES.filter((g) => g !== 'arms');
    expect(lit('front')).toEqual(expected(remaining, 'front'));
    expect(lit('back')).toEqual(expected(remaining, 'back'));
    expect(lit('front')).not.toContain('biceps');
    expect(lit('back')).not.toContain('triceps');
  });

  it('manually selecting all 7 shows Full Body as active', () => {
    render(<Harness />);
    MUSCLE_GROUP_VALUES.forEach(clickGroup);

    expect(screen.getByRole('button', { name: 'Full Body' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(lit('front')).toEqual(expected(MUSCLE_GROUP_VALUES, 'front'));
    expect(lit('back')).toEqual(expected(MUSCLE_GROUP_VALUES, 'back'));
  });
});

describe('MuscleSelector — accessibility', () => {
  it('exposes buttons in a labelled group with pressed state and a live region', () => {
    render(<Harness />);
    expect(screen.getByRole('group', { name: 'Muscle groups' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Abs' })).toHaveAttribute('aria-pressed', 'false');

    clickGroup('abs');
    expect(screen.getByRole('button', { name: 'Abs' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText(/Selected focus areas: Abs/)).toBeInTheDocument();
  });

  it('renders both anatomy figures with accessible labels', () => {
    render(<Harness />);
    expect(screen.getByRole('img', { name: /Front view/ })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Back view/ })).toBeInTheDocument();
  });

  it('clicking a muscle region toggles its parent group', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: 'Pectorals' }));

    expect(screen.getByRole('button', { name: 'Chest' })).toHaveAttribute('aria-pressed', 'true');
    expect(lit('front')).toEqual(['pectorals']);
  });
});
