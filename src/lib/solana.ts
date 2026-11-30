import { Connection, PublicKey, SystemProgram, Transaction } from '@solana/web3.js';

// Always use Devnet for local development and testing
export const SOLANA_RPC_URL = process.env.NEXT_PUBLIC_SOLANA_RPC_URL || 'https://api.devnet.solana.com';

// Maintain a single connection instance
export const solanaConnection = new Connection(SOLANA_RPC_URL, 'confirmed');

/**
 * Creates a raw Solana transfer transaction.
 * @param fromPubkey Base58 string of the sender
 * @param toPubkey Base58 string of the recipient
 * @param lamports Amount to send in lamports
 */
export async function createSolanaTransfer(fromPubkey: string, toPubkey: string, lamports: number) {
  try {
    const from = new PublicKey(fromPubkey);
    const to = new PublicKey(toPubkey);

    const transaction = new Transaction().add(
      SystemProgram.transfer({
        fromPubkey: from,
        toPubkey: to,
        lamports,
      })
    );

    const latestBlockhash = await solanaConnection.getLatestBlockhash('confirmed');
    transaction.recentBlockhash = latestBlockhash.blockhash;
    transaction.feePayer = from;

    return transaction;
  } catch (error) {
    console.error('Failed to create Solana transfer:', error);
    throw error;
  }
}

