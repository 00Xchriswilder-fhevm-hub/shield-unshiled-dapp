'use client';

import React from 'react';
import { getDefaultConfig, RainbowKitProvider, lightTheme } from '@rainbow-me/rainbowkit';
import { WagmiProvider, http } from 'wagmi';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { CHAIN, CHAIN_RPC_URL } from '../lib/contracts';
import '@rainbow-me/rainbowkit/styles.css';

const queryClient = new QueryClient();

const WALLETCONNECT_PROJECT_ID =
  import.meta.env.VITE_WALLETCONNECT_PROJECT_ID ?? 'cf5d11022a642e528f427d4210e992db';

const config = getDefaultConfig({
  appName: 'Shield / Unshield dApp',
  projectId: WALLETCONNECT_PROJECT_ID,
  chains: [CHAIN],
  ssr: false,
  transports: {
    [CHAIN.id]: http(CHAIN_RPC_URL, { batch: true, retryCount: 3, retryDelay: 1000 }),
  },
});

interface WalletProviderProps {
  children: React.ReactNode;
}

export function WalletProvider({ children }: WalletProviderProps) {
  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider
          modalSize="compact"
          theme={lightTheme({
            accentColor: '#FF8C00',
            accentColorForeground: 'white',
          })}
          appInfo={{
            appName: 'Shield / Unshield dApp',
            learnMoreUrl: 'https://zama.ai',
          }}
        >
          {children}
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
