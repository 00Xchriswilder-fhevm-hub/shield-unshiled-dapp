import React from 'react';
import { useAccountModal, useConnectModal } from '@rainbow-me/rainbowkit';
import { useAccount } from 'wagmi';
import { Button } from './ui/Button';

type WalletConnectControlProps = {
  size?: 'sm' | 'md' | 'lg';
};

/**
 * Project-styled triggers; RainbowKit still supplies connect / account modals.
 */
export function WalletConnectControl({ size = 'sm' }: WalletConnectControlProps) {
  const { address, status } = useAccount();
  const { openConnectModal } = useConnectModal();
  const { openAccountModal } = useAccountModal();

  if (status === 'reconnecting' || status === 'connecting') {
    return (
      <Button size={size} variant="secondary" loading disabled className="min-w-[7.25rem]" aria-busy="true">
        Connecting…
      </Button>
    );
  }

  if (!address) {
    return (
      <Button
        type="button"
        size={size}
        variant="primary"
        onClick={() => openConnectModal?.()}
        aria-label="Open wallet connection"
      >
        Connect wallet
      </Button>
    );
  }

  const short = `${address.slice(0, 6)}…${address.slice(-4)}`;
  return (
    <Button
      type="button"
      size={size}
      variant="secondary"
      onClick={() => openAccountModal?.()}
      aria-label={`Account ${address}`}
      className="font-mono tabular-nums font-bold"
      title={address}
    >
      {short}
    </Button>
  );
}
