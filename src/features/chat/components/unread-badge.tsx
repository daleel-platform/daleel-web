import { Badge } from '@/components/badge';

interface UnreadBadgeProps {
  count: number;
}

export function UnreadBadge({ count }: UnreadBadgeProps) {
  if (count <= 0) return null;
  return (
    <span aria-label={`${count} unread messages`}>
      <Badge variant="primary" size="sm">
        {count > 99 ? '99+' : count}
      </Badge>
    </span>
  );
}
