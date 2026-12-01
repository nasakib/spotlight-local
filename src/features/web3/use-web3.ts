import { useCallback } from 'react';
import { getAuth } from 'firebase/auth';
import { Connection, PublicKey, Transaction, SystemProgram, Keypair } from '@solana/web3.js';
import { recordMicrotransactionAction } from './actions';

export function useWeb3Microtransactions() {
  const sendSolanaTip = useCallback(async (
    senderKeypair: Keypair,
    receiverAddress: string,
    lamports: number,
    gigId: string,
    receiverUserId: string
  ) => {
    // In production, this URL should come from an environment variable
    const connection = new Connection(process.env.NEXT_PUBLIC_SOLANA_RPC_URL || 'https://api.mainnet-beta.solana.com');
    const receiverPubKey = new PublicKey(receiverAddress);

    const tx = new Transaction().add(
      SystemProgram.transfer({
        fromPubkey: senderKeypair.publicKey,
        toPubkey: receiverPubKey,
        lamports,
      })
    );

    const signature = await connection.sendTransaction(tx, [senderKeypair]);
    await connection.confirmTransaction(signature, 'processed');

    // Record the verified transaction in Firestore under the signed-in user.
    const currentUser = getAuth().currentUser;
    if (!currentUser) throw new Error('Sign in to record a transaction.');
    const result = await recordMicrotransactionAction(await currentUser.getIdToken(), {
      receiverId: receiverUserId,
      network: 'solana',
      amountUsd: lamports / 1e9 * 20, // Example conversion
      txHash: signature,
      gigId,
    });
    if (result && typeof result === 'object' && 'error' in result) {
      throw new Error(String(result.error));
    }

    return signature;
  }, []);

  return {
    sendSolanaTip,
  };
}

