import type { PaginationMeta } from '@/features/mentors/types/mentor.types';

export interface ReviewAuthor {
  id: string;
  name: string;
  avatarUrl: string | null;
}

export interface Review {
  id: string;
  rating: number;
  comment: string | null;
  mentorProfileId: string;
  createdAt: string;
  updatedAt: string;
  reviewer: ReviewAuthor;
}

export interface CreateReviewDto {
  rating: number;
  comment?: string;
}

export interface UpdateReviewDto {
  rating?: number;
  comment?: string | null;
}

export interface ReviewQueryParams {
  page?: number;
  limit?: number;
}

export interface PaginatedReviewsResponse {
  items: Review[];
  meta: PaginationMeta;
}
