import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { ResultCard } from '@/features/search/components/result-card';
import { useUser } from '@/shared/providers/firebase/provider';
import { saveSpotAction } from '@/app/saved/actions';
import { Establishment } from '@/lib/types';
import { vi } from 'vitest';
import { User } from 'firebase/auth';

// Mock dependencies
vi.mock('@/shared/providers/firebase/provider', () => ({
  useUser: vi.fn(),
}));

vi.mock('@/app/saved/actions', () => ({
  saveSpotAction: vi.fn(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: vi.fn(),
    refresh: vi.fn(),
  }),
}));

const mockUser = {
  uid: 'test-user-id',
  isAnonymous: false,
  getIdToken: vi.fn().mockResolvedValue('mock-id-token'),
} as unknown as User;

describe('ResultCard', () => {
  const mockResult: Establishment = {
    name: 'Test Spot',
    description: 'A great test spot.',
    rating: 4.5,
    address: '123 Test St, Test City, TS 12345',
    distance: 1.2,
    location: { latitude: 33.749, longitude: -84.388 },
    placeId: 'ChIJtest',
    userRatingsTotal: 100,
    priceLevel: 2,
    promotions: '20% off all drinks',
    endOfDayDeals: 'Half price pastries after 5pm',
    adTier: 'premium',
    isOpenNow: true,
    openingHoursText: 'Open 24/7',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(useUser).mockReturnValue({ user: mockUser, loading: false, error: null });
    vi.mocked(saveSpotAction).mockResolvedValue({ success: true });
    global.fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ recommendations: [] }),
    });
  });

  it('renders the establishment details correctly', () => {
    render(<ResultCard result={mockResult} />);
    
    expect(screen.getByText('Test Spot')).toBeInTheDocument();
    expect(screen.getByText('123 Test St, Test City, TS 12345')).toBeInTheDocument();
    expect(screen.getByText('4.5')).toBeInTheDocument();
    expect(screen.getByText(/100 Reviews/i)).toBeInTheDocument();
  });

  it('renders promotions and end of day deals', () => {
    render(<ResultCard result={mockResult} />);
    
    expect(screen.getByText('Deals')).toBeInTheDocument();
    expect(screen.getByText('20% off all drinks')).toBeInTheDocument();

    expect(screen.getByText('End of Day Deals')).toBeInTheDocument();
    expect(screen.getByText('Half price pastries after 5pm')).toBeInTheDocument();
  });

  it('calls saveSpotAction with the correct data including business features', async () => {
    render(<ResultCard result={mockResult} />);
    
    // Find the save button (Heart icon button)
    // Since there are tooltips and other things, we can find it by its role or closest match
    // Heart is rendered inside a button. We can find the button by clicking it.
    const saveButton = screen.getAllByRole('button').find(button => button.innerHTML.includes('lucide-heart'));
    
    if (!saveButton) {
      throw new Error('Save button not found');
    }
    
    fireEvent.click(saveButton);

    await waitFor(() => {
      expect(saveSpotAction).toHaveBeenCalledWith('mock-id-token', mockUser.uid, expect.objectContaining({
        name: 'Test Spot',
        endOfDayDeals: 'Half price pastries after 5pm',
        adTier: 'premium',
        isOpenNow: true,
        openingHoursText: 'Open 24/7',
        promotions: '20% off all drinks',
      }));
    });
  });
});

