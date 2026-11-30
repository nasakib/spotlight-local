'use client';

import React, { createContext, useContext, useState } from 'react';

export type PaymentNetwork = 'base' | 'solana';

interface PaymentContextType {
  preferredNetwork: PaymentNetwork;
  setPreferredNetwork: (network: PaymentNetwork) => void;
}

const PaymentContext = createContext<PaymentContextType | undefined>(undefined);

export function PaymentProvider({ children }: { children: React.ReactNode }) {
  const [preferredNetwork, setPreferredNetwork] = useState<PaymentNetwork>('base');

  return (
    <PaymentContext.Provider value={{ preferredNetwork, setPreferredNetwork }}>
      {children}
    </PaymentContext.Provider>
  );
}

export function usePaymentNetwork() {
  const context = useContext(PaymentContext);
  if (context === undefined) {
    throw new Error('usePaymentNetwork must be used within a PaymentProvider');
  }
  return context;
}

