export interface Microtransaction {
  id?: string;
  senderId: string;
  receiverId: string;
  network: 'base' | 'solana';
  amountUsd: number;
  txHash: string | null;
  status: 'pending' | 'confirmed' | 'failed';
  gigId: string;
}

