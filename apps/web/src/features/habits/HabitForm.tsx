import {
  type CoreDto,
  createHabitSchema,
  type HabitDto,
  type HabitType,
  LIMITS,
  type ScheduleType,
  type TimeOfDay,
} from '@notch/shared';
import { Info } from 'lucide-react';
import { type ReactNode, useId, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { FormAlert } from '@/components/form/FormAlert';
import { SelectField } from '@/components/form/SelectField';
import { TextField } from '@/components/form/TextField';
import { SegmentedControl } from '@/components/SegmentedControl';
import { Stepper } from '@/components/Stepper';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field';
import { WeekdayPicker } from '@/components/WeekdayPicker';
import { applyServerError } from '@/lib/forms';
import { intervalText } from '@/lib/habit-format';
import { useToday } from '@/lib/use-today';
import { cn } from '@/lib/utils';
import {
  changedFields,
  formFieldForPath,
  habitFormResolver,
  type HabitFormField,
  type HabitFormValues,
  editNote,
  minutesHint,
  resetForSchedule,
  resetForType,
  startDateRange,
  toHabitInput,
} from './habit-form';
import { parseNumber, SCHEDULES, TYPE_HINTS, TYPES } from './habit-options';
import { useCreateHabit, useUpdateHabit } from './hooks';

const TIMES_OF_DAY = [
  { value: 'MORNING', label: 'Morning' },
  { value: 'AFTERNOON', label: 'Afternoon' },
  { value: 'EVENING', label: 'Evening' },
  { value: 'ANYTIME', label: 'Anytime' },
] as const satisfies readonly { value: TimeOfDay; label: string }[];

/** What an edit can still change about how a habit repeats (not whether it's daily or weekly). */
const EDITABLE_SCHEDULE: Record<ScheduleType, string> = {
  DAILY: 'its interval',
  SPECIFIC_DAYS: 'its days',
  TIMES_PER_WEEK: 'its count',
};

const FIELDS: HabitFormField[] = [
  'name',
  'coreId',
  'type',
  'unit',
  'target',
  'scheduleType',
  'daysOfWeek',
  'timesPerWeek',
  'intervalDays',
  'timeOfDay',
  'startDate',
];

/**
 * The full habit form: creating (in `AddHabitDialog`) or editing (on its own page). In a dialog
 * the fields scroll between the dialog's title and the actions, which stay in view.
 */
export function HabitForm({
  habit,
  cores,
  initial,
  variant,
  cancel,
  onSaved,
}: {
  /** Editing this habit; creating without it. */
  habit?: HabitDto;
  cores: readonly CoreDto[];
  initial: HabitFormValues;
  variant: 'page' | 'dialog';
  /** The Cancel button: a link back on a page, a close button in a dialog. */
  cancel: ReactNode;
  /** After a successful save (and its toast). */
  onSaved: () => void;
}) {
  const editing = habit !== undefined;
  const dialog = variant === 'dialog';
  const today = useToday();
  const create = useCreateHabit();
  const update = useUpdateHabit();
  const [formError, setFormError] = useState<string | null>(null);
  const [resolver] = useState(() => habitFormResolver({ today, editing }));
  const form = useForm<HabitFormValues>({ defaultValues: initial, resolver });
  const values = useWatch({ control: form.control }) as HabitFormValues;
  const ids = {
    type: useId(),
    typeHint: useId(),
    schedule: useId(),
    scheduleHint: useId(),
    days: useId(),
    time: useId(),
  };

  const patch = (changes: Partial<HabitFormValues>) => {
    for (const [field, value] of Object.entries(changes)) {
      form.setValue(field as HabitFormField, value as never, { shouldDirty: true });
    }
    form.clearErrors();
  };

  const onSubmit = form.handleSubmit(async (submitted) => {
    setFormError(null);
    try {
      if (habit) {
        const changes = changedFields(habit, submitted);
        if (changes && Object.keys(changes).length > 0) {
          await update.mutateAsync({ id: habit.id, input: changes });
          toast.success(`Saved ${submitted.name.trim()}.`);
        }
      } else {
        await create.mutateAsync(createHabitSchema.parse(toHabitInput(submitted)));
        toast.success(`Added ${submitted.name.trim()}.`);
      }
      onSaved();
    } catch (error) {
      setFormError(
        applyServerError(form, error, { fields: FIELDS, fieldForPath: formFieldForPath }),
      );
    }
  });

  const range = startDateRange(today);
  const note = editing ? editNote(habit, values) : null;

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      className={dialog ? 'flex min-h-0 flex-1 flex-col' : 'flex flex-col gap-8'}
    >
      <div
        className={
          dialog ? 'flex min-h-0 flex-col gap-7 overflow-y-auto px-5 pt-1 pb-4 sm:px-6' : 'contents'
        }
      >
        {/* In a dialog, it goes by the actions instead: up here it could be scrolled away. */}
        {!dialog && <FormAlert message={formError} />}

        <Section title="Basics" plain={dialog}>
          <TextField
            control={form.control}
            name="name"
            label="Name"
            autoComplete="off"
            autoFocus={!editing}
          />
          <SelectField
            control={form.control}
            name="coreId"
            label="Core"
            options={cores.map((core) => ({ value: core.id, label: core.name }))}
          />
        </Section>

        <Section title="What you track" plain={dialog}>
          <div className="flex flex-col gap-2">
            <FieldLabel id={ids.type}>Type</FieldLabel>
            <SegmentedControl<HabitType>
              value={values.type}
              onChange={(type) => patch(resetForType(form.getValues(), type))}
              options={TYPES}
              disabled={editing}
              aria-labelledby={ids.type}
              aria-describedby={ids.typeHint}
            />
            <FieldDescription id={ids.typeHint}>
              {editing ? 'To change the type, create a new habit.' : TYPE_HINTS[values.type]}
            </FieldDescription>
          </div>

          {values.type === 'COUNT' && (
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                control={form.control}
                name="target"
                label="Target"
                type="number"
                inputMode="numeric"
                min={1}
                parse={parseNumber}
              />
              <TextField
                control={form.control}
                name="unit"
                label="Unit (optional)"
                placeholder="e.g. pages"
                autoComplete="off"
              />
            </div>
          )}
          {values.type === 'DURATION' && (
            <TextField
              control={form.control}
              name="target"
              label="Target (minutes)"
              type="number"
              inputMode="numeric"
              min={1}
              parse={parseNumber}
              description={minutesHint(values.target)}
            />
          )}
        </Section>

        <Section title="When" plain={dialog}>
          <div className="flex flex-col gap-2">
            <FieldLabel id={ids.schedule}>Repeat</FieldLabel>
            <SegmentedControl<ScheduleType>
              value={values.scheduleType}
              onChange={(scheduleType) => patch(resetForSchedule(form.getValues(), scheduleType))}
              options={SCHEDULES}
              disabled={editing}
              aria-labelledby={ids.schedule}
              aria-describedby={editing ? ids.scheduleHint : undefined}
            />
            {editing && (
              <FieldDescription id={ids.scheduleHint}>
                To switch between Daily, Weekly and Times a week, create a new habit. You can still
                change {EDITABLE_SCHEDULE[values.scheduleType]}.
              </FieldDescription>
            )}
          </div>

          {values.scheduleType === 'DAILY' && (
            <Controller
              control={form.control}
              name="intervalDays"
              render={({ field, fieldState }) => (
                <div className="flex flex-col gap-2">
                  <Stepper
                    value={field.value}
                    onChange={field.onChange}
                    min={1}
                    max={LIMITS.intervalDays}
                    format={intervalText}
                    label="days between"
                  />
                  <FieldError errors={[fieldState.error]} />
                </div>
              )}
            />
          )}
          {values.scheduleType === 'SPECIFIC_DAYS' && (
            <Controller
              control={form.control}
              name="daysOfWeek"
              render={({ field, fieldState }) => (
                <div className="flex flex-col gap-2">
                  <FieldLabel id={ids.days}>Days</FieldLabel>
                  <WeekdayPicker
                    value={field.value}
                    onChange={field.onChange}
                    invalid={fieldState.invalid}
                    aria-labelledby={ids.days}
                  />
                  <FieldError errors={[fieldState.error]} />
                </div>
              )}
            />
          )}
          {values.scheduleType === 'TIMES_PER_WEEK' && (
            <Controller
              control={form.control}
              name="timesPerWeek"
              render={({ field, fieldState }) => (
                <div className="flex flex-col gap-2">
                  <Stepper
                    value={field.value}
                    onChange={field.onChange}
                    min={1}
                    max={LIMITS.timesPerWeek}
                    format={(n) => `${n}× a week`}
                    label="times a week"
                  />
                  <FieldError errors={[fieldState.error]} />
                </div>
              )}
            />
          )}

          <div className="flex flex-col gap-2">
            <FieldLabel id={ids.time}>Time of day</FieldLabel>
            <Controller
              control={form.control}
              name="timeOfDay"
              render={({ field }) => (
                <SegmentedControl<TimeOfDay>
                  value={field.value}
                  onChange={field.onChange}
                  options={TIMES_OF_DAY}
                  aria-labelledby={ids.time}
                  // Four labels don't fit side by side on a phone.
                  wrapOnPhone
                />
              )}
            />
          </div>

          {!editing && (
            <TextField
              control={form.control}
              name="startDate"
              label="Start date"
              type="date"
              min={range.min}
              max={range.max}
              description="Starting in the last few days lets you log them."
            />
          )}
        </Section>

        {note && (
          <Alert>
            <Info aria-hidden="true" />
            <AlertDescription>{note}</AlertDescription>
          </Alert>
        )}
      </div>

      {dialog && formError && (
        <div className="px-5 pt-3 sm:px-6">
          <FormAlert message={formError} />
        </div>
      )}
      <div
        className={cn(
          'flex flex-col-reverse gap-2 sm:flex-row sm:justify-end',
          dialog && 'px-5 pt-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:pb-6',
        )}
      >
        {cancel}
        <Button
          type="submit"
          size={dialog ? 'default' : 'lg'}
          disabled={form.formState.isSubmitting}
        >
          {form.formState.isSubmitting ? 'Saving…' : editing ? 'Save changes' : 'Add habit'}
        </Button>
      </div>
    </form>
  );
}

/** A titled group of fields: a white card on a page; in a dialog, which is white itself, no card. */
function Section({
  title,
  plain,
  children,
}: {
  title: string;
  plain: boolean;
  children: ReactNode;
}) {
  return (
    <fieldset className="flex min-w-0 flex-col">
      <legend
        className={cn('mb-3 font-semibold tracking-tight', plain ? 'text-base' : 'px-1 text-xl')}
      >
        {title}
      </legend>
      <FieldGroup className={cn('gap-5', !plain && 'rounded-3xl bg-card p-5 sm:p-7')}>
        {children}
      </FieldGroup>
    </fieldset>
  );
}
