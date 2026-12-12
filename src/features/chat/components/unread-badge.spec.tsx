import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { UnreadBadge } from '@/features/chat/components/unread-badge';
afterEach(cleanup);
describe('Unread badge', () => {
  it('hides zero counts and exposes the actual count when its display is capped', () => {
    const { rerender, container } = render(<UnreadBadge count={0} />);
    expect(container.textContent).toBe('');
    rerender(<UnreadBadge count={125} />);
    expect(screen.getByLabelText('125 unread messages').textContent).toBe(
      '99+',
    );
  });
});
