'use client';

import React from 'react';
import {
  getDefaultConfig,
  RainbowKitProvider,
  darkTheme,
  lightTheme,
} from '@rainbow-me/rainbowkit';
import { WagmiProvider, http } from 'wagmi';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { mainnet, sepolia } from 'viem/chains';
import { getRpcUrlForChainId, MAINNET_CHAIN_ID, SEPOLIA_CHAIN_ID } from '../lib/contracts';
import { useTheme } from '../theme/ThemeProvider';
import '@rainbow-me/rainbowkit/styles.css';

const queryClient = new QueryClient();

const WALLETCONNECT_PROJECT_ID =
  import.meta.env.VITE_WALLETCONNECT_PROJECT_ID ?? 'cf5d11022a642e528f427d4210e992db';

const mainnetRpc = getRpcUrlForChainId(MAINNET_CHAIN_ID);
const sepoliaRpc = getRpcUrlForChainId(SEPOLIA_CHAIN_ID);

const config = getDefaultConfig({
  appName: 'Confidential Safe',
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

const rainbowAccent = {
  accentColor: '#FFD208',
  accentColorForeground: '#000000',
  borderRadius: 'large' as const,
};

function RainbowKitThemed({ children }: { children: React.ReactNode }) {
  const { mode } = useTheme();
  const theme = mode === 'dark' ? darkTheme(rainbowAccent) : lightTheme(rainbowAccent);

  return (
    <RainbowKitProvider
      modalSize="compact"
      theme={theme}
      appInfo={{
        appName: 'Confidential Safe',
        learnMoreUrl: 'https://zama.org',
      }}
    >
      {children}
    </RainbowKitProvider>
  );
}

export function WalletProvider({ children }: WalletProviderProps) {
  return (
    <WagmiProvider config={config}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitThemed>{children}</RainbowKitThemed>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
