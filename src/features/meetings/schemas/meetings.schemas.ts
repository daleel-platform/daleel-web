import { z } from 'zod';

export const createMeetingSchema = z
  .object({
    participantId: z
      .string()
      .trim()
      .min(1, 'Participant UUID is required')
      .uuid('Please enter a valid user UUID'),
    scheduledStartAt: z.string().optional(),
    scheduledEndAt: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    const startRaw = data.scheduledStartAt?.trim() ?? '';
    const endRaw = data.scheduledEndAt?.trim() ?? '';
    const hasStart = startRaw.length > 0;
    const hasEnd = endRaw.length > 0;

    if (hasStart !== hasEnd) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Both start and end times are required when scheduling',
        path: [hasStart ? 'scheduledEndAt' : 'scheduledStartAt'],
      });
      return;
    }

    if (hasStart && hasEnd) {
      const startDate = new Date(startRaw);
      const endDate = new Date(endRaw);

      if (Number.isNaN(startDate.getTime())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Please enter a valid start date and time',
          path: ['scheduledStartAt'],
        });
        return;
      }

      if (Number.isNaN(endDate.getTime())) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Please enter a valid end date and time',
          path: ['scheduledEndAt'],
        });
        return;
      }

      if (endDate.getTime() <= startDate.getTime()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'End time must be after start time',
          path: ['scheduledEndAt'],
        });
      }
    }
  });

export type CreateMeetingFormData = z.infer<typeof createMeetingSchema>;
