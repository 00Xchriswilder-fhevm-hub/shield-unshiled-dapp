import { MainnetConfig, RelayerWeb, SepoliaConfig } from '@zama-fhe/react-sdk';
import { getRpcUrlForChainId, MAINNET_CHAIN_ID, SEPOLIA_CHAIN_ID } from './contracts';

/**
 * Cusdt **`relayer-web-proxy`** (`relayer-web-proxy/server.mjs`): browser talks to one origin; the proxy
 * adds `x-api-key` and forwards to Zama presets. Path shape: `{origin}/api/relayer/{chainId}/…` plus `/v2` API base.
 *
 * Local default: **`http://localhost:3001`**. Override with **`VITE_RELAYER_WEB_ORIGIN`** (e.g. Railway URL).
 */
const DEFAULT_RELAYER_WEB_ORIGIN = 'http://localhost:3001';

function relayOrigin(): string {
  const raw = import.meta.env.VITE_RELAYER_WEB_ORIGIN;
  const s = typeof raw === 'string' && raw.trim() ? raw.trim() : DEFAULT_RELAYER_WEB_ORIGIN;
  return s.replace(/\/+$/, '');
}

function normalizeRelayerWebHttpBase(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, '');
  if (trimmed.endsWith('/v2')) return trimmed;
  return `${trimmed}/v2`;
}

/** Zama-compatible HTTP API base for `RelayerWeb` via `relayer-web-proxy`. */
function relayerWebBaseForChainId(chainId: number): string {
  const root = `${relayOrigin()}/api/relayer/${chainId}`;
  return normalizeRelayerWebHttpBase(root);
}

export function createZamaRelayer(getChainId: () => number | Promise<number>) {
  const sepoliaRpc =
    getRpcUrlForChainId(SEPOLIA_CHAIN_ID) || 'https://ethereum-sepolia-rpc.publicnode.com';
  const mainnetRpc = getRpcUrlForChainId(MAINNET_CHAIN_ID) || 'https://ethereum.publicnode.com';

  return new RelayerWeb({
    getChainId: () => Promise.resolve(getChainId()),
    transports: {
      [SepoliaConfig.chainId]: {
        ...SepoliaConfig,
        relayerUrl: relayerWebBaseForChainId(SepoliaConfig.chainId),
        network: sepoliaRpc,
      },
      [MainnetConfig.chainId]: {
        ...MainnetConfig,
        relayerUrl: relayerWebBaseForChainId(MainnetConfig.chainId),
        network: mainnetRpc,
      },
    },
  });
}
