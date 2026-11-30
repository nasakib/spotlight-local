'use client';

import React from 'react';
import { ThirdwebProvider, embeddedWallet } from "@thirdweb-dev/react";
import { Base } from "@thirdweb-dev/chains";

export function AppThirdwebProvider({ children }: { children: React.ReactNode }) {
  // Use a fallback empty string if env variable is missing to prevent crashes during dev
  const clientId = process.env.NEXT_PUBLIC_THIRDWEB_CLIENT_ID || "dummy_client_id_for_dev";

  return (
    <ThirdwebProvider
      activeChain={Base}
      supportedWallets={[
        embeddedWallet({
          auth: { options: ["google", "apple"] }
        })
      ]}
      clientId={clientId}
    >
      {children}
    </ThirdwebProvider>
  );
}

