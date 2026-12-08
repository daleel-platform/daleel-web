import type { MentorQueryParams } from '@/features/mentors/types/mentor.types';
import type { ReviewQueryParams } from '@/features/mentors/types/review.types';

export const mentorQueryKeys = {
  all: ['mentors'] as const,
  lists: () => [...mentorQueryKeys.all, 'list'] as const,
  list: (params?: MentorQueryParams) =>
    [...mentorQueryKeys.all, 'list', params ?? {}] as const,
  detail: (id: string) => [...mentorQueryKeys.all, 'detail', id] as const,
  recommendations: (limit?: number) =>
    limit === undefined
      ? ([...mentorQueryKeys.all, 'recommendations'] as const)
      : ([...mentorQueryKeys.all, 'recommendations', limit] as const),
  reviews: (mentorId: string) =>
    [...mentorQueryKeys.all, 'reviews', mentorId] as const,
  reviewList: (mentorId: string, params?: ReviewQueryParams) =>
    [...mentorQueryKeys.reviews(mentorId), params ?? {}] as const,
  ownReview: (mentorId: string, userId?: string) =>
    [...mentorQueryKeys.reviews(mentorId), 'me', userId] as const,
};
