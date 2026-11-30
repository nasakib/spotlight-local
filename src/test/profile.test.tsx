
import { render, screen, waitFor } from '@testing-library/react';
import ProfilePage from '../app/profile/page';

vi.mock('../app/profile/profile-content', () => ({
  default: () => <div>Your AI-Generated Profile</div>,
}));

describe('ProfilePage', () => {
  it('renders the profile page heading', async () => {
    render(<ProfilePage />);

    await waitFor(() => {
      expect(screen.getByText(/Your AI-Generated Profile/i)).toBeInTheDocument();
    });
  });
});

