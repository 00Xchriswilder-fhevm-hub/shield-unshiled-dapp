import { useMemo, type ReactNode } from 'react';
import type { EIP1193Provider } from 'viem';
import { usePublicClient, useWalletClient } from 'wagmi';
import { ViemSigner } from '@zama-fhe/sdk/viem';
import { ZamaProvider, IndexedDBStorage, indexedDBStorage } from '@zama-fhe/react-sdk';
import { createZamaRelayer } from '../lib/createZamaRelayer';

const ZAMA_WALLET_SESSION_DB = 'zama-fhe-wallet-session-v1';

const zamaWalletSessionStorage =
  typeof indexedDB !== 'undefined'
    ? new IndexedDBStorage(ZAMA_WALLET_SESSION_DB, 1, 'session')
    : indexedDBStorage;

/** FHE keypair lifetime — `ZamaProvider` default is 86_400 (24h). */
const ZAMA_KEYPAIR_TTL_SEC = 86_400;
/** EIP-712 session signatures; must be ≤ `keypairTTL` or the SDK clamps and logs a warning. */
const ZAMA_SESSION_TTL_SEC = ZAMA_KEYPAIR_TTL_SEC;

function getEthereum(): EIP1193Provider | undefined {
  if (typeof window === 'undefined') return undefined;
  const eth = (window as Window & { ethereum?: EIP1193Provider }).ethereum;
  return eth ?? undefined;
}

export function ZamaSdkProvider({ children }: { children: ReactNode }) {
  const { data: walletClient } = useWalletClient();
  const publicClient = usePublicClient();

  const { signer, relayer } = useMemo(() => {
    if (!publicClient) {
      return { signer: null as ViemSigner | null, relayer: null as ReturnType<typeof createZamaRelayer> | null };
    }

    const ethereum = getEthereum();

    if (walletClient) {
      const signer = new ViemSigner({
        walletClient,
        publicClient,
        ...(ethereum ? { ethereum } : {}),
      });
      const relayer = createZamaRelayer(() => signer.getChainId());
      return { signer, relayer };
    }

    const signer = new ViemSigner({ publicClient });
    const relayer = createZamaRelayer(() => publicClient.getChainId());
    return { signer, relayer };
  }, [walletClient, publicClient]);

  if (!publicClient || !signer || !relayer) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[var(--color-bg-light)] text-sm text-[var(--color-text-secondary)]">
        Preparing Zama SDK…
      </div>
    );
  }

  return (
    <ZamaProvider
      relayer={relayer}
      signer={signer}
      storage={indexedDBStorage}
      sessionStorage={zamaWalletSessionStorage}
      sessionTTL={ZAMA_SESSION_TTL_SEC}
      keypairTTL={ZAMA_KEYPAIR_TTL_SEC}
    >
      {children}
    </ZamaProvider>
  );
}
