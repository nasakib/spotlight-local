import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockedDeps = vi.hoisted(() => ({
  createCheckoutSession: vi.fn(),
  headers: vi.fn().mockResolvedValue(new Map([['origin', 'http://localhost:3000']])),
}));

// Mock stripe module before imports
vi.mock('@/lib/stripe', () => ({
  stripe: {
    checkout: {
      sessions: {
        create: mockedDeps.createCheckoutSession,
      },
    },
  },
}));

vi.mock('next/headers', () => ({
  headers: mockedDeps.headers,
}));

describe('Stripe Checkout Actions', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockedDeps.headers.mockResolvedValue(new Map([['origin', 'http://localhost:3000']]));
  });

  describe('createEventFeatureCheckoutAction', () => {
    it('returns a checkout URL on success', async () => {
      mockedDeps.createCheckoutSession.mockResolvedValue({
        id: 'cs_test_123',
        url: 'https://checkout.stripe.com/pay/cs_test_123',
      } as never);

      const { createEventFeatureCheckoutAction } = await import('@/app/events/actions');

      const result = await createEventFeatureCheckoutAction('user-1', 'event-1', 'user-1', 15);

      expect(result.url).toBe('https://checkout.stripe.com/pay/cs_test_123');
      expect(result.error).toBeUndefined();
      expect(mockedDeps.createCheckoutSession).toHaveBeenCalledWith(
        expect.objectContaining({
          mode: 'payment',
          metadata: expect.objectContaining({
            eventId: 'event-1',
            userId: 'user-1',
            type: 'event_feature',
          }),
        })
      );
    });

    it('returns error when Stripe returns no URL', async () => {
      mockedDeps.createCheckoutSession.mockResolvedValue({
        id: 'cs_test_no_url',
        url: null,
      } as never);

      const { createEventFeatureCheckoutAction } = await import('@/app/events/actions');

      const result = await createEventFeatureCheckoutAction('user-1', 'event-1', 'user-1');
      expect(result.error).toBe('Stripe did not return a checkout URL.');
      expect(result.url).toBeUndefined();
    });

    it('returns error when Stripe throws', async () => {
      mockedDeps.createCheckoutSession.mockRejectedValue(
        new Error('Invalid API Key')
      );

      const { createEventFeatureCheckoutAction } = await import('@/app/events/actions');

      const result = await createEventFeatureCheckoutAction('user-1', 'event-1', 'user-1');
      expect(result.error).toBe('Some of the information you entered is invalid. Please check and try again.');
      expect(result.url).toBeUndefined();
    });

    it('uses correct amount in cents', async () => {
      mockedDeps.createCheckoutSession.mockResolvedValue({
        id: 'cs_test',
        url: 'https://checkout.stripe.com/pay/cs_test',
      } as never);

      const { createEventFeatureCheckoutAction } = await import('@/app/events/actions');

      await createEventFeatureCheckoutAction('user-1', 'event-1', 'user-1', 25);

      expect(mockedDeps.createCheckoutSession).toHaveBeenCalledWith(
        expect.objectContaining({
          line_items: [
            expect.objectContaining({
              price_data: expect.objectContaining({
                unit_amount: 2500, // $25 = 2500 cents
              }),
            }),
          ],
        })
      );
    });
  });

  describe('createTribeSponsorshipCheckoutAction', () => {
    it('returns a checkout URL on success', { timeout: 15000 }, async () => {
      mockedDeps.createCheckoutSession.mockResolvedValue({
        id: 'cs_comm_123',
        url: 'https://checkout.stripe.com/pay/cs_comm_123',
      } as never);

      const { createTribeSponsorshipCheckoutAction } = await import('@/app/tribes/actions');

      const result = await createTribeSponsorshipCheckoutAction('user-1', 'comm-1', 'user-1', 10);

      expect(result.url).toBe('https://checkout.stripe.com/pay/cs_comm_123');
      expect(result.error).toBeUndefined();
      expect(mockedDeps.createCheckoutSession).toHaveBeenCalledWith(
        expect.objectContaining({
          metadata: expect.objectContaining({
            tribeId: 'comm-1',
            userId: 'user-1',
            type: 'tribe_sponsorship',
          }),
        })
      );
    });

    it('returns error when Stripe throws', { timeout: 15000 }, async () => {
      mockedDeps.createCheckoutSession.mockRejectedValue(
        new Error('Card declined')
      );

      const { createTribeSponsorshipCheckoutAction } = await import('@/app/tribes/actions');

      const result = await createTribeSponsorshipCheckoutAction('user-1', 'comm-1', 'user-1', 10);
      expect(result.error).toBe('Card declined');
    });
  });
});

