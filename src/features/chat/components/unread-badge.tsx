import { Badge } from '@/components/badge';

export function UnreadBadge({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <span aria-label={`${count} unread messages`}>
      <Badge variant="primary" size="sm">
        {count > 99 ? '99+' : count}
      </Badge>
    </span>
  );
}
