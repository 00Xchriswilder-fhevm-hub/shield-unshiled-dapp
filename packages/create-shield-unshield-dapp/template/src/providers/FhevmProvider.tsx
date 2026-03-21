/**
 * FHEVM Provider - Zama RelayerSDK v0.4.1
 */

import React, { useEffect, useState, useCallback, useMemo } from 'react';
import { useAccount, useChainId } from 'wagmi';
import { isMainnet } from '../lib/contracts';
import { FhevmContext } from './FhevmContext';

declare global {
  interface Window {
    RelayerSDK?: RelayerSDKType;
    relayerSDK?: RelayerSDKType;
    ethereum?: any;
  }
}

interface RelayerSDKType {
  initSDK: () => Promise<void>;
  createInstance: (config: FhevmInstanceConfig) => Promise<FhevmInstance>;
  generateKeypair: () => { publicKey: string; privateKey: string };
  SepoliaConfig: FhevmConfig;
}

interface FhevmConfig {
  aclContractAddress: string;
  kmsContractAddress: string;
  inputVerifierContractAddress: string;
  verifyingContractAddressDecryption: string;
  verifyingContractAddressInputVerification: string;
  chainId: number;
  gatewayChainId: number;
  network: string | unknown;
  relayerUrl: string;
}

type FhevmInstanceConfig = Pick<
  FhevmConfig,
  | 'verifyingContractAddressDecryption'
  | 'verifyingContractAddressInputVerification'
  | 'kmsContractAddress'
  | 'aclContractAddress'
  | 'gatewayChainId'
> & { network: unknown; publicKey?: Uint8Array; auth?: unknown };

export interface FhevmInstance {
  createEncryptedInput: (contractAddress: string, userAddress: string) => { add64: (n: bigint) => { encrypt: () => Promise<{ handles: unknown[]; inputProof: unknown }> } };
  generateKeypair: () => { publicKey: string; privateKey: string };
  createEIP712: (
    publicKey: string,
    contractAddresses: string[],
    startTimestamp: number,
    durationDays: number
  ) => unknown;
  userDecrypt: (...args: unknown[]) => Promise<Record<string, bigint | string>>;
  publicDecrypt?: (handles: string[]) => Promise<{ decryptionProof?: string; clearValues?: Record<string, bigint | number> }>;
}

const RELAYER_SDK_CDN = 'https://cdn.zama.org/relayer-sdk-js/0.4.1/relayer-sdk-js.umd.cjs';
const MAINNET_CHAIN_ID = 1;
const SEPOLIA_CHAIN_ID = 11155111;

const EXPECTED_CHAIN_ID = isMainnet ? MAINNET_CHAIN_ID : SEPOLIA_CHAIN_ID;
const EXPECTED_NETWORK_NAME = isMainnet ? 'Mainnet' : 'Sepolia';

interface FhevmProviderProps {
  children: React.ReactNode;
}

export function FhevmProvider({ children }: FhevmProviderProps) {
  const { address, isConnected } = useAccount();
  const chainId = useChainId();
  const [instance, setInstance] = useState<FhevmInstance | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<Error | null>(null);

  const getSDK = useCallback((): RelayerSDKType | null => {
    return window.relayerSDK || window.RelayerSDK || null;
  }, []);

  const loadSDK = useCallback(async (): Promise<void> => {
    if (getSDK()) return;
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = RELAYER_SDK_CDN;
      script.async = true;
      script.type = 'text/javascript';
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Failed to load FHEVM SDK from CDN.'));
      document.head.appendChild(script);
    });
  }, [getSDK]);

  const initialize = useCallback(async () => {
    if (!isConnected || !address || !window.ethereum) return;
    if (chainId !== EXPECTED_CHAIN_ID) {
      setError(new Error(`Please connect to ${EXPECTED_NETWORK_NAME}`));
      return;
    }
    if (instance) return;
    if (isMainnet) {
      setError(new Error('Mainnet relayer requires an API key. Contact the team for access.'));
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      await loadSDK();
      const sdk = getSDK();
      if (!sdk) throw new Error('FHEVM SDK not available after loading.');
      await sdk.initSDK();
      const fhevmInstance = await sdk.createInstance({ ...sdk.SepoliaConfig, network: window.ethereum });
      setInstance(fhevmInstance as FhevmInstance);
    } catch (err) {
      setError(err instanceof Error ? err : new Error('Failed to initialize FHEVM'));
    } finally {
      setIsLoading(false);
    }
  }, [isConnected, address, chainId, instance, loadSDK, getSDK]);

  useEffect(() => {
    if (isConnected && address && chainId === EXPECTED_CHAIN_ID && !isMainnet && !instance && !isLoading) {
      void initialize();
    }
  }, [isConnected, address, chainId, instance, isLoading, initialize]);

  useEffect(() => {
    if (!isConnected || chainId !== EXPECTED_CHAIN_ID) {
      setInstance(null);
      setError(new Error(`Please connect to ${EXPECTED_NETWORK_NAME}`));
      return;
    }
    if (isMainnet) {
      setInstance(null);
      setError(new Error('Mainnet relayer requires an API key. Contact the team for access.'));
    }
  }, [isConnected, chainId]);

  const value = useMemo(
    () => ({ instance, isReady: !!instance && isConnected, isLoading, error, initialize }),
    [instance, isConnected, isLoading, error, initialize]
  );

  return <FhevmContext.Provider value={value}>{children}</FhevmContext.Provider>;
}
