import { useState } from 'react';
import { Compass, Heart } from 'lucide-react';
import { MentorFilters } from '@/features/mentors/components/mentor-filters';
import { MentorGrid } from '@/features/mentors/components/mentor-grid';
import { MentorPagination } from '@/features/mentors/components/mentor-pagination';
import { RecommendedMentorsSection } from '@/features/mentors/components/recommended-mentors-section';
import {
  useFavoriteMentorIds,
  useFavoriteMentors,
} from '@/features/mentors/hooks/use-favorite-mentors';
import { useMentors } from '@/features/mentors/hooks/use-mentors';
import { useDebounce } from '@/hooks/use-debounce';
import { usePageTitle } from '@/hooks/use-page-title';

type MentorsTab = 'all' | 'favorites';

export function MentorsPage() {
  usePageTitle('Find Mentors');
  const [activeTab, setActiveTab] = useState<MentorsTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedSkills, setSelectedSkills] = useState<string[]>([]);
  const [minExperience, setMinExperience] = useState<number | undefined>(
    undefined,
  );
  const [currentPage, setCurrentPage] = useState(1);
  const [favoritesPage, setFavoritesPage] = useState(1);

  const debouncedSearch = useDebounce(searchQuery, 300);

  const { data: favoriteIds } = useFavoriteMentorIds();
  const favoritesCount = favoriteIds?.size ?? 0;

  const {
    data: mentorsData,
    isLoading: isAllLoading,
    isError: isAllError,
    error: allError,
    refetch: refetchAll,
  } = useMentors(
    {
      page: currentPage,
      limit: 9,
      search: debouncedSearch.trim() || undefined,
      skills: selectedSkills.length > 0 ? selectedSkills : undefined,
      minExperience,
    },
    { enabled: activeTab === 'all' },
  );

  const {
    data: favoritesData,
    isLoading: isFavoritesLoading,
    isError: isFavoritesError,
    error: favoritesError,
    refetch: refetchFavorites,
  } = useFavoriteMentors(
    {
      page: favoritesPage,
      limit: 9,
      search: debouncedSearch.trim() || undefined,
      skills: selectedSkills.length > 0 ? selectedSkills : undefined,
      minExperience,
    },
    { enabled: activeTab === 'favorites' },
  );

  const isFavoritesTab = activeTab === 'favorites';

  const mentorsList = isFavoritesTab
    ? (favoritesData?.items ?? [])
    : (mentorsData?.items ?? []);
  const meta = isFavoritesTab ? favoritesData?.meta : mentorsData?.meta;
  const isLoading = isFavoritesTab ? isFavoritesLoading : isAllLoading;
  const isError = isFavoritesTab ? isFavoritesError : isAllError;
  const error = isFavoritesTab ? favoritesError : allError;
  const totalCount = meta?.totalItems ?? mentorsList.length;

  const hasActiveFilters = Boolean(
    searchQuery.trim() ||
    selectedSkills.length > 0 ||
    minExperience !== undefined,
  );

  const toggleSkill = (skill: string) => {
    setSelectedSkills((prev) =>
      prev.some((s) => s.toLowerCase() === skill.toLowerCase())
        ? prev.filter((s) => s.toLowerCase() !== skill.toLowerCase())
        : [...prev, skill],
    );
    setCurrentPage(1);
    setFavoritesPage(1);
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedSkills([]);
    setMinExperience(undefined);
    setCurrentPage(1);
    setFavoritesPage(1);
  };

  return (
    <div className="mx-auto max-w-7xl px-6 py-8 md:py-10 space-y-8">
      {/* Page Title & Tabs */}
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">
            Discover Mentors
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-500">
            Connect 1-on-1 with industry practitioners who have walked the path.
            Filter by skill, headline, or experience to find the ideal guide for
            your next step.
          </p>
        </div>

        {/* View Tabs: All Mentors vs Favorite Mentors */}
        <div
          role="tablist"
          aria-label="Mentor views"
          className="inline-flex shrink-0 self-start rounded-xl border border-slate-200/90 bg-slate-100/80 p-1 sm:self-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={!isFavoritesTab}
            onClick={() => setActiveTab('all')}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
              !isFavoritesTab
                ? 'bg-white text-teal-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            <span>All Mentors</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={isFavoritesTab}
            onClick={() => {
              setActiveTab('favorites');
              setFavoritesPage(1);
            }}
            className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
              isFavoritesTab
                ? 'bg-white text-teal-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Heart
              className={`h-3.5 w-3.5 ${
                isFavoritesTab ? 'fill-rose-500 text-rose-500' : ''
              }`}
              aria-hidden="true"
            />
            <span>Favorite Mentors</span>
            {favoritesCount > 0 && (
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                  isFavoritesTab
                    ? 'bg-teal-50 text-teal-700'
                    : 'bg-slate-200/80 text-slate-700'
                }`}
              >
                {favoritesCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Search & Filter Bar (works on both All Mentors & Favorite Mentors) */}
      <MentorFilters
        searchQuery={searchQuery}
        onSearchChange={(val) => {
          setSearchQuery(val);
          setCurrentPage(1);
          setFavoritesPage(1);
        }}
        selectedSkills={selectedSkills}
        onToggleSkill={toggleSkill}
        minExperience={minExperience}
        onMinExperienceChange={(val) => {
          setMinExperience(val);
          setCurrentPage(1);
          setFavoritesPage(1);
        }}
        onResetAll={handleResetFilters}
      />

      {/* AI Recommended Row (All Mentors tab only, hidden while filtering) */}
      {!isFavoritesTab && !hasActiveFilters && <RecommendedMentorsSection />}

      {/* Mentors Grid */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-bold tracking-tight text-slate-900">
            {isFavoritesTab
              ? hasActiveFilters
                ? 'Matching Favorite Mentors'
                : 'Your Favorite Mentors'
              : hasActiveFilters
                ? 'Matching Mentors'
                : 'All Mentors'}
          </h2>

          {!isLoading && (
            <span className="text-xs font-medium text-slate-500">
              Showing <strong className="text-slate-800">{totalCount}</strong>{' '}
              {totalCount === 1 ? 'mentor' : 'mentors'}
            </span>
          )}
        </div>

        <MentorGrid
          mentors={mentorsList}
          isLoading={isLoading}
          isError={isError}
          errorMessage={error?.message}
          onRetry={() => {
            if (isFavoritesTab) {
              void refetchFavorites();
            } else {
              void refetchAll();
            }
          }}
          onResetFilters={
            isFavoritesTab && !hasActiveFilters
              ? () => setActiveTab('all')
              : handleResetFilters
          }
          emptyTitle={
            isFavoritesTab
              ? hasActiveFilters
                ? 'No matching favorite mentors'
                : 'No favorite mentors yet'
              : undefined
          }
          emptyDescription={
            isFavoritesTab
              ? hasActiveFilters
                ? 'None of your favorite mentors match these filters. Try adjusting your search, skills, or experience level.'
                : 'Save mentors you want to revisit by clicking the heart icon on any mentor card.'
              : undefined
          }
          emptyActionLabel={
            isFavoritesTab && !hasActiveFilters
              ? 'Browse All Mentors'
              : undefined
          }
          emptyIcon={
            isFavoritesTab && !hasActiveFilters ? (
              <Heart className="h-6 w-6 text-rose-400" />
            ) : undefined
          }
        />
      </section>

      {/* Pagination */}
      <MentorPagination
        meta={meta}
        onPageChange={isFavoritesTab ? setFavoritesPage : setCurrentPage}
      />
    </div>
  );
}

export default MentorsPage;
