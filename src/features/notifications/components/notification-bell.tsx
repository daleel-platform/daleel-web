import { useEffect, useId, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/button';
import { Badge } from '@/components/badge';
import {
  useNotifications,
  useNotificationUnreadCount,
  useNotificationActions,
} from '@/features/notifications/hooks/use-notifications';
import type { Notification } from '@/features/notifications/types/notification.types';
import { cn } from '@/utils/cn';

export function NotificationBell() {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const navigate = useNavigate();
  const count = useNotificationUnreadCount();
  const list = useNotifications(open);
  const { read, readAll } = useNotificationActions();
  const pending = read.isPending || readAll.isPending;
  const unread = count.data?.unreadCount ?? 0;
  const items = [
    ...new Map(
      list.data?.pages
        .flatMap((page) => page.items)
        .map((item) => [item.id, item]) ?? [],
    ).values(),
  ];

  useEffect(() => {
    if (!open) return;
    panel.current?.focus();
    const close = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [open]);

  const activate = async (item: Notification) => {
    try {
      if (!item.readAt) await read.mutateAsync(item.id);
      if (
        item.link &&
        item.link.startsWith('/') &&
        !item.link.startsWith('//') &&
        !item.link.includes('\\') &&
        !item.link
          .split('')
          .some(
            (character) =>
              character.charCodeAt(0) <= 32 || character.charCodeAt(0) === 127,
          )
      ) {
        navigate(item.link);
        setOpen(false);
      }
    } catch {
      /* Mutation error is displayed below; retain the unread state. */
    }
  };

  return (
    <div
      ref={root}
      className="relative"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          event.stopPropagation();
          setOpen(false);
          root.current?.querySelector('button')?.focus();
        }
      }}
    >
      <Button
        variant="ghost"
        size="sm"
        aria-label={`Notifications${unread ? `, ${unread} unread` : ''}`}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        <span className="flex items-center gap-1">
          <Bell className="h-5 w-5" aria-hidden="true" />
          {unread > 0 && (
            <Badge variant="primary" size="sm">
              {unread > 99 ? '99+' : unread}
            </Badge>
          )}
        </span>
      </Button>
      {open && (
        <div
          id={id}
          ref={panel}
          tabIndex={-1}
          role="region"
          aria-label="Notifications"
          className="fixed left-3 right-3 top-20 z-50 rounded-2xl border border-border bg-surface shadow-xl sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-3 sm:w-96"
        >
          <div className="flex items-center justify-between border-b border-border p-4">
            <h2 className="font-semibold text-foreground">Notifications</h2>
            <Button
              variant="ghost"
              size="xs"
              disabled={pending || unread === 0}
              onClick={() => readAll.mutate()}
            >
              Mark all as read
            </Button>
          </div>
          {(read.isError || readAll.isError) && (
            <p role="alert" className="px-4 py-2 text-sm text-error">
              Could not mark notifications as read. Please try again.
            </p>
          )}
          {count.isError && (
            <div role="alert" className="p-3 text-sm text-error">
              Could not load unread count.{' '}
              <Button
                variant="ghost"
                size="xs"
                onClick={() => void count.refetch()}
              >
                Retry count
              </Button>
            </div>
          )}
          <div className="max-h-[60vh] overflow-y-auto">
            {list.isPending && (
              <p role="status" className="p-6 text-muted">
                Loading notifications…
              </p>
            )}
            {list.isError && (
              <div role="alert" className="p-4 text-error">
                Could not load notifications.{' '}
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => void list.refetch()}
                >
                  Retry
                </Button>
              </div>
            )}
            {!list.isPending && !list.isError && items.length === 0 && (
              <p className="p-6 text-center text-muted">
                You’re all caught up.
              </p>
            )}
            <ul>
              {items.map((item) => (
                <li
                  key={item.id}
                  className="border-b border-border last:border-0"
                >
                  <Button
                    variant="ghost"
                    disabled={pending}
                    onClick={() => void activate(item)}
                    className={cn(
                      'h-auto w-full justify-start rounded-none px-4 py-3 text-left whitespace-normal',
                      !item.readAt && 'bg-teal-50',
                    )}
                  >
                    <span className="block">
                      <span className="block font-semibold text-foreground">
                        {!item.readAt && (
                          <span
                            className="mr-2 inline-block h-2 w-2 rounded-full bg-primary"
                            aria-label="Unread"
                          />
                        )}
                        {item.title}
                      </span>
                      <span className="mt-1 block text-sm font-normal text-muted">
                        {item.body}
                      </span>
                      <time
                        dateTime={item.createdAt}
                        className="mt-2 block text-xs font-normal text-muted"
                      >
                        {new Date(item.createdAt).toLocaleString()}
                      </time>
                    </span>
                  </Button>
                </li>
              ))}
            </ul>
            {list.hasNextPage && (
              <div className="p-3 text-center">
                <Button
                  variant="ghost"
                  size="sm"
                  loading={list.isFetchingNextPage}
                  disabled={list.isFetching}
                  onClick={() => void list.fetchNextPage()}
                >
                  Load older notifications
                </Button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
