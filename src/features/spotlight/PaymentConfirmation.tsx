'use client';

import React, { useState } from 'react';
import { useAddress, useSigner } from "@thirdweb-dev/react";

interface PaymentConfirmationProps {
  amount: string;
  recipientAddress: string;
  isBoost?: boolean;
  onComplete: (success: boolean) => void;
}

export function PaymentConfirmation({ amount, recipientAddress, isBoost = false, onComplete }: PaymentConfirmationProps) {
  const [loading, setLoading] = useState(false);
  const address = useAddress();
  const signer = useSigner();

  const handlePay = async () => {
    if (!address || !signer) {
      console.error("Wallet not connected");
      return;
    }

    setLoading(true);
    try {
      // In a real implementation using embedded wallets and an Account Abstraction
      // paymaster, the transaction would be gasless for the user.
      console.log(`Sending ${amount} ETH to ${recipientAddress}`);
      // Simulate network request
      await new Promise(resolve => setTimeout(resolve, 2000));
      onComplete(true);
    } catch (err) {
      console.error("Payment failed", err);
      onComplete(false);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-zinc-900 p-6 rounded-xl max-w-sm w-full shadow-lg">
      <h2 className="text-white text-xl font-semibold mb-2">
        {isBoost ? "Confirm Boost" : "Confirm Micropayment"}
      </h2>
      <p className="text-emerald-400 text-3xl font-bold mb-2">{amount} ETH</p>
      
      {/* Transparent Fee Breakdown */}
      <div className="bg-zinc-800 rounded-lg p-3 mb-6 border border-zinc-700">
        {isBoost ? (
          <div className="flex justify-between text-sm text-gray-300 mb-1">
            <span>Platform Fee (100%):</span>
            <span>{amount} ETH</span>
          </div>
        ) : (
          <>
            <div className="flex justify-between text-sm text-gray-300 mb-1">
              <span>Recipient gets (98%):</span>
              <span>{Number(amount) * 0.98} ETH</span>
            </div>
            <div className="flex justify-between text-sm text-gray-400">
              <span>Platform fee (2%):</span>
              <span>{Number(amount) * 0.02} ETH</span>
            </div>
          </>
        )}
      </div>
      
      <button 
        className={`w-full py-3 px-4 rounded-lg font-bold transition-colors ${
          loading ? 'bg-zinc-700 text-zinc-400 cursor-not-allowed' : 'bg-blue-600 hover:bg-blue-500 text-white'
        }`}
        onClick={handlePay} 
        disabled={loading || !address}
      >
        {loading ? (
          <span className="flex items-center justify-center gap-2">
            <svg className="animate-spin h-5 w-5 text-white" xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24">
              <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
              <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
            </svg>
            Processing...
          </span>
        ) : (
          'Pay Now'
        )}
      </button>

      {!address && (
        <p className="text-red-400 text-sm mt-4 text-center">
          Please connect your wallet first.
        </p>
      )}
    </div>
  );
}

