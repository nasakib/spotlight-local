'use server';

import { getAdminFirestore } from '@/lib/firebase-server';
import { authedAction } from '@/lib/authed-action';
import { FieldValue } from 'firebase-admin/firestore';

export const recordMicrotransactionAction = authedAction(
  async (
    uid: string,
    data: {
      receiverId: string;
      network: 'base' | 'solana';
      amountUsd: number;
      txHash: string;
      gigId: string;
    }
  ) => {
  const db = await getAdminFirestore();

  // In a production environment, this server action would verify the txHash 
  // on the blockchain (via viem or @solana/web3.js) before confirming it here.

  const txRef = await db.collection('transactions').add({
    senderId: uid,
    receiverId: data.receiverId,
    network: data.network,
    amountUsd: data.amountUsd,
    txHash: data.txHash,
    gigId: data.gigId,
    status: 'confirmed', // Assuming pre-verified or verified by background worker
    createdAt: FieldValue.serverTimestamp(),
  });

  return { success: true, txId: txRef.id };
  }
);

