import { useState } from 'react';
import { AlertCircle, CalendarX, RefreshCw } from 'lucide-react';

import { Button } from '@/components/button';
import { Card } from '@/components/card';
import { useCurrentUser } from '@/features/auth/hooks/use-current-user';
import { cn } from '@/utils/cn';
import { useSessions } from '../hooks/use-sessions';
import { getSessionTab, type SessionTab } from '../utils/session-format';
import { SessionCard } from './session-card';

const TABS: { id: SessionTab; label: string; empty: string }[] = [
  {
    id: 'upcoming',
    label: 'Upcoming',
    empty: 'No confirmed sessions yet.',
  },
  {
    id: 'pending',
    label: 'Pending',
    empty: 'No requests waiting for a response.',
  },
  {
    id: 'past',
    label: 'Past',
    empty: 'Completed, declined and cancelled sessions will show up here.',
  },
];

export function SessionsList() {
  const { data: user } = useCurrentUser();
  const {
    data: sessions,
    isLoading,
    isError,
    error,
    refetch,
    isFetching,
  } = useSessions();
  const [activeTab, setActiveTab] = useState<SessionTab>('upcoming');

  if (isLoading || !user) {
    return (
      <div className="flex min-h-[30vh] items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-teal-600 border-t-transparent" />
      </div>
    );
  }

  if (isError || !sessions) {
    return (
      <Card className="mx-auto max-w-md p-6 text-center space-y-4">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-red-50 text-red-600 ring-8 ring-red-50/50">
          <AlertCircle className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="text-sm text-slate-600">
          {error?.message || 'Could not load your sessions.'}
        </p>
        <Button
          variant="primary"
          size="sm"
          loading={isFetching}
          leftIcon={<RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />}
          onClick={() => void refetch()}
        >
          Retry
        </Button>
      </Card>
    );
  }

  const byTab = (tab: SessionTab) =>
    sessions.filter((session) => getSessionTab(session.status) === tab);
  // Past sessions read best newest first; the API returns earliest first.
  const visible =
    activeTab === 'past' ? byTab('past').reverse() : byTab(activeTab);
  const emptyText = TABS.find((tab) => tab.id === activeTab)?.empty;

  return (
    <div className="space-y-6">
      <div
        role="tablist"
        aria-label="Session status"
        className="flex items-center gap-4 overflow-x-auto border-b border-slate-200"
      >
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={activeTab === tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={cn(
              'shrink-0 border-b-2 pb-3 text-sm font-semibold transition-all cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700',
              activeTab === tab.id
                ? 'border-teal-700 text-teal-800'
                : 'border-transparent text-slate-500 hover:text-slate-800',
            )}
          >
            {tab.label} ({byTab(tab.id).length})
          </button>
        ))}
      </div>

      {visible.length === 0 ? (
        <Card className="p-10 text-center">
          <CalendarX
            className="mx-auto h-8 w-8 text-slate-300"
            aria-hidden="true"
          />
          <p className="mt-3 text-sm text-slate-500">{emptyText}</p>
        </Card>
      ) : (
        <div role="tabpanel" className="space-y-4">
          {visible.map((session) => (
            <SessionCard
              key={session.id}
              session={session}
              currentUserId={user.id}
            />
          ))}
        </div>
      )}
    </div>
  );
}
