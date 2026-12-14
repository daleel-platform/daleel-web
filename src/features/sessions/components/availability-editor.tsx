import { useMemo } from 'react';
import { useFieldArray, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { CalendarClock, Plus, Trash2 } from 'lucide-react';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { useToast } from '@/hooks/use-toast';
import {
  useMyAvailability,
  useUpdateAvailability,
} from '../hooks/use-availability';
import {
  availabilitySchema,
  type AvailabilityFormData,
} from '../schemas/sessions.schemas';
import { DAY_NAMES, getLocalTimeZone } from '../utils/session-format';

/** Week starts on Monday in the editor; values stay 0 = Sunday. */
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];

const TIME_OPTIONS = Array.from({ length: 49 }, (_, index) => {
  const hours = String(Math.floor(index / 2)).padStart(2, '0');
  return `${hours}:${index % 2 === 0 ? '00' : '30'}`;
});

const selectClass =
  'h-9 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-800 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 transition-all';

export function AvailabilityEditor() {
  const toast = useToast();
  const { data, isLoading, isError, error, refetch } = useMyAvailability();
  const updateMutation = useUpdateAvailability();

  const timeZones = useMemo(() => Intl.supportedValuesOf('timeZone'), []);

  // A mentor who never saved availability starts in their browser's timezone.
  const initialValues = useMemo<AvailabilityFormData | undefined>(
    () =>
      data && {
        timezone:
          data.windows.length === 0 ? getLocalTimeZone() : data.timezone,
        windows: data.windows,
      },
    [data],
  );

  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isDirty },
  } = useForm<AvailabilityFormData>({
    resolver: zodResolver(availabilitySchema),
    values: initialValues,
    defaultValues: { timezone: getLocalTimeZone(), windows: [] },
  });
  const { fields, append, remove } = useFieldArray({
    control,
    name: 'windows',
  });
  const timezone = useWatch({ control, name: 'timezone' });

  const onSubmit = (values: AvailabilityFormData) => {
    updateMutation.mutate(values, {
      onSuccess: () => toast.success('Availability saved.'),
      onError: (err) =>
        toast.error(err.message || 'Could not save your availability.'),
    });
  };

  const zoneOptions = timeZones.includes(timezone)
    ? timeZones
    : [timezone, ...timeZones];

  return (
    <Card className="p-6 sm:p-8 space-y-6">
      <div className="flex items-start gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700">
          <CalendarClock className="h-5 w-5" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-base font-bold text-slate-900">
            Session availability
          </h2>
          <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
            Mentees can request 30- or 60-minute sessions during these hours, at
            least 12 hours ahead. You approve every request.
          </p>
        </div>
      </div>

      {isLoading ? (
        <div className="flex h-32 items-center justify-center">
          <div className="h-6 w-6 animate-spin rounded-full border-4 border-teal-600 border-t-transparent" />
        </div>
      ) : isError ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700 space-y-2">
          <p>{error.message || 'Could not load your availability.'}</p>
          <Button variant="outline" size="xs" onClick={() => void refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <form
          noValidate
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-5"
        >
          <div className="flex flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
            <label
              htmlFor="availability-timezone"
              className="text-xs font-semibold text-slate-700"
            >
              Timezone
            </label>
            <select
              id="availability-timezone"
              className={`${selectClass} sm:min-w-64`}
              {...register('timezone')}
            >
              {zoneOptions.map((zone) => (
                <option key={zone} value={zone}>
                  {zone.replaceAll('_', ' ')}
                </option>
              ))}
            </select>
          </div>

          <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200">
            {DAY_ORDER.map((dayOfWeek) => {
              const dayFields = fields
                .map((field, index) => ({ field, index }))
                .filter(({ field }) => field.dayOfWeek === dayOfWeek);

              return (
                <li
                  key={dayOfWeek}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start"
                >
                  <span className="w-28 shrink-0 pt-2 text-xs font-bold text-slate-800">
                    {DAY_NAMES[dayOfWeek]}
                  </span>

                  <div className="flex-1 space-y-2">
                    {dayFields.length === 0 && (
                      <p className="pt-2 text-xs text-slate-400">Unavailable</p>
                    )}

                    {dayFields.map(({ field, index }) => {
                      const windowErrors = errors.windows?.[index];
                      const message =
                        windowErrors?.startTime?.message ??
                        windowErrors?.endTime?.message;
                      return (
                        <div key={field.id}>
                          <div className="flex items-center gap-2">
                            <select
                              aria-label={`${DAY_NAMES[dayOfWeek]} start time`}
                              className={selectClass}
                              {...register(`windows.${index}.startTime`)}
                            >
                              {TIME_OPTIONS.slice(0, -1).map((time) => (
                                <option key={time} value={time}>
                                  {time}
                                </option>
                              ))}
                            </select>
                            <span className="text-xs text-slate-400">to</span>
                            <select
                              aria-label={`${DAY_NAMES[dayOfWeek]} end time`}
                              className={selectClass}
                              {...register(`windows.${index}.endTime`)}
                            >
                              {TIME_OPTIONS.slice(1).map((time) => (
                                <option key={time} value={time}>
                                  {time}
                                </option>
                              ))}
                            </select>
                            <Button
                              variant="ghost"
                              size="xs"
                              aria-label={`Remove ${DAY_NAMES[dayOfWeek]} time`}
                              onClick={() => remove(index)}
                            >
                              <Trash2
                                className="h-3.5 w-3.5 text-slate-400"
                                aria-hidden="true"
                              />
                            </Button>
                          </div>
                          {message && (
                            <p className="mt-1 text-xs font-medium text-red-600">
                              {message}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <Button
                    variant="ghost"
                    size="xs"
                    leftIcon={
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    }
                    onClick={() =>
                      append({
                        dayOfWeek,
                        startTime: '09:00',
                        endTime: '17:00',
                      })
                    }
                    className="self-start text-teal-800"
                  >
                    Add time
                  </Button>
                </li>
              );
            })}
          </ul>

          <div className="flex items-center justify-end gap-3">
            {isDirty && (
              <span className="text-xs text-slate-500">Unsaved changes</span>
            )}
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={updateMutation.isPending}
              disabled={!isDirty}
            >
              Save availability
            </Button>
          </div>
        </form>
      )}
    </Card>
  );
}
