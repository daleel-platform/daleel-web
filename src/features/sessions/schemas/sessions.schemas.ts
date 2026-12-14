import { z } from 'zod';

export const sessionDetailsSchema = z.object({
  topic: z
    .string()
    .trim()
    .min(3, 'Topic must be at least 3 characters')
    .max(200, 'Topic cannot exceed 200 characters'),
  notes: z.string().trim().max(1000, 'Notes cannot exceed 1000 characters'),
});

export type SessionDetailsFormData = z.infer<typeof sessionDetailsSchema>;

/** HH:mm on the hour or half hour, the same rule the backend enforces. */
const TIME_PATTERN = /^(([01]\d|2[0-3]):(00|30)|24:00)$/;

function toMinutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
}

export const availabilitySchema = z
  .object({
    timezone: z.string().min(1, 'Choose a timezone'),
    windows: z.array(
      z.object({
        dayOfWeek: z.number().int().min(0).max(6),
        startTime: z.string().regex(TIME_PATTERN),
        endTime: z.string().regex(TIME_PATTERN),
      }),
    ),
  })
  .superRefine((data, ctx) => {
    data.windows.forEach((window, index) => {
      if (toMinutes(window.endTime) <= toMinutes(window.startTime)) {
        ctx.addIssue({
          code: 'custom',
          message: 'End time must be after start time',
          path: ['windows', index, 'endTime'],
        });
        return;
      }
      const overlaps = data.windows.some(
        (other, otherIndex) =>
          otherIndex < index &&
          other.dayOfWeek === window.dayOfWeek &&
          toMinutes(window.startTime) < toMinutes(other.endTime) &&
          toMinutes(other.startTime) < toMinutes(window.endTime),
      );
      if (overlaps) {
        ctx.addIssue({
          code: 'custom',
          message: 'Overlaps another time on this day',
          path: ['windows', index, 'startTime'],
        });
      }
    });
  });

export type AvailabilityFormData = z.infer<typeof availabilitySchema>;
