import { Controller, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Button } from '@/components/button';
import { StarRating } from '@/features/mentors/components/star-rating';
import {
  reviewSchema,
  type ReviewFormValues,
} from '@/features/mentors/schemas/review.schemas';

interface ReviewFormProps {
  initialValues?: ReviewFormValues;
  isPending: boolean;
  error?: string;
  onSubmit: (values: ReviewFormValues) => Promise<void>;
  onCancel?: () => void;
}

export function ReviewForm({
  initialValues,
  isPending,
  error,
  onSubmit,
  onCancel,
}: ReviewFormProps) {
  const {
    control,
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ReviewFormValues>({
    resolver: zodResolver(reviewSchema),
    mode: 'onTouched',
    defaultValues: initialValues ?? {
      rating: 0,
      comment: '',
    },
  });

  async function submit(values: ReviewFormValues): Promise<void> {
    try {
      await onSubmit(values);

      if (!initialValues) {
        reset();
      }
    } catch {
      // Mutation errors are displayed below.
    }
  }

  return (
    <form onSubmit={handleSubmit(submit)} className="space-y-4">
      <div>
        <p className="mb-2 text-sm font-semibold text-foreground">
          Your rating
        </p>

        <Controller
          name="rating"
          control={control}
          render={({ field }) => (
            <StarRating
              rating={field.value}
              onChange={field.onChange}
              disabled={isPending}
            />
          )}
        />

        {errors.rating && (
          <p role="alert" className="mt-1 text-xs text-error">
            {errors.rating.message}
          </p>
        )}
      </div>

      <div>
        <label
          htmlFor="review-comment"
          className="mb-2 block text-sm font-semibold text-foreground"
        >
          Your review (optional)
        </label>

        <textarea
          id="review-comment"
          {...register('comment')}
          disabled={isPending}
          rows={4}
          maxLength={1000}
          placeholder="Share your experience with this mentor..."
          className="w-full resize-y rounded-xl border border-border bg-surface p-3 text-sm text-foreground placeholder:text-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 disabled:opacity-50"
        />
        {errors.comment && (
          <p role="alert" className="mt-1 text-xs text-error">
            {errors.comment.message}
          </p>
        )}
      </div>

      {error && (
        <p role="alert" className="text-sm text-error">
          {error}
        </p>
      )}

      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button
            type="button"
            variant="outline"
            disabled={isPending}
            onClick={onCancel}
          >
            Cancel
          </Button>
        )}

        <Button
          type="submit"
          variant="primary"
          loading={isPending}
          disabled={isPending}
        >
          {initialValues ? 'Save Changes' : 'Submit Review'}
        </Button>
      </div>
    </form>
  );
}
