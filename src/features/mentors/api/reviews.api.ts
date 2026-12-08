import { apiClient } from '@/api/client';
import type {
  CreateReviewDto,
  PaginatedReviewsResponse,
  Review,
  ReviewQueryParams,
  UpdateReviewDto,
} from '@/features/mentors/types/review.types';

export async function getMentorReviews(
  mentorId: string,
  params: ReviewQueryParams = {},
): Promise<PaginatedReviewsResponse> {
  return apiClient.get<PaginatedReviewsResponse>(
    `mentors/${mentorId}/reviews`,
    {
      params: {
        page: params.page,
        limit: params.limit,
      },
    },
  );
}

export async function createReview(
  mentorId: string,
  dto: CreateReviewDto,
): Promise<Review> {
  return apiClient.post<Review>(`mentors/${mentorId}/reviews`, dto);
}

export async function updateReview(
  reviewId: string,
  dto: UpdateReviewDto,
): Promise<Review> {
  return apiClient.patch<Review>(`reviews/${reviewId}`, dto);
}

export async function deleteReview(reviewId: string): Promise<void> {
  await apiClient.delete<void>(`reviews/${reviewId}`);
}

export async function getOwnReview(mentorId: string): Promise<Review | null> {
  return apiClient.get<Review | null>(`mentors/${mentorId}/reviews/me`);
}
