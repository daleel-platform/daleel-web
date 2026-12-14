import { Link } from 'react-router';
import { Compass } from 'lucide-react';

import { buttonClassName } from '@/components/button-styles';
import { SessionsList } from '@/features/sessions/components/sessions-list';
import { usePageTitle } from '@/hooks/use-page-title';
import { ROUTES } from '@/routes/paths';

export function SessionsPage() {
  usePageTitle('My Sessions');

  return (
    <div className="mx-auto max-w-7xl px-6 py-8 md:py-10 space-y-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-3xl font-extrabold tracking-tight text-slate-900">
            My Mentorship Sessions
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            Respond to requests, join confirmed calls, and look back at past
            sessions.
          </p>
        </div>

        <Link
          to={ROUTES.MENTORS}
          className={buttonClassName({ variant: 'primary', size: 'sm' })}
        >
          <Compass className="h-4 w-4 shrink-0" aria-hidden="true" />
          Book New Session
        </Link>
      </div>

      <SessionsList />
    </div>
  );
}
