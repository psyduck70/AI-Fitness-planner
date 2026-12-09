// ---------------------------------------------------------------------------
// "Add exercise" picker modal, shared by the My Plan page.
// Lets the user search / filter the library and drop exercises into a day.
// ---------------------------------------------------------------------------

import { useMemo, useState } from 'react';
import type { Category, DayOfWeek, Exercise } from '../types';
import { EXERCISES } from '../data/exercises';
import { CATEGORIES, EQUIPMENT } from '../data/meta';
import { CategoryIcon, PlusIcon } from './Icons';
import { Button, Chip, Modal, TextInput } from './ui';

export function AddExerciseModal({
  open,
  day,
  onClose,
  onAdd,
}: {
  open: boolean;
  day: DayOfWeek | null;
  onClose: () => void;
  onAdd: (day: DayOfWeek, exercise: Exercise) => void;
}) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category | 'All'>('All');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return EXERCISES.filter((ex) => {
      const matchesCategory = category === 'All' || ex.category === category;
      const matchesQuery =
        q === '' ||
        ex.name.toLowerCase().includes(q) ||
        ex.category.toLowerCase().includes(q) ||
        (EQUIPMENT.find((e) => e.value === ex.equipment)?.label ?? '').toLowerCase().includes(q);
      return matchesCategory && matchesQuery;
    });
  }, [query, category]);

  const handleAdd = (exercise: Exercise) => {
    if (!day) return;
    onAdd(day, exercise);
  };

  return (
    <Modal
      open={open}
      title={day ? `Add exercises to ${day}` : 'Add exercise'}
      onClose={onClose}
      footer={
        <Button variant="secondary" onClick={onClose}>
          Done
        </Button>
      }
    >
      <div className="picker-controls">
        <TextInput value={query} onChange={setQuery} placeholder="Search exercises…" />
        <div className="chip-row">
          <Chip active={category === 'All'} onClick={() => setCategory('All')}>
            All
          </Chip>
          {CATEGORIES.map((c) => (
            <Chip
              key={c}
              active={category === c}
              onClick={() => setCategory(c)}
              icon={<CategoryIcon category={c} size={14} />}
            >
              {c}
            </Chip>
          ))}
        </div>
      </div>

      <div className="picker-list">
        {results.length === 0 && <p className="muted">No exercises match your search.</p>}
        {results.map((ex) => (
          <div key={ex.id} className="picker-row">
            <div className={`category-icon cat-${ex.category.toLowerCase()}`}>
              <CategoryIcon category={ex.category} size={18} />
            </div>
            <div className="picker-row-main">
              <div className="picker-row-name">{ex.name}</div>
              <div className="picker-row-meta">
                {ex.category} · {ex.recommendation} · {ex.difficulty}
              </div>
            </div>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => handleAdd(ex)}
              icon={<PlusIcon size={14} />}
            >
              Add
            </Button>
          </div>
        ))}
      </div>
    </Modal>
  );
}
