import { describe, expect, it, vi } from 'vitest';
import { applyConnectionEconomicsInTransaction } from '@/services/server/social/economics';

type ConnectionEconomicsArgs = Parameters<typeof applyConnectionEconomicsInTransaction>[0];

describe('connection economics transaction routing', () => {
  it('records USER -> BUSINESS follows as free manual connections', async () => {
    const update = vi.fn();
    const set = vi.fn();

    const transaction = {
      update,
      set,
    } as unknown as ConnectionEconomicsArgs['transaction'];

    const followerRef = { id: 'user-1' } as unknown as ConnectionEconomicsArgs['followerRef'];
    const followingRef = { id: 'business-1' } as unknown as ConnectionEconomicsArgs['followingRef'];

    const db = {
      collection: vi.fn(() => ({
        doc: vi.fn(() => ({ id: 'ledger-1' })),
      })),
    } as unknown as ConnectionEconomicsArgs['db'];

    const result = await applyConnectionEconomicsInTransaction({
      db,
      transaction,
      connectionId: 'USER_user-1_BUSINESS_business-1',
      followerId: 'user-1',
      followerType: 'USER',
      followingId: 'business-1',
      followingType: 'BUSINESS',
      followerRef,
      followingRef,
      followerData: { walletBalance: 11, authTier: 1 },
      followingData: { adCredits: 99, authTier: 1 },
    });

    expect(result.payerType).toBe('BUSINESS');
    expect(result.amount).toBe(0);
    expect(update).not.toHaveBeenCalled();

    expect(set).toHaveBeenCalledTimes(1);
  });

  it('does not fail when balances are low because manual connections are free', async () => {
    const transaction = {
      update: vi.fn(),
      set: vi.fn(),
    } as unknown as ConnectionEconomicsArgs['transaction'];

    const followerRef = { id: 'user-2' } as unknown as ConnectionEconomicsArgs['followerRef'];
    const followingRef = { id: 'user-3' } as unknown as ConnectionEconomicsArgs['followingRef'];

    const db = {
      collection: vi.fn(() => ({
        doc: vi.fn(() => ({ id: 'ledger-2' })),
      })),
    } as unknown as ConnectionEconomicsArgs['db'];

    const result = await applyConnectionEconomicsInTransaction({
      db,
      transaction,
      connectionId: 'USER_user-2_USER_user-3',
      followerId: 'user-2',
      followerType: 'USER',
      followingId: 'user-3',
      followingType: 'USER',
      followerRef,
      followingRef,
      followerData: { walletBalance: 0, authTier: 1 },
      followingData: { walletBalance: 3, authTier: 1 },
    });

    expect(result.amount).toBe(0);
    expect(transaction.update).not.toHaveBeenCalled();
    expect(transaction.set).toHaveBeenCalledTimes(1);
  });

  it('does not debit legacy credits for manual follows', async () => {
    const update = vi.fn();
    const set = vi.fn();

    const transaction = {
      update,
      set,
    } as unknown as ConnectionEconomicsArgs['transaction'];

    const followerRef = { id: 'user-legacy' } as unknown as ConnectionEconomicsArgs['followerRef'];
    const followingRef = { id: 'user-target' } as unknown as ConnectionEconomicsArgs['followingRef'];

    const db = {
      collection: vi.fn(() => ({
        doc: vi.fn(() => ({ id: 'ledger-legacy' })),
      })),
    } as unknown as ConnectionEconomicsArgs['db'];

    const result = await applyConnectionEconomicsInTransaction({
      db,
      transaction,
      connectionId: 'USER_user-legacy_USER_user-target',
      followerId: 'user-legacy',
      followerType: 'USER',
      followingId: 'user-target',
      followingType: 'USER',
      followerRef,
      followingRef,
      followerData: { walletBalance: 1, adCredits: 10, authTier: 1 },
      followingData: { walletBalance: 8, authTier: 1 },
    });

    expect(result.payerType).toBe('USER');
    expect(result.amount).toBe(0);
    expect(update).not.toHaveBeenCalled();
    expect(set).toHaveBeenCalledTimes(1);
  });
});

