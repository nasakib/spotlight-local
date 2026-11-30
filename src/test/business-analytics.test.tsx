import { render, screen, waitFor } from '@testing-library/react';
import BusinessAnalyticsPage from '../app/business/analytics/page';
import { vi, Mock } from 'vitest';
import { useAsyncFlow } from '@/shared/hooks/use-async-flow';


vi.mock('@/shared/hooks/use-async-flow');

describe('BusinessAnalyticsPage', () => {
  it('renders the business analytics page heading', async () => {
    (useAsyncFlow as Mock).mockReturnValue({
      run: vi.fn().mockResolvedValue({
        analyticsData: { summary: { totalImpressions: 100, totalClicks: 10 } },
        businessName: 'Test Business',
      }),
      isLoading: false,
    });

    render(<BusinessAnalyticsPage />);
    await waitFor(() => {
      expect(screen.getByText(/Promotions Analytics/i)).toBeInTheDocument();
    });
  });
});

