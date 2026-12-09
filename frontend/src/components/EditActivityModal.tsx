// ---------------------------------------------------------------------------
// Edit / reschedule / delete a single plan activity.
// ---------------------------------------------------------------------------

import { useEffect, useState } from 'react';
import type { DayOfWeek, PlanActivity } from '../types';
import { DAYS, labelOf } from '../data/meta';
import { Button, Field, Modal, Select, TextInput } from './ui';

const DAY_OPTIONS = DAYS.map((d) => ({ value: d.value, label: d.label }));

export function EditActivityModal({
  open,
  day,
  activity,
  onClose,
  onSave,
  onMove,
  onDelete,
}: {
  open: boolean;
  day: DayOfWeek | null;
  activity: PlanActivity | null;
  onClose: () => void;
  onSave: (day: DayOfWeek, activityId: string, patch: Partial<PlanActivity>) => void;
  onMove: (from: DayOfWeek, to: DayOfWeek, activityId: string) => void;
  onDelete: (day: DayOfWeek, activityId: string) => void;
}) {
  const [sets, setSets] = useState('3');
  const [reps, setReps] = useState('10');
  const [durationMin, setDurationMin] = useState('10');
  const [targetDay, setTargetDay] = useState<DayOfWeek>('Mon');

  // Reset the form whenever a different activity is opened.
  useEffect(() => {
    if (activity && day) {
      setSets(String(activity.sets));
      setReps(String(activity.reps));
      setDurationMin(String(activity.durationMin));
      setTargetDay(day);
    }
  }, [activity, day]);

  if (!activity || !day) return null;

  const parse = (v: string, fallback: number) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : fallback;
  };

  const handleSave = () => {
    const s = Math.max(1, parse(sets, activity.sets));
    const r = Math.max(0, parse(reps, activity.reps));
    const d = Math.max(1, parse(durationMin, activity.durationMin));
    const target = r > 0 ? `${s} × ${r} reps` : activity.target;

    if (targetDay !== day) {
      // Save the edited values, then move the activity to the new day.
      onSave(day, activity.id, { sets: s, reps: r, durationMin: d, target });
      onMove(day, targetDay, activity.id);
    } else {
      onSave(day, activity.id, { sets: s, reps: r, durationMin: d, target });
    }
    onClose();
  };

  return (
    <Modal
      open={open}
      title={`Edit — ${activity.name}`}
      onClose={onClose}
      footer={
        <div className="modal-footer-row">
          <Button
            variant="danger"
            onClick={() => {
              onDelete(day, activity.id);
              onClose();
            }}
          >
            Remove
          </Button>
          <div className="modal-footer-right">
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" onClick={handleSave}>
              Save changes
            </Button>
          </div>
        </div>
      }
    >
      <div className="form-grid">
        <Field label="Sets">
          <TextInput type="number" min={1} value={sets} onChange={setSets} />
        </Field>
        <Field label="Reps" hint="Use 0 for time-based exercises">
          <TextInput type="number" min={0} value={reps} onChange={setReps} />
        </Field>
        <Field label="Duration (minutes)">
          <TextInput type="number" min={1} value={durationMin} onChange={setDurationMin} />
        </Field>
        <Field label="Reschedule to" hint={`Currently on ${labelOf(DAYS, day)}`}>
          <Select value={targetDay} onChange={(v) => setTargetDay(v as DayOfWeek)} options={DAY_OPTIONS} />
        </Field>
      </div>
    </Modal>
  );
}
