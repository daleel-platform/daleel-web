import { useState } from 'react';
import { Star } from 'lucide-react';
import { Card } from '@/components/card';
import { Button } from '@/components/button';
import { ApiError } from '@/api/errors';
import { ReviewCard } from '@/features/mentors/components/review-card';
import { ReviewForm } from '@/features/mentors/components/review-form';
import {
  useCreateReview,
  useMentorReviews,
  useOwnReview,
} from '@/features/mentors/hooks/use-reviews';
import type { ReviewFormValues } from '@/features/mentors/schemas/review.schemas';

interface MentorReviewsProps {
  mentorId: string;
  currentUserId?: string;
  isOwnProfile: boolean;
  averageRating?: number | null;
  reviewCount?: number;
}

export function MentorReviews({
  mentorId,
  currentUserId,
  isOwnProfile,
  averageRating,
  reviewCount,
}: MentorReviewsProps) {
  const [page, setPage] = useState(1);

  const { data, isPending, isError, error, refetch } = useMentorReviews(
    mentorId,
    {
      page,
      limit: 10,
    },
  );

  const createMutation = useCreateReview(mentorId);
  const ownReviewQuery = useOwnReview(mentorId, currentUserId);
  const reviews = data?.items ?? [];
  const meta = data?.meta;

  const hasOwnReview = ownReviewQuery.data != null;

  const canWriteReview =
    Boolean(currentUserId) &&
    !isOwnProfile &&
    ownReviewQuery.isSuccess &&
    !hasOwnReview;

  const alreadyReviewed =
    createMutation.error instanceof ApiError &&
    createMutation.error.statusCode === 409;

  async function handleCreate(values: ReviewFormValues): Promise<void> {
    await createMutation.mutateAsync({
      rating: values.rating,
      comment: values.comment || undefined,
    });

    setPage(1);
  }

  return (
    <Card className="space-y-5 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold text-foreground">
          Ratings &amp; Reviews
        </h2>

        {averageRating != null && (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-900">
            <Star
              className="h-4 w-4 fill-amber-400 text-amber-500"
              aria-hidden="true"
            />
            {averageRating.toFixed(1)} ({reviewCount ?? 0} reviews)
          </span>
        )}
      </div>

      {isPending ? (
        <p role="status" className="text-sm text-muted">
          Loading reviews...
        </p>
      ) : isError ? (
        <div className="space-y-3">
          <p role="alert" className="text-sm text-error">
            {error?.message || 'Unable to load reviews.'}
          </p>

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => refetch()}
          >
            Retry
          </Button>
        </div>
      ) : (
        <>
          {currentUserId && !isOwnProfile && ownReviewQuery.isPending && (
            <p role="status" className="text-sm text-muted">
              Checking review eligibility...
            </p>
          )}

          {currentUserId && !isOwnProfile && ownReviewQuery.isError && (
            <div className="space-y-2">
              <p role="alert" className="text-sm text-error">
                Unable to check your review status.
              </p>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => ownReviewQuery.refetch()}
              >
                Retry
              </Button>
            </div>
          )}
          {canWriteReview && (
            <div className="space-y-4 rounded-xl border border-border bg-background p-4">
              <h3 className="text-sm font-bold text-foreground">
                Write a review
              </h3>

              <ReviewForm
                isPending={createMutation.isPending}
                error={
                  alreadyReviewed
                    ? 'You have already reviewed this mentor. Find your review below or on another page to edit it.'
                    : createMutation.error?.message
                }
                onSubmit={handleCreate}
              />
            </div>
          )}

          {hasOwnReview && (
            <p className="text-xs text-muted">
              You have already reviewed this mentor.
            </p>
          )}

          {reviews.length === 0 ? (
            <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border py-8 text-center">
              <Star className="h-8 w-8 text-muted" aria-hidden="true" />

              <p className="text-sm font-semibold text-foreground">
                {meta?.totalItems === 0
                  ? 'No reviews yet'
                  : 'No reviews on this page'}
              </p>

              {meta?.totalItems === 0 && (
                <p className="text-xs text-muted">
                  Reviews will appear here once submitted.
                </p>
              )}
            </div>
          ) : (
            <div>
              {reviews.map((review) => (
                <ReviewCard
                  key={review.id}
                  review={review}
                  currentUserId={currentUserId}
                />
              ))}
            </div>
          )}

          {meta && (meta.totalPages > 1 || page > 1) && (
            <div className="flex items-center justify-between gap-3 border-t border-border pt-4">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((previous) => previous - 1)}
              >
                Previous
              </Button>

              <span className="text-xs text-muted">
                Page {page} of {Math.max(meta.totalPages, 1)}
              </span>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!meta.hasNextPage}
                onClick={() => setPage((previous) => previous + 1)}
              >
                Next
              </Button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}
