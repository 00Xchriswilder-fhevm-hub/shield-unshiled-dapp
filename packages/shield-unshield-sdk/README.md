## @cusdt/shield-unshield-sdk

Type-safe SDK for wrapping (shielding), unwrapping (unshielding), and confidential transfers of cUSDC/cUSDT style ERC-7984 tokens.

It is designed to:

- **Expose simple flows**: `wrapToken`, `unwrapToken`, `confidentialTransfer`.
- **Keep FHE/relayer concerns injectable**, so you can:
  - Build an in-app FHEVM provider (e.g. using Zama's browser SDK on Sepolia).
  - Or plug in your own backend / hosted relayer for mainnet.

This package is **logic only** (no React or UI).

---

### Install

```bash
npm install @cusdt/shield-unshield-sdk viem
# or
yarn add @cusdt/shield-unshield-sdk viem
```

`viem` is a peer dependency and must be installed in your app.

---

### Quick start – Sepolia (testnet only)

On Sepolia, you can keep everything in the frontend by creating an FHEVM instance in your app (no secrets required) and wiring it into the SDK flows.

#### 1. Create viem clients

```ts
import { createPublicClient, createWalletClient, http, sepolia } from "viem";

const publicClient = createPublicClient({
  chain: sepolia,
  transport: http("https://ethereum-sepolia-rpc.publicnode.com"),
});

const walletClient = createWalletClient({
  chain: sepolia,
  transport: /* your wallet transport (injected, walletConnect, etc.) */,
});
```

#### 2. Wrap (shield) USDC/USDT

```ts
import { wrapToken } from "@cusdt/shield-unshield-sdk";

const hash = await wrapToken({
  publicClient,
  walletClient,
  account: userAddress,
  chainId: SEPOLIA_CHAIN_ID,
  tokenKey: "usdc", // "usdc" | "usdt"
  amount: "10", // human-readable
});
```

#### 3. Unwrap (unshield)

```ts
import { unwrapToken } from "@cusdt/shield-unshield-sdk";

const hash = await unwrapToken({
  publicClient,
  walletClient,
  account: userAddress,
  chainId: SEPOLIA_CHAIN_ID,
  tokenKey: "usdc",
  amount: "5",
  encryptAmount,    // implemented using your FHEVM instance (see below)
  publicDecrypt,    // implemented using your FHEVM instance or backend
});
```

#### 4. Confidential transfer

```ts
import { confidentialTransfer } from "@cusdt/shield-unshield-sdk";

const hash = await confidentialTransfer({
  publicClient,
  walletClient,
  account: senderAddress,
  chainId: SEPOLIA_CHAIN_ID,
  tokenKey: "usdt",
  to: receiverAddress,
  amount: "3.5",
  encryptAmount, // implemented using your FHEVM instance (see below)
});
```

**Note:** On Sepolia, you can safely create the FHEVM instance directly in the browser (no paid API keys). On mainnet, you should route FHE calls through a backend or trusted relayer service.

---

### Mainnet usage (high-level)

For mainnet, you must **not** embed a Zama API key in browser code or inside this SDK. Instead:

- Run a small **backend service** using `@zama-fhe/relayer-sdk/node`, or
- Use a **hosted relayer** that exposes HTTP endpoints compatible with:
  - `POST /api/encrypt-amount`
  - `POST /api/public-decrypt`

Then:

- Implement `encryptAmount(amount, confTokenAddress)` and `publicDecrypt(handles)` in your app by calling that backend.
- Pass those functions into `unwrapToken` and `confidentialTransfer`, exactly as in the Sepolia examples.

The on-chain parts of the flow stay the same; only the FHE/relayer implementation differs between testnet and mainnet.

---

### Providing `encryptAmount` / `publicDecrypt` (FHE setup)

The SDK does **not** depend directly on any Zama relayer implementation. Instead, you provide two functions:

- `encryptAmount(amount, confTokenAddress)` – encrypts a cleartext amount for a given confidential token.
- `publicDecrypt(handles)` – optionally used for unwrap flows that need a public decryption proof.

You can implement these in two main ways:

#### Option A – In-app FHEVM provider (Sepolia)

On Sepolia, you can use Zama's browser SDK loaded from their CDN to create an FHEVM instance inside your frontend. A typical pattern is:

```tsx
// FhevmProvider.tsx (example)

import React, { useEffect, useState, useCallback, useMemo } from "react";
import { useAccount, useChainId } from "wagmi";
import { isMainnet } from "../lib/contracts";
import { FhevmContext } from "./FhevmContext";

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
  | "verifyingContractAddressDecryption"
  | "verifyingContractAddressInputVerification"
  | "kmsContractAddress"
  | "aclContractAddress"
  | "gatewayChainId"
> & { network: unknown; publicKey?: Uint8Array; auth?: unknown };

export interface FhevmInstance {
  createEncryptedInput: (
    contractAddress: string,
    userAddress: string
  ) => {
    add64: (
      n: bigint
    ) => { encrypt: () => Promise<{ handles: unknown[]; inputProof: unknown }> };
  };
  generateKeypair: () => { publicKey: string; privateKey: string };
  createEIP712: (
    publicKey: string,
    contractAddresses: string[],
    startTimestamp: number,
    durationDays: number
  ) => unknown;
  userDecrypt: (...args: unknown[]) => Promise<Record<string, bigint | string>>;
  publicDecrypt?: (
    handles: string[]
  ) => Promise<{ decryptionProof?: string; clearValues?: Record<string, bigint | number> }>;
}

const RELAYER_SDK_CDN =
  "https://cdn.zama.org/relayer-sdk-js/0.4.1/relayer-sdk-js.umd.cjs";
const MAINNET_CHAIN_ID = 1;
const SEPOLIA_CHAIN_ID = 11155111;

const EXPECTED_CHAIN_ID = isMainnet ? MAINNET_CHAIN_ID : SEPOLIA_CHAIN_ID;
const EXPECTED_NETWORK_NAME = isMainnet ? "Mainnet" : "Sepolia";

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
      const script = document.createElement("script");
      script.src = RELAYER_SDK_CDN;
      script.async = true;
      script.type = "text/javascript";
      script.onload = () => resolve();
      script.onerror = () =>
        reject(new Error("Failed to load FHEVM SDK from CDN."));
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
      setError(
        new Error(
          "Mainnet relayer requires an API key. Contact the team for access."
        )
      );
      return;
    }
    setIsLoading(true);
    setError(null);
    try {
      await loadSDK();
      const sdk = getSDK();
      if (!sdk) throw new Error("FHEVM SDK not available after loading.");
      await sdk.initSDK();
      const fhevmInstance = await sdk.createInstance({
        ...sdk.SepoliaConfig,
        network: window.ethereum,
      });
      setInstance(fhevmInstance as FhevmInstance);
    } catch (err) {
      setError(
        err instanceof Error
          ? err
          : new Error("Failed to initialize FHEVM")
      );
    } finally {
      setIsLoading(false);
    }
  }, [isConnected, address, chainId, instance, loadSDK, getSDK]);

  useEffect(() => {
    if (
      isConnected &&
      address &&
      chainId === EXPECTED_CHAIN_ID &&
      !isMainnet &&
      !instance &&
      !isLoading
    ) {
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
      setError(
        new Error(
          "Mainnet relayer requires an API key. Contact the team for access."
        )
      );
    }
  }, [isConnected, chainId]);

  const value = useMemo(
    () => ({ instance, isReady: !!instance && isConnected, isLoading, error, initialize }),
    [instance, isConnected, isLoading, error, initialize]
  );

  return (
    <FhevmContext.Provider value={value}>{children}</FhevmContext.Provider>
  );
}
```

Then you can create small hooks that adapt this instance to the SDK types:

```ts
// useFhevmEncrypt.ts (example)

import { useAccount } from "wagmi";
import { useFhevm } from "./useFhevmContext"; // your hook for FhevmContext
import type { EncryptAmountFn, PublicDecryptFn } from "@cusdt/shield-unshield-sdk";

export function useFhevmEncrypt() {
  const { address } = useAccount();
  const { instance, isReady } = useFhevm();

  const encryptAmount: EncryptAmountFn = async (amount, confTokenAddress) => {
    if (!instance || !address) {
      throw new Error("FHEVM not ready or wallet not connected");
    }
    const builder = instance.createEncryptedInput(confTokenAddress, address);
    const encrypted = await builder.add64(amount).encrypt();
    const handle = (encrypted.handles?.[0] ?? "") as `0x${string}`;
    const inputProof = (encrypted.inputProof ?? "0x") as `0x${string}`;
    return { handles: [handle], inputProof };
  };

  const publicDecrypt: PublicDecryptFn | undefined = instance?.publicDecrypt
    ? async (handles) => instance.publicDecrypt!(handles)
    : undefined;

  return { encryptAmount, publicDecrypt, isReady };
}
```

You can then pass `encryptAmount` / `publicDecrypt` into `unwrapToken` and `confidentialTransfer` as shown in the quick start.

#### Option B – Backend relayer with `@zama-fhe/relayer-sdk` (recommended for mainnet)

For mainnet or environments where you do not want to initialize the FHEVM instance in the browser, you can instead:

1. Install Zama's Node SDK in your backend:

```bash
npm install @zama-fhe/relayer-sdk
```

2. Create a small HTTP server (Express/Fastify/etc.) that:

- Creates a relayer instance with your API key.
- Exposes:
  - `POST /api/encrypt-amount`
  - `POST /api/public-decrypt`

3. In your frontend, implement `encryptAmount` and `publicDecrypt` by calling those endpoints, and pass them into the SDK flows.

This keeps your API keys and network details entirely on the backend while letting the frontend stay thin and focused on user interactions.

The exact backend code will follow Zama's official documentation for `@zama-fhe/relayer-sdk`; the important part for this SDK is that you expose a simple HTTP surface that matches the expected JSON inputs/outputs for `EncryptAmountFn` and `PublicDecryptFn`.

---

### API surface

#### Network and contracts

```ts
import {
  MAINNET_CHAIN_ID,
  SEPOLIA_CHAIN_ID,
  TOKEN_CONFIGS,
  getContractsForChainId,
  getUnderlyingAddress,
  getConfTokenAddress,
  ERC20_ABI,
  CONF_TOKEN_ABI,
} from "@cusdt/shield-unshield-sdk";
```

- `TOKEN_CONFIGS[tokenKey]` gives `{ symbol, underlyingSymbol, decimals }`.
- `getContractsForChainId(chainId, overrides?)` resolves token addresses for mainnet/Sepolia.
- `getUnderlyingAddress(tokenKey, contracts)` / `getConfTokenAddress(tokenKey, contracts)` resolve the specific token addresses.

You can pass `contractsOverrides` into the flow helpers to point at custom deployments.

#### Formatting and errors

```ts
import {
  formatAmount,
  parseAmount,
  getUserFriendlyErrorMessage,
} from "@cusdt/shield-unshield-sdk";
```

- `formatAmount(bigint, decimals?)` → human-readable string.
- `parseAmount(string, decimals?)` → `bigint`.
- `getUserFriendlyErrorMessage(err)` → robust error message suitable for end-user UIs.

#### High-level flows

```ts
import {
  wrapToken,
  unwrapToken,
  confidentialTransfer,
  type WrapTokenParams,
  type UnwrapTokenParams,
  type ConfidentialTransferParams,
} from "@cusdt/shield-unshield-sdk";
```

- `wrapToken(params: WrapTokenParams): Promise<Hash>`
  - Handles allowance (with optional custom `approvalAmount`) and calls `wrap`.
- `unwrapToken(params: UnwrapTokenParams): Promise<Hash>`
  - Orchestrates the two-step unwrap: `unwrap` then `finalizeUnwrap`, using `encryptAmount` and `publicDecrypt`.
- `confidentialTransfer(params: ConfidentialTransferParams): Promise<Hash>`
  - Encrypts the amount via `encryptAmount` and calls `confidentialTransfer` on-chain.

#### FHE/relayer abstraction

```ts
import {
  type EncryptAmountFn,
  type PublicDecryptFn,
} from "@cusdt/shield-unshield-sdk";
```

- `EncryptAmountFn`:

  ```ts
  type EncryptAmountFn = (
    amount: bigint,
    confTokenAddress: `0x${string}`
  ) => Promise<{ handles: `0x${string}`[]; inputProof: `0x${string}` }>;
  ```

- `PublicDecryptFn`:

  ```ts
  type PublicDecryptFn = (
    handles: string[]
  ) => Promise<{ decryptionProof?: string; clearValues?: Record<string, bigint | number> }>;
  ```

You are free to implement these in the browser (Sepolia) or on a backend (mainnet), as described above.

---

### Environment

This SDK expects:

- You are responsible for creating `viem` `PublicClient` and `WalletClient` instances.

The package is otherwise framework-agnostic and can be used from React, Next.js, Node scripts, or other environments that can run TypeScript/JavaScript.

