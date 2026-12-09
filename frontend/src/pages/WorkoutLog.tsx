// ---------------------------------------------------------------------------
// Page 3 — Workout Log
// Record completed workouts (date, exercise, reps, duration, status),
// edit / delete records and review history in chronological order.
// ---------------------------------------------------------------------------

import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext';
import { RestTimer } from '../components/RestTimer';
import type { LogEntry } from '../types';
import { EXERCISES, EXERCISE_MAP } from '../data/exercises';
import { summarize } from '../logic/stats';
import { formatDuration, formatShort, todayISO } from '../utils/date';
import { uid } from '../utils/id';
import {
  ActivityIcon,
  CalendarIcon,
  CheckCircleIcon,
  CheckIcon,
  ClockIcon,
  EditIcon,
  PlusIcon,
  RefreshIcon,
  SearchIcon,
  TrashIcon,
} from '../components/Icons';
import {
  Button,
  Card,
  EmptyState,
  Field,
  Modal,
  SectionHeader,
  Select,
  Stat,
  TextInput,
  Textarea,
} from '../components/ui';

interface FormState {
  date: string;
  exerciseName: string;
  reps: string;
  durationSeconds: string;
  completed: boolean;
  notes: string;
}

const EMPTY_FORM: FormState = {
  date: todayISO(),
  exerciseName: '',
  reps: '0',
  durationSeconds: '300',
  completed: true,
  notes: '',
};

/** Modal form used for both creating and editing a record. */
function LogFormModal({
  open,
  editing,
  onClose,
  onSave,
}: {
  open: boolean;
  editing: LogEntry | null;
  onClose: () => void;
  onSave: (values: Omit<LogEntry, 'id' | 'createdAt'>) => void;
}) {
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editing) {
      setForm({
        date: editing.date,
        exerciseName: editing.exerciseName,
        reps: String(editing.reps),
        durationSeconds: String(editing.durationSeconds),
        completed: editing.completed,
        notes: editing.notes ?? '',
      });
    } else {
      setForm(EMPTY_FORM);
    }
  }, [open, editing]);

  const set = (patch: Partial<FormState>) => setForm((f) => ({ ...f, ...patch }));

  /** When the typed name matches a library exercise, prefill defaults. */
  const onNameChange = (name: string) => {
    const match = EXERCISES.find((e) => e.name.toLowerCase() === name.trim().toLowerCase());
    if (match) {
      set({
        exerciseName: name,
        reps: match.defaultReps > 0 ? String(match.defaultReps) : form.reps,
        durationSeconds: String(match.defaultDurationSec || form.durationSeconds),
      });
    } else {
      set({ exerciseName: name });
    }
  };

  const handleSave = () => {
    if (!form.exerciseName.trim()) {
      setError('Please enter or pick an exercise name.');
      return;
    }
    if (!form.date) {
      setError('Please choose a workout date.');
      return;
    }
    const reps = Number(form.reps);
    const seconds = Number(form.durationSeconds);
    if (!Number.isFinite(reps) || reps < 0) {
      setError('Reps must be a number of 0 or more.');
      return;
    }
    if (!Number.isFinite(seconds) || seconds <= 0) {
      setError('Duration must be a positive number of seconds.');
      return;
    }
    setError('');
    const exerciseId =
      EXERCISES.find((e) => e.name.toLowerCase() === form.exerciseName.trim().toLowerCase())?.id ??
      `custom-${uid('ex')}`;
    onSave({
      date: form.date,
      exerciseId,
      exerciseName: form.exerciseName.trim(),
      reps: Math.round(reps),
      durationSeconds: Math.round(seconds),
      completed: form.completed,
      notes: form.notes.trim(),
    });
    onClose();
  };

  return (
    <Modal
      open={open}
      title={editing ? 'Edit workout record' : 'Record a workout'}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleSave}>
            {editing ? 'Save changes' : 'Save record'}
          </Button>
        </>
      }
    >
      {error && <div className="form-error">{error}</div>}

      <div className="form-grid">
        <Field label="Workout date">
          <TextInput type="date" value={form.date} onChange={(v) => set({ date: v })} />
        </Field>
        <Field label="Exercise name" hint="Start typing to match the library">
          <input
            className="input"
            list="exercise-options"
            placeholder="e.g. Bodyweight Squat"
            value={form.exerciseName}
            onChange={(e) => onNameChange(e.target.value)}
          />
          <datalist id="exercise-options">
            {EXERCISES.map((e) => (
              <option key={e.id} value={e.name} />
            ))}
          </datalist>
        </Field>
        <Field label="Repetitions" hint="Use 0 for time-based exercises">
          <TextInput type="number" min={0} value={form.reps} onChange={(v) => set({ reps: v })} />
        </Field>
        <Field label="Duration (seconds)">
          <TextInput
            type="number"
            min={1}
            value={form.durationSeconds}
            onChange={(v) => set({ durationSeconds: v })}
          />
        </Field>
        <Field label="Completion status">
          <Select
            value={form.completed ? 'done' : 'partial'}
            onChange={(v) => set({ completed: v === 'done' })}
            options={[
              { value: 'done', label: 'Completed' },
              { value: 'partial', label: 'Not completed / partial' },
            ]}
          />
        </Field>
      </div>

      <Field label="Notes (optional)">
        <Textarea
          value={form.notes}
          onChange={(v) => set({ notes: v })}
          placeholder="How did it feel? Any weights, distance or adjustments?"
        />
      </Field>
    </Modal>
  );
}

export function WorkoutLog() {
  const { log, addLog, updateLog, deleteLog, clearLog } = useApp();

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<LogEntry | null>(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'completed' | 'partial'>('all');
  const [confirmClear, setConfirmClear] = useState(false);

  const summary = useMemo(() => summarize(log), [log]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = log
      .filter((e) => {
        const matchQuery =
          q === '' || e.exerciseName.toLowerCase().includes(q) || e.notes.toLowerCase().includes(q);
        const matchStatus =
          statusFilter === 'all' ||
          (statusFilter === 'completed' && e.completed) ||
          (statusFilter === 'partial' && !e.completed);
        return matchQuery && matchStatus;
      })
      .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : a.createdAt < b.createdAt ? 1 : -1));

    const map = new Map<string, LogEntry[]>();
    filtered.forEach((e) => {
      const list = map.get(e.date) ?? [];
      list.push(e);
      map.set(e.date, list);
    });
    return Array.from(map.entries());
  }, [log, query, statusFilter]);

  const openCreate = () => {
    setEditing(null);
    setFormOpen(true);
  };

  const openEdit = (entry: LogEntry) => {
    setEditing(entry);
    setFormOpen(true);
  };

  return (
    <div className="page">
      {/* ------------------------------- Summary ------------------------------- */}
      <div className="stat-grid">
        <Stat
          label="Total records"
          value={summary.totalEntries}
          hint="All time"
          icon={<CalendarIcon size={18} />}
          tone="blue"
        />
        <Stat
          label="Completed workouts"
          value={summary.completedEntries}
          hint={`${summary.completionRate}% of records`}
          icon={<CheckCircleIcon size={18} />}
          tone="green"
        />
        <Stat
          label="Total time"
          value={formatDuration(summary.totalSeconds)}
          hint="Completed only"
          icon={<ClockIcon size={18} />}
          tone="violet"
        />
        <Stat
          label="Total reps"
          value={summary.totalReps}
          hint="Completed only"
          icon={<RefreshIcon size={18} />}
          tone="amber"
        />
      </div>

      {/* ------------------------------ Rest Timer ----------------------------- */}
      <RestTimer />

      {/* -------------------------------- Toolbar ------------------------------ */}
      <Card>
        <SectionHeader
          title="Workout history"
          subtitle="Newest first. Edit or remove any entry anytime."
          action={
            <div className="toolbar-actions">
              {log.length > 0 && (
                <Button variant="ghost" size="sm" onClick={() => setConfirmClear(true)}>
                  Clear history
                </Button>
              )}
              <Button variant="primary" onClick={openCreate} icon={<PlusIcon size={15} />}>
                Record workout
              </Button>
            </div>
          }
        />

        <div className="log-toolbar">
          <div className="search-wrap">
            <span className="search-icon" aria-hidden="true">
              <SearchIcon size={15} />
            </span>
            <input
              className="input search-input"
              placeholder="Search by exercise or notes…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <Select
            value={statusFilter}
            onChange={(v) => setStatusFilter(v as typeof statusFilter)}
            options={[
              { value: 'all', label: 'All statuses' },
              { value: 'completed', label: 'Completed only' },
              { value: 'partial', label: 'Not completed' },
            ]}
          />
        </div>
      </Card>

      {/* --------------------------------- List -------------------------------- */}
      {log.length === 0 ? (
        <EmptyState
          icon={<ActivityIcon size={26} />}
          title="No workouts logged yet"
          message="Record your first workout to start tracking your progress. Your history will appear here."
          action={
            <Button variant="primary" onClick={openCreate} icon={<PlusIcon size={15} />}>
              Record your first workout
            </Button>
          }
        />
      ) : grouped.length === 0 ? (
        <EmptyState
          icon={<SearchIcon size={26} />}
          title="No matching records"
          message="No workout records match your current search or status filter."
          action={
            <Button
              variant="primary"
              onClick={() => {
                setQuery('');
                setStatusFilter('all');
              }}
            >
              Clear filters
            </Button>
          }
        />
      ) : (
        <div className="log-groups">
          {grouped.map(([date, entries]) => (
            <div key={date} className="log-group">
              <div className="log-group-head">
                <span className="log-group-date">{formatShort(date)}</span>
                <span className="muted small">
                  {entries.filter((e) => e.completed).length}/{entries.length} completed
                </span>
              </div>

              <div className="log-rows">
                {entries.map((entry) => {
                  const known = EXERCISE_MAP[entry.exerciseId];
                  return (
                    <div
                      key={entry.id}
                      className={`log-row${entry.completed ? '' : ' log-row-incomplete'}`}
                    >
                      <div
                        className="log-status-dot"
                        title={entry.completed ? 'Completed' : 'Not completed'}
                      >
                        {entry.completed ? <CheckIcon size={13} /> : '–'}
                      </div>
                      <div className="log-main">
                        <div className="log-name">
                          <span>{entry.exerciseName}</span>
                          {known && <span className="log-inline-tag">· {known.category}</span>}
                          {!entry.completed && <span className="log-inline-tag warn">· Partial</span>}
                        </div>
                        <div className="log-meta">
                          {entry.reps > 0 && <span>{entry.reps} reps</span>}
                          <span>{formatDuration(entry.durationSeconds)}</span>
                          {entry.notes && <span className="log-notes">“{entry.notes}”</span>}
                        </div>
                      </div>
                      <div className="log-actions">
                        <button
                          type="button"
                          className="icon-btn"
                          title="Edit"
                          onClick={() => openEdit(entry)}
                        >
                          <EditIcon size={14} />
                        </button>
                        <button
                          type="button"
                          className="icon-btn"
                          title="Delete"
                          onClick={() => deleteLog(entry.id)}
                        >
                          <TrashIcon size={14} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* -------------------------------- Modals ------------------------------- */}
      <LogFormModal
        open={formOpen}
        editing={editing}
        onClose={() => setFormOpen(false)}
        onSave={(values) => {
          if (editing) updateLog(editing.id, values);
          else addLog(values);
        }}
      />

      <Modal
        open={confirmClear}
        title="Clear workout history?"
        onClose={() => setConfirmClear(false)}
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmClear(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                clearLog();
                setConfirmClear(false);
              }}
            >
              Clear everything
            </Button>
          </>
        }
      >
        <p className="muted">
          This permanently removes all {log.length} workout records. This cannot be undone.
        </p>
      </Modal>
    </div>
  );
}
