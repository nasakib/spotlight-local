import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  getSuggestedConnectionsAction: vi.fn(),
  followAction: vi.fn(),
  getIdToken: vi.fn().mockResolvedValue('mock-token'),
}));

vi.mock('@/app/pulse/actions/connections', () => ({
  getSuggestedConnectionsAction: mocks.getSuggestedConnectionsAction,
  followAction: mocks.followAction,
}));

vi.mock('@/shared/providers/firebase/provider', () => ({
  useUser: () => ({
    user: {
      uid: 'user-1',
      isAnonymous: false,
      getIdToken: mocks.getIdToken,
    },
  }),
}));

vi.mock('@/shared/providers/actor-context', () => ({
  useOptionalActor: () => ({
    activeActor: {
      id: 'user-1',
      type: 'USER',
    },
  }),
}));

vi.mock('@/shared/hooks/use-toast', () => ({
  useToast: () => ({
    toast: vi.fn(),
  }),
}));

vi.mock('@/components/ui/carousel', () => ({
  Carousel: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CarouselContent: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CarouselItem: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  CarouselPrevious: () => null,
  CarouselNext: () => null,
}));

import { ConnectionCarousel } from './connection-carousel';

describe('ConnectionCarousel', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getIdToken.mockResolvedValue('mock-token');
  });

  it('does not load suggestions until the toggle is opened', () => {
    render(<ConnectionCarousel />);

    expect(screen.getByRole('heading', { name: /People you may know/i })).toBeInTheDocument();
    expect(mocks.getSuggestedConnectionsAction).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /Load suggestions/i })).toBeInTheDocument();
  });

  it('loads suggestions on demand and keeps them for subsequent toggles', async () => {
    mocks.getSuggestedConnectionsAction.mockResolvedValue({
      suggestions: [
        {
          id: 'user-2',
          name: 'Alex Parker',
          username: 'alex',
          mutualCount: 3,
        },
      ],
    });

    render(<ConnectionCarousel />);

    fireEvent.click(screen.getByRole('button', { name: /Load suggestions/i }));

    await waitFor(() => {
      expect(mocks.getSuggestedConnectionsAction).toHaveBeenCalledWith('mock-token');
    });

    expect(await screen.findByText('Alex Parker')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Hide suggestions/i }));
    expect(screen.queryByText('Alex Parker')).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Show suggestions/i }));
    expect(await screen.findByText('Alex Parker')).toBeInTheDocument();
    expect(mocks.getSuggestedConnectionsAction).toHaveBeenCalledTimes(1);
  });
});
