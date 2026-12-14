import { z } from 'zod';

export const reviewSchema = z.object({
  rating: z.number().int().min(1, 'Please select a rating').max(5),
  comment: z
    .string()
    .trim()
    .max(1000, 'Review must not exceed 1000 characters'),
});

export type ReviewFormValues = z.infer<typeof reviewSchema>;
