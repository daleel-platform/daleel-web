import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  addFavoriteMentor,
  getFavoriteMentorIds,
  getFavoriteMentors,
  removeFavoriteMentor,
} from '../api/mentors.api';
import { mentorQueryKeys } from './query-keys';
import type {
  FavoriteMentorIdsResponse,
  FavoriteMentorStatusResponse,
  MentorQueryParams,
  PaginatedMentorsResponse,
} from '../types/mentor.types';

export function useFavoriteMentorIds() {
  return useQuery<FavoriteMentorIdsResponse, Error, Set<string>>({
    queryKey: mentorQueryKeys.favoriteIds(),
    queryFn: getFavoriteMentorIds,
    select: (data) => new Set(data.mentorIds),
    staleTime: 60 * 1000,
  });
}

export interface UseFavoriteMentorsOptions {
  enabled?: boolean;
}

export function useFavoriteMentors(
  params: MentorQueryParams = {},
  options?: UseFavoriteMentorsOptions,
) {
  return useQuery<PaginatedMentorsResponse, Error>({
    queryKey: mentorQueryKeys.favoritesList(params),
    queryFn: () => getFavoriteMentors(params),
    placeholderData: keepPreviousData,
    enabled: options?.enabled ?? true,
    staleTime: 60 * 1000,
  });
}

interface ToggleFavoriteVariables {
  mentorId: string;
  isCurrentlyFavorited: boolean;
}

interface ToggleFavoriteContext {
  previousIds?: FavoriteMentorIdsResponse;
}

export function useToggleFavoriteMentor() {
  const queryClient = useQueryClient();

  return useMutation<
    FavoriteMentorStatusResponse,
    Error,
    ToggleFavoriteVariables,
    ToggleFavoriteContext
  >({
    mutationFn: ({ mentorId, isCurrentlyFavorited }) =>
      isCurrentlyFavorited
        ? removeFavoriteMentor(mentorId)
        : addFavoriteMentor(mentorId),
    onMutate: async ({ mentorId, isCurrentlyFavorited }) => {
      await queryClient.cancelQueries({
        queryKey: mentorQueryKeys.favoriteIds(),
      });

      const previousIds = queryClient.getQueryData<FavoriteMentorIdsResponse>(
        mentorQueryKeys.favoriteIds(),
      );

      queryClient.setQueryData<FavoriteMentorIdsResponse>(
        mentorQueryKeys.favoriteIds(),
        (old) => {
          const current = old?.mentorIds ?? [];
          if (isCurrentlyFavorited) {
            return { mentorIds: current.filter((id) => id !== mentorId) };
          }
          return {
            mentorIds: current.includes(mentorId)
              ? current
              : [mentorId, ...current],
          };
        },
      );

      return { previousIds };
    },
    onError: (_err, _vars, context) => {
      if (context?.previousIds) {
        queryClient.setQueryData(
          mentorQueryKeys.favoriteIds(),
          context.previousIds,
        );
      }
    },
    onSettled: () => {
      void queryClient.invalidateQueries({
        queryKey: mentorQueryKeys.favorites(),
      });
    },
  });
}
