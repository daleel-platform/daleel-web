import { useState } from 'react';
import { Pencil, Trash2 } from 'lucide-react';
import { Avatar } from '@/components/avatar';
import { Button } from '@/components/button';
import { StarRating } from '@/features/mentors/components/star-rating';
import { ReviewForm } from '@/features/mentors/components/review-form';
import {
  useDeleteReview,
  useUpdateReview,
} from '@/features/mentors/hooks/use-reviews';
import type { Review } from '@/features/mentors/types/review.types';
import type { ReviewFormValues } from '@/features/mentors/schemas/review.schemas';

interface ReviewCardProps {
  review: Review;
  currentUserId?: string;
}

export function ReviewCard({ review, currentUserId }: ReviewCardProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);

  const updateMutation = useUpdateReview(review.mentorProfileId);

  const deleteMutation = useDeleteReview(review.mentorProfileId);

  const isOwner = currentUserId === review.reviewer.id;

  async function handleUpdate(values: ReviewFormValues): Promise<void> {
    await updateMutation.mutateAsync({
      reviewId: review.id,
      dto: {
        rating: values.rating,
        comment: values.comment || null,
      },
    });

    setIsEditing(false);
  }

  return (
    <article className="space-y-3 border-b border-border py-4 last:border-b-0">
      <div className="flex items-start gap-3">
        <Avatar
          name={review.reviewer.name}
          src={review.reviewer.avatarUrl ?? undefined}
          size="md"
        />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-foreground">
              {review.reviewer.name}
            </h3>

            <span className="text-xs text-muted">
              {new Date(review.createdAt).toLocaleDateString('en-US', {
                year: 'numeric',
                month: 'short',
                day: 'numeric',
              })}
            </span>
          </div>

          <div className="mt-1">
            <StarRating rating={review.rating} />
          </div>
        </div>
      </div>

      {isEditing && isOwner ? (
        <ReviewForm
          initialValues={{
            rating: review.rating,
            comment: review.comment ?? '',
          }}
          isPending={updateMutation.isPending}
          error={updateMutation.error?.message}
          onSubmit={handleUpdate}
          onCancel={() => {
            updateMutation.reset();
            setIsEditing(false);
          }}
        />
      ) : (
        review.comment && (
          <p className="whitespace-pre-wrap wrap-break-word text-sm leading-relaxed text-muted">
            {review.comment}
          </p>
        )
      )}

      {isOwner && !isEditing && !isConfirmingDelete && (
        <div className="flex justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            leftIcon={<Pencil className="h-3.5 w-3.5" />}
            onClick={() => setIsEditing(true)}
          >
            Edit
          </Button>

          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="text-error"
            leftIcon={<Trash2 className="h-3.5 w-3.5" />}
            onClick={() => setIsConfirmingDelete(true)}
          >
            Delete
          </Button>
        </div>
      )}

      {isOwner && isConfirmingDelete && (
        <div className="space-y-3 rounded-xl border border-border p-3">
          <p className="text-sm text-foreground">
            Are you sure you want to delete your review?
          </p>

          {deleteMutation.error && (
            <p role="alert" className="text-xs text-error">
              {deleteMutation.error.message}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={deleteMutation.isPending}
              onClick={() => {
                deleteMutation.reset();
                setIsConfirmingDelete(false);
              }}
            >
              Cancel
            </Button>

            <Button
              type="button"
              variant="danger"
              size="sm"
              loading={deleteMutation.isPending}
              disabled={deleteMutation.isPending}
              onClick={() =>
                deleteMutation.mutate(review.id, {
                  onSuccess: () => setIsConfirmingDelete(false),
                })
              }
            >
              Delete Review
            </Button>
          </div>
        </div>
      )}
    </article>
  );
}
