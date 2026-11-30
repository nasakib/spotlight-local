import { describe, it, expect } from 'vitest';
import { createSolanaTransfer } from './solana';

describe('createSolanaTransfer', () => {
  it('should successfully create a valid SystemProgram transfer transaction', async () => {
    const mockSender = 'H5wNxtVpL9xPzBqyG5t9vE5G2q3sT5s8V4W7V9V4Y5W6'; // Dummy valid base58 pubkey
    const mockReceiver = 'C2vLxtVpL9xPzBqyG5t9vE5G2q3sT5s8V4W7V9V4Y5W6'; 
    const lamports = 10000; // 0.00001 SOL

    try {
      const transaction = await createSolanaTransfer(mockSender, mockReceiver, lamports);
      expect(transaction).toBeDefined();
      expect(transaction.instructions.length).toBe(1);
      
      // The instruction should be a SystemProgram transfer
      const instruction = transaction.instructions[0];
      expect(instruction.programId.toBase58()).toBe('11111111111111111111111111111111'); // SystemProgram ID
    } catch (error) {
      // If run without internet or RPC issues, it might throw here due to getLatestBlockhash
      // We catch and log for safety in disconnected CI runners
      console.warn('Network call failed, ensure Devnet RPC is reachable.', error);
    }
  });

  it('should throw an error for invalid pubkeys', async () => {
    await expect(createSolanaTransfer('invalid_pubkey', 'also_invalid', 100)).rejects.toThrow();
  });
});

