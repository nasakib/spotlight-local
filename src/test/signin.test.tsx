
import { render, screen } from '@testing-library/react';
import { Suspense } from 'react';
import SignInPage from '../app/signin/page';

describe('SignInPage', () => {
  it('renders the sign-in button', async () => {
    render(
      <Suspense fallback={<div>Loading...</div>}>
        <SignInPage />
      </Suspense>
    );

    const signInButton = await screen.findByText(/Sign in with Google/i);
    expect(signInButton).toBeInTheDocument();
  });
});

