import { render, screen, waitFor } from '@testing-library/react';

import LandingPage from '../app/page';
import SearchPage from '../app/search/page';
import SavedSpotsPage from '../app/saved/page';
import GroupPlannerPage from '../app/group-planner/page';
import ConditionalPlannerPage from '../app/conditional-planner/page';
import PlannerPage from '../app/planner/page';
import ForBusinessesPage from '../app/for-businesses/page';
import PrivacyPolicyPage from '../app/privacy/page';
import FeaturesPage from '../app/features/page';
import LocalityPage from '../app/locality/page';
import PulsePage from '../app/pulse/page';
import AiConciergePage from '../app/ai-concierge/page';
import SharedPlanPage from '../app/plan/[planId]/page';
import TestPurifyPage from '../test/app-pages-disabled/test-purify/page';
import BusinessAnalyticsPage from '../app/business/analytics/page';
import BusinessDashboardPage from '../app/business/dashboard/page';
import { vi, Mock } from 'vitest';
import { useAsyncFlow } from '@/shared/hooks/use-async-flow';

vi.mock('@/shared/hooks/use-async-flow');
vi.mock('@/features/pulse', () => ({
  PulsePageContent: () => <span>Pulse</span>,
}));
vi.mock('@/features/search/components/search-page', () => ({
  default: () => <h1>Spotlight Local</h1>,
}));
vi.mock('@/features/planner', () => ({
  PlannerPageContent: () => <h1>AI Daily Planner</h1>,
}));
vi.mock('@/app/locality/gigs-client', () => ({
  GigsClient: () => <span>Gigs</span>,
}));
vi.mock('@/app/locality/deals-client', () => ({
  DealsClient: () => <span>Deals</span>,
}));

describe('App page smoke tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders the landing page hero', async () => {
    (useAsyncFlow as Mock).mockReturnValue({ run: vi.fn(), isLoading: true });
    render(<LandingPage />);
    expect(await screen.findByText(/Spotlight Local/i)).toBeInTheDocument();
  });

  it('renders the search page heading', async () => {
    (useAsyncFlow as Mock).mockReturnValue({ run: vi.fn(), isLoading: true });
    render(<SearchPage />);
    expect(
      await screen.findByRole('heading', { name: /Spotlight Local/i })
    ).toBeInTheDocument();
  });

  it('renders the saved spots heading', async () => {
    (useAsyncFlow as Mock).mockReturnValue({ run: vi.fn(), isLoading: true });
    render(<SavedSpotsPage />);
    expect(
      await screen.findByRole('heading', { name: /Save your favorite spots/i })
    ).toBeInTheDocument();
  });

  it('renders the group planner heading', async () => {
    (useAsyncFlow as Mock).mockReturnValue({ run: vi.fn(), isLoading: true });
    render(<GroupPlannerPage />);
    expect(
      await screen.findByRole('heading', { name: /AI Group Planner/i })
    ).toBeInTheDocument();
  });

  it('renders the conditional planner heading', async () => {
    (useAsyncFlow as Mock).mockReturnValue({ run: vi.fn(), isLoading: true });
    render(<ConditionalPlannerPage />);
    expect(
      await screen.findByRole('heading', { name: /Conditional Planner/i })
    ).toBeInTheDocument();
  });

  it('renders the daily planner heading', async () => {
    (useAsyncFlow as Mock).mockReturnValue({ run: vi.fn(), isLoading: true });
    render(<PlannerPage />);
    expect(
      await screen.findByRole('heading', { name: /AI Daily Planner/i })
    ).toBeInTheDocument();
  });

  it('renders the business marketing page', async () => {
    (useAsyncFlow as Mock).mockReturnValue({ run: vi.fn(), isLoading: true });
    render(<ForBusinessesPage />);
    expect(
      await screen.findByRole('heading', { name: /Grow Your Business/i })
    ).toBeInTheDocument();
  });

  it('renders the privacy policy heading', async () => {
    (useAsyncFlow as Mock).mockReturnValue({ run: vi.fn(), isLoading: true });
    render(<PrivacyPolicyPage />);
    expect(
      await screen.findByRole('heading', { name: /Privacy Policy/i })
    ).toBeInTheDocument();
  });

  it('renders the features landing', async () => {
    (useAsyncFlow as Mock).mockReturnValue({ run: vi.fn(), isLoading: true });
    render(<FeaturesPage />);
    expect(
      await screen.findByRole('heading', { name: /How to use Spotlight Local/i })
    ).toBeInTheDocument();
  });

  it('renders the local pulse landing', async () => {
    (useAsyncFlow as Mock).mockReturnValue({ run: vi.fn(), isLoading: true });
    render(<LocalityPage />);
    expect(
      await screen.findByRole('heading', { name: /Locality/i })
    ).toBeInTheDocument();
  });

  it('renders the pulse heading', async () => {
    (useAsyncFlow as Mock).mockReturnValue({ run: vi.fn().mockResolvedValue([]), isLoading: false });
    render(<PulsePage />);
    expect(
      await screen.findByText('Pulse', { selector: 'span' })
    ).toBeInTheDocument();
  });

  it('renders the AI concierge heading', async () => {
    (useAsyncFlow as Mock).mockReturnValue({ run: vi.fn(), isLoading: true });
    render(<AiConciergePage />);
    expect(
      await screen.findByRole('heading', { name: /Spotlight AI/i })
    ).toBeInTheDocument();
  });

  it('renders the shared plan when details load', async () => {
    (useAsyncFlow as Mock).mockReturnValue({ run: vi.fn(), isLoading: true });
    render(<SharedPlanPage />);
    await waitFor(() =>
      expect(screen.getByText(/Mock Plan Title/i)).toBeInTheDocument()
    );
  });

  it('renders the business analytics heading', async () => {
    (useAsyncFlow as Mock).mockReturnValue({
      run: vi.fn().mockResolvedValue({
        analyticsData: { summary: { totalImpressions: 100, totalClicks: 10 } },
        businessName: 'Test Business',
      }),
      isLoading: false,
    });
    render(<BusinessAnalyticsPage />);
    expect(
      await screen.findByRole('heading', { name: /Promotions Analytics/i })
    ).toBeInTheDocument();
  });

  it('renders the business dashboard heading', async () => {
    (useAsyncFlow as Mock).mockReturnValue({ run: vi.fn().mockResolvedValue(null), isLoading: false });
    render(<BusinessDashboardPage />);
    expect(
      await screen.findByRole('heading', { name: /Business Dashboard/i })
    ).toBeInTheDocument();
  });

  it('renders test utility pages', async () => {
    (useAsyncFlow as Mock).mockReturnValue({ run: vi.fn(), isLoading: true });
    render(<TestPurifyPage />);
    expect(await screen.findByText(/Test Purify Page/i)).toBeInTheDocument();
  });
});



