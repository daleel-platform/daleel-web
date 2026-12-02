import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { ArrowLeft } from 'lucide-react';

import { buttonClassName } from '@/components/button-styles';
import { DaleelLogo } from '@/components/logo';
import { ROUTES } from '@/routes/paths';

export interface MeetingStageShellProps {
  showBackLink?: boolean;
  children: ReactNode;
}

export function MeetingStageShell({
  showBackLink = false,
  children,
}: MeetingStageShellProps) {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="border-b border-border bg-surface/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-3.5">
          <Link to={ROUTES.MEETINGS} aria-label="Daleel Meetings">
            <DaleelLogo size="md" />
          </Link>
          {showBackLink && (
            <Link
              to={ROUTES.MEETINGS}
              className={buttonClassName({ variant: 'ghost', size: 'sm' })}
            >
              <ArrowLeft className="h-4 w-4 shrink-0" />
              <span>Back to Meetings</span>
            </Link>
          )}
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center p-6">
        {children}
      </main>
    </div>
  );
}
