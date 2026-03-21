'use client';

import React from 'react';
import { getDefaultConfig, RainbowKitProvider, lightTheme } from '@rainbow-me/rainbowkit';
import { WagmiProvider, http } from 'wagmi';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { mainnet, sepolia } from 'viem/chains';
import { CHAIN, CHAIN_RPC_URL, getRpcUrlForChainId, MAINNET_CHAIN_ID, SEPOLIA_CHAIN_ID } from '../lib/contracts';
import '@rainbow-me/rainbowkit/styles.css';

const queryClient = new QueryClient();

const WALLETCONNECT_PROJECT_ID =
  import.meta.env.VITE_WALLETCONNECT_PROJECT_ID ?? 'cf5d11022a642e528f427d4210e992db';

const mainnetRpc = getRpcUrlForChainId(MAINNET_CHAIN_ID);
const sepoliaRpc = getRpcUrlForChainId(SEPOLIA_CHAIN_ID);

const config = getDefaultConfig({
  appName: 'Shield / Unshield dApp',
  projectId: WALLETCONNECT_PROJECT_ID,
  chains: [mainnet, sepolia],
  ssr: false,
  transports: {
    [mainnet.id]: http(mainnetRpc, { batch: true, retryCount: 3, retryDelay: 1000 }),
    [sepolia.id]: http(sepoliaRpc, { batch: true, retryCount: 3, retryDelay: 1000 }),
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
            learnMoreUrl: 'https://zama.org',
          }}
        >
          {children}
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
