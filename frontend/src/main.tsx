import React, { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { ThemeProvider } from './theme/ThemeProvider';
import { WalletProvider } from './providers/WalletProvider';
import { FhevmProvider } from './providers/FhevmProvider';
import { ThemedToaster } from './components/ThemedToaster';
import './index.css';
import App from './App';

createRoot(document.getElementById('root') as HTMLElement).render(
  <StrictMode>
    <ThemeProvider>
      <WalletProvider>
        <FhevmProvider>
          <App />
          <ThemedToaster />
        </FhevmProvider>
      </WalletProvider>
    </ThemeProvider>
  </StrictMode>
);
