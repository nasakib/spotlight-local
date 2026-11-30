
import { render, screen } from '@testing-library/react';
import { Suspense } from 'react';
import SignUpPage from '../app/signup/page';

describe('SignUpPage', () => {
  it('renders the sign-up button', async () => {
    render(
      <Suspense fallback={<div>Loading...</div>}>
        <SignUpPage />
      </Suspense>
    );

    const signUpButton = await screen.findByText(/Sign up with Google/i);
    expect(signUpButton).toBeInTheDocument();
  });
});

