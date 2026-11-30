
import { render, screen, waitFor } from '@testing-library/react';
import BusinessDashboardPage from '../app/business/dashboard/page';

describe('BusinessDashboardPage', () => {
  it('renders the business dashboard page heading', async () => {
    render(<BusinessDashboardPage />);

    await waitFor(() => {
      expect(screen.getByText(/Business Dashboard/i)).toBeInTheDocument();
    });
  });
});

