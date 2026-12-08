import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type {
  QueryClient,
  UseMutationResult,
  UseQueryResult,
} from '@tanstack/react-query';

import {
  createReview,
  deleteReview,
  getMentorReviews,
  getOwnReview,
  updateReview,
} from '@/features/mentors/api/reviews.api';

import { mentorQueryKeys } from '@/features/mentors/hooks/query-keys';

import type {
  CreateReviewDto,
  PaginatedReviewsResponse,
  Review,
  ReviewQueryParams,
  UpdateReviewDto,
} from '@/features/mentors/types/review.types';

interface UpdateReviewVariables {
  reviewId: string;
  dto: UpdateReviewDto;
}

async function invalidateReviewQueries(
  queryClient: QueryClient,
  mentorId: string,
): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({
      queryKey: mentorQueryKeys.reviews(mentorId),
    }),
    queryClient.invalidateQueries({
      queryKey: mentorQueryKeys.detail(mentorId),
    }),
    queryClient.invalidateQueries({
      queryKey: mentorQueryKeys.lists(),
    }),
    queryClient.invalidateQueries({
      queryKey: mentorQueryKeys.recommendations(),
    }),
  ]);
}

export function useMentorReviews(
  mentorId: string,
  params: ReviewQueryParams = {},
): UseQueryResult<PaginatedReviewsResponse, Error> {
  return useQuery<PaginatedReviewsResponse, Error>({
    queryKey: mentorQueryKeys.reviewList(mentorId, params),
    queryFn: () => getMentorReviews(mentorId, params),
    enabled: Boolean(mentorId),
  });
}

export function useOwnReview(
  mentorId: string,
  userId?: string,
): UseQueryResult<Review | null, Error> {
  return useQuery<Review | null, Error>({
    queryKey: mentorQueryKeys.ownReview(mentorId, userId),
    queryFn: () => getOwnReview(mentorId),
    enabled: Boolean(mentorId && userId),
  });
}

export function useCreateReview(
  mentorId: string,
): UseMutationResult<Review, Error, CreateReviewDto> {
  const queryClient = useQueryClient();

  return useMutation<Review, Error, CreateReviewDto>({
    mutationFn: (dto) => createReview(mentorId, dto),
    onSuccess: () => invalidateReviewQueries(queryClient, mentorId),
  });
}

export function useUpdateReview(
  mentorId: string,
): UseMutationResult<Review, Error, UpdateReviewVariables> {
  const queryClient = useQueryClient();

  return useMutation<Review, Error, UpdateReviewVariables>({
    mutationFn: ({ reviewId, dto }) => updateReview(reviewId, dto),
    onSuccess: () => invalidateReviewQueries(queryClient, mentorId),
  });
}

export function useDeleteReview(
  mentorId: string,
): UseMutationResult<void, Error, string> {
  const queryClient = useQueryClient();

  return useMutation<void, Error, string>({
    mutationFn: (reviewId) => deleteReview(reviewId),
    onSuccess: () => invalidateReviewQueries(queryClient, mentorId),
  });
}
