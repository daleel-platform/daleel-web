import { useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from 'react-router';
import {
  ArrowLeft,
  CalendarCheck,
  ChevronLeft,
  ChevronRight,
  Clock,
  Globe,
} from 'lucide-react';

import { ApiError } from '@/api/errors';
import { Button } from '@/components/button';
import { buttonClassName } from '@/components/button-styles';
import { Modal } from '@/components/modal';
import { TextInput } from '@/components/text-input';
import { ROUTES } from '@/routes/paths';
import { cn } from '@/utils/cn';
import { useMentorSlots } from '../hooks/use-mentor-slots';
import { useRequestSession } from '../hooks/use-sessions';
import {
  sessionDetailsSchema,
  type SessionDetailsFormData,
} from '../schemas/sessions.schemas';
import type { SessionDuration, Slot } from '../types/session.types';
import {
  BOOKING_HORIZON_DAYS,
  SESSION_CUTOFF_HOURS,
  formatDay,
  formatFullDay,
  formatTime,
  formatTimeRange,
  getLocalTimeZone,
  groupSlotsByDay,
} from '../utils/session-format';

const DAYS_PER_PAGE = 14;
/** Pages of two weeks that together reach the booking horizon. */
const MAX_PAGES = Math.ceil(BOOKING_HORIZON_DAYS / DAYS_PER_PAGE);
const DURATIONS: SessionDuration[] = [30, 60];

type Step = 'pick' | 'details' | 'sent';

export interface BookSessionModalProps {
  isOpen: boolean;
  onClose: () => void;
  mentorId: string;
  mentorName: string;
}

export function BookSessionModal({
  isOpen,
  onClose,
  mentorId,
  mentorName,
}: BookSessionModalProps) {
  const firstName = mentorName.split(' ')[0];
  const [step, setStep] = useState<Step>('pick');
  const [duration, setDuration] = useState<SessionDuration>(30);
  const [page, setPage] = useState(0);
  const [openedAt] = useState(() => Date.now());
  const [selectedDay, setSelectedDay] = useState<string | null>(null);
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null);
  const [slotTakenError, setSlotTakenError] = useState(false);

  const from = new Date(
    openedAt + page * DAYS_PER_PAGE * 24 * 60 * 60 * 1000,
  ).toISOString();
  // The last page is shorter, so it stops at the booking horizon.
  const pageDays = Math.min(
    DAYS_PER_PAGE,
    BOOKING_HORIZON_DAYS - page * DAYS_PER_PAGE,
  );
  const firstWeek = page * 2 + 1;
  const lastWeek = Math.ceil((page * DAYS_PER_PAGE + pageDays) / 7);
  const slotsQuery = useMentorSlots(
    mentorId,
    duration,
    from,
    pageDays,
    isOpen && step === 'pick',
  );
  const requestMutation = useRequestSession();

  const days = groupSlotsByDay(slotsQuery.data?.slots ?? []);
  const activeDay = days.find(([key]) => key === selectedDay) ?? days[0];

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors },
  } = useForm<SessionDetailsFormData>({
    resolver: zodResolver(sessionDetailsSchema),
    mode: 'onTouched',
    defaultValues: { topic: '', notes: '' },
  });
  const notesValue = useWatch({ control, name: 'notes' }) ?? '';

  const handleClose = () => {
    setStep('pick');
    setDuration(30);
    setPage(0);
    setSelectedDay(null);
    setSelectedSlot(null);
    setSlotTakenError(false);
    requestMutation.reset();
    reset();
    onClose();
  };

  const changeDuration = (next: SessionDuration) => {
    setDuration(next);
    setSelectedSlot(null);
  };

  const changePage = (next: number) => {
    setPage(next);
    setSelectedDay(null);
    setSelectedSlot(null);
  };

  const onSubmit = (data: SessionDetailsFormData) => {
    if (!selectedSlot) return;

    requestMutation.mutate(
      {
        mentorId,
        startAt: selectedSlot.startAt,
        durationMinutes: duration,
        topic: data.topic,
        notes: data.notes || undefined,
      },
      {
        onSuccess: () => setStep('sent'),
        onError: (error) => {
          // Someone else took the slot meanwhile: send the user back to pick.
          if (error instanceof ApiError && error.statusCode === 409) {
            setSelectedSlot(null);
            setSlotTakenError(true);
            setStep('pick');
          }
        },
      },
    );
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title={
        step === 'sent' ? 'Request sent' : `Book a session with ${firstName}`
      }
      description={
        step === 'pick'
          ? 'Choose a length and a time that works for you.'
          : step === 'details'
            ? 'Tell your mentor what you would like to cover.'
            : undefined
      }
      maxWidth="lg"
    >
      {step === 'pick' && (
        <div className="space-y-5 pt-2">
          {/* Duration */}
          <div
            role="radiogroup"
            aria-label="Session length"
            className="grid grid-cols-2 gap-2"
          >
            {DURATIONS.map((option) => (
              <button
                key={option}
                type="button"
                role="radio"
                aria-checked={duration === option}
                onClick={() => changeDuration(option)}
                className={cn(
                  'flex items-center justify-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold transition-all duration-150 cursor-pointer active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700',
                  duration === option
                    ? 'border-teal-700 bg-teal-50 text-teal-900'
                    : 'border-slate-200 text-slate-600 hover:border-teal-400',
                )}
              >
                <Clock className="h-4 w-4" aria-hidden="true" />
                {option} minutes
              </button>
            ))}
          </div>

          {slotTakenError && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-900">
              That time was just taken by someone else. Please pick another.
            </p>
          )}

          {/* Week navigation */}
          <div className="flex items-center justify-between">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-700">
              {page === 0
                ? 'Next two weeks'
                : firstWeek === lastWeek
                  ? `Week ${firstWeek}`
                  : `Weeks ${firstWeek}–${lastWeek}`}
            </p>
            <div className="flex gap-1">
              <Button
                variant="ghost"
                size="xs"
                aria-label="Earlier dates"
                disabled={page === 0}
                onClick={() => changePage(page - 1)}
              >
                <ChevronLeft className="h-4 w-4" aria-hidden="true" />
              </Button>
              <Button
                variant="ghost"
                size="xs"
                aria-label="Later dates"
                disabled={page === MAX_PAGES - 1}
                onClick={() => changePage(page + 1)}
              >
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
          </div>

          {slotsQuery.isLoading ? (
            <div className="flex h-40 items-center justify-center">
              <div className="h-6 w-6 animate-spin rounded-full border-4 border-teal-600 border-t-transparent" />
            </div>
          ) : slotsQuery.isError ? (
            <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700 space-y-2">
              <p>{slotsQuery.error.message || 'Could not load open times.'}</p>
              <Button
                variant="outline"
                size="xs"
                onClick={() => void slotsQuery.refetch()}
              >
                Try again
              </Button>
            </div>
          ) : !activeDay ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center">
              <p className="text-sm font-semibold text-slate-800">
                No open times on these dates
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Try later dates, the other session length, or send {firstName} a
                message.
              </p>
            </div>
          ) : (
            <>
              {/* Days with open times */}
              <div className="flex gap-2 overflow-x-auto pb-1">
                {days.map(([key, slots]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setSelectedDay(key);
                      setSelectedSlot(null);
                    }}
                    aria-pressed={activeDay[0] === key}
                    className={cn(
                      'shrink-0 rounded-xl border px-3 py-2 text-left transition-all duration-150 cursor-pointer active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700',
                      activeDay[0] === key
                        ? 'border-teal-700 bg-teal-700 text-white'
                        : 'border-slate-200 text-slate-700 hover:border-teal-400',
                    )}
                  >
                    <span className="block text-xs font-bold">
                      {formatDay(slots[0].startAt)}
                    </span>
                    <span
                      className={cn(
                        'block text-[11px]',
                        activeDay[0] === key
                          ? 'text-teal-100'
                          : 'text-slate-500',
                      )}
                    >
                      {slots.length} {slots.length === 1 ? 'time' : 'times'}
                    </span>
                  </button>
                ))}
              </div>

              {/* Times on the chosen day */}
              <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
                {activeDay[1].map((slot) => (
                  <button
                    key={slot.startAt}
                    type="button"
                    onClick={() => setSelectedSlot(slot)}
                    aria-pressed={selectedSlot?.startAt === slot.startAt}
                    className={cn(
                      'rounded-lg border px-2 py-2 text-xs font-semibold transition-all duration-150 cursor-pointer active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700',
                      selectedSlot?.startAt === slot.startAt
                        ? 'border-teal-700 bg-teal-700 text-white'
                        : 'border-slate-200 text-slate-700 hover:border-teal-400 hover:bg-teal-50/60',
                    )}
                  >
                    {formatTime(slot.startAt)}
                  </button>
                ))}
              </div>
            </>
          )}

          <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
            <Globe className="h-3.5 w-3.5" aria-hidden="true" />
            Times are shown in your timezone ({getLocalTimeZone()}).
          </p>

          <div className="flex justify-end gap-3 border-t border-slate-100 pt-4">
            <Button variant="ghost" size="sm" onClick={handleClose}>
              Cancel
            </Button>
            <Button
              variant="primary"
              size="sm"
              disabled={!selectedSlot}
              onClick={() => {
                setSlotTakenError(false);
                setStep('details');
              }}
            >
              Continue
            </Button>
          </div>
        </div>
      )}

      {step === 'details' && selectedSlot && (
        <form
          noValidate
          onSubmit={handleSubmit(onSubmit)}
          className="space-y-4 pt-2"
        >
          <div className="rounded-xl border border-teal-100 bg-teal-50/60 p-3 text-xs text-teal-900">
            <p className="font-bold">{formatFullDay(selectedSlot.startAt)}</p>
            <p>
              {formatTimeRange(selectedSlot.startAt, selectedSlot.endAt)} ·{' '}
              {duration} minutes with {mentorName}
            </p>
          </div>

          <TextInput
            label="What would you like to discuss?"
            required
            autoFocus
            placeholder="e.g. Preparing for system design interviews"
            error={errors.topic?.message}
            {...register('topic')}
          />

          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <label
                htmlFor="session-notes"
                className="text-xs font-semibold text-slate-700"
              >
                Notes for your mentor (optional)
              </label>
              <span className="text-[11px] text-slate-400">
                {notesValue.length}/1000
              </span>
            </div>
            <textarea
              id="session-notes"
              rows={3}
              placeholder="Share any context, links or questions so your mentor can prepare."
              aria-invalid={Boolean(errors.notes)}
              aria-describedby={
                errors.notes ? 'session-notes-error' : undefined
              }
              className="w-full rounded-xl border border-slate-300 bg-white p-3 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-teal-600 focus:ring-2 focus:ring-teal-100 transition-all resize-none leading-relaxed"
              {...register('notes')}
            />
            {errors.notes && (
              <p
                id="session-notes-error"
                className="text-xs font-medium text-red-600"
              >
                {errors.notes.message}
              </p>
            )}
          </div>

          <p className="text-[11px] leading-relaxed text-slate-500">
            {firstName} needs to accept your request. If they don&apos;t respond
            by {SESSION_CUTOFF_HOURS} hours before the start, the request
            expires. You can cancel up to {SESSION_CUTOFF_HOURS} hours before
            the session.
          </p>

          {requestMutation.isError &&
            !(
              requestMutation.error instanceof ApiError &&
              requestMutation.error.statusCode === 409
            ) && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                {requestMutation.error.message ||
                  'Could not send your request. Please try again.'}
              </div>
            )}

          <div className="flex justify-between gap-3 border-t border-slate-100 pt-4">
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<ArrowLeft className="h-4 w-4" aria-hidden="true" />}
              onClick={() => setStep('pick')}
              disabled={requestMutation.isPending}
            >
              Back
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              loading={requestMutation.isPending}
            >
              Send request
            </Button>
          </div>
        </form>
      )}

      {step === 'sent' && selectedSlot && (
        <div className="space-y-5 pt-2 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-teal-50 text-teal-700 ring-8 ring-teal-50/50">
            <CalendarCheck className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-semibold text-slate-900">
              Waiting for {firstName} to approve
            </p>
            <p className="text-xs text-slate-500">
              {formatFullDay(selectedSlot.startAt)},{' '}
              {formatTimeRange(selectedSlot.startAt, selectedSlot.endAt)}
            </p>
            <p className="text-xs text-slate-500">
              We&apos;ll email you when they respond.
            </p>
          </div>
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-center">
            <Button variant="ghost" size="sm" onClick={handleClose}>
              Close
            </Button>
            <Link
              to={ROUTES.SESSIONS}
              className={buttonClassName({ variant: 'primary', size: 'sm' })}
            >
              Go to My Sessions
            </Link>
          </div>
        </div>
      )}
    </Modal>
  );
}
