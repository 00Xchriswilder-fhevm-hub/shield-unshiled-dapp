import type {
  Account,
  Address,
  Chain,
  Hash,
  PublicClient,
  TransactionReceipt,
  Transport,
  WalletClient,
} from "viem";
import { decodeEventLog, maxUint256 } from "viem";
import {
  CONF_TOKEN_ABI,
  ERC20_ABI,
  TOKEN_CONFIGS,
  TokenKey,
  getContractsForChainId,
  getConfTokenAddress,
  getUnderlyingAddress,
  NetworkContractsConfig,
} from "./contracts";
import { parseAmount } from "./utils";

export type AnyPublicClient = PublicClient<Transport, Chain>;
export type AnyWalletClient = WalletClient<Transport, Chain, Account>;

export type WrapTokenParams = {
  publicClient: AnyPublicClient;
  walletClient: AnyWalletClient;
  account: Address;
  chainId: number;
  tokenKey: TokenKey;
  amount: string | bigint;
  contractsOverrides?: Partial<NetworkContractsConfig>;
  /**
   * If set, use this amount for the approval call.
   * Defaults to an \"infinite\" approval (maxUint256).
   */
  approvalAmount?: bigint;
};

export async function wrapToken(params: WrapTokenParams): Promise<Hash> {
  const {
    publicClient,
    walletClient,
    account,
    chainId,
    tokenKey,
    amount,
    contractsOverrides,
    approvalAmount,
  } = params;

  const contracts = getContractsForChainId(chainId, contractsOverrides);
  if (!contracts) {
    throw new Error(`Unsupported chainId ${chainId}`);
  }

  const config = TOKEN_CONFIGS[tokenKey];
  const amountBigInt =
    typeof amount === "bigint"
      ? amount
      : parseAmount(amount, config.decimals);

  if (amountBigInt <= 0n) {
    throw new Error("Amount must be greater than zero");
  }

  const underlying = getUnderlyingAddress(tokenKey, contracts);
  const confToken = getConfTokenAddress(tokenKey, contracts);

  // 1) Check balance & allowance
  const [balance, allowance] = await Promise.all([
    publicClient
      .readContract({
        address: underlying,
        abi: ERC20_ABI,
        functionName: "balanceOf",
        args: [account],
      })
      .catch(() => 0n),
    publicClient
      .readContract({
        address: underlying,
        abi: ERC20_ABI,
        functionName: "allowance",
        args: [account, confToken],
      })
      .catch(() => 0n),
  ]);

  if (balance < amountBigInt) {
    throw new Error("Insufficient underlying token balance");
  }

  // 2) Approve if needed
  if (allowance < amountBigInt) {
    const approveAmount = approvalAmount ?? maxUint256;
    const approveHash = await walletClient.writeContract({
      address: underlying,
      abi: ERC20_ABI,
      functionName: "approve",
      args: [confToken, approveAmount],
      account,
      chain: walletClient.chain,
    });
    await publicClient.waitForTransactionReceipt({ hash: approveHash });
  }

  // 3) Wrap
  const wrapHash = await walletClient.writeContract({
    address: confToken,
    abi: CONF_TOKEN_ABI,
    functionName: "wrap",
    args: [account, amountBigInt],
    account,
    chain: walletClient.chain,
  });
  await publicClient.waitForTransactionReceipt({ hash: wrapHash });
  return wrapHash;
}

/**
 * FHE-related helpers
 */

export type EncryptAmountResult = {
  handles: `0x${string}`[];
  inputProof: `0x${string}`;
};

export type EncryptAmountFn = (
  amount: bigint,
  confTokenAddress: `0x${string}`
) => Promise<EncryptAmountResult>;

export type PublicDecryptResult = {
  decryptionProof?: string;
  clearValues?: Record<string, bigint | number>;
};

export type PublicDecryptFn = (
  handles: string[]
) => Promise<PublicDecryptResult>;

function parseBurntHandleFromReceipt(
  receipt: TransactionReceipt,
  tokenAddress: `0x${string}`
): `0x${string}` | null {
  const tokenLower = tokenAddress.toLowerCase();
  for (const log of receipt.logs) {
    if (log.address?.toLowerCase() !== tokenLower) continue;
    try {
      const decoded = decodeEventLog({
        abi: CONF_TOKEN_ABI,
        data: log.data,
        topics: log.topics,
      });
      if (
        decoded.eventName === "UnwrapRequested" &&
        decoded.args &&
        "amount" in decoded.args
      ) {
        const amount = (decoded as any).args.amount as string;
        if (typeof amount === "string" && amount.startsWith("0x") && amount.length === 66) {
          return amount as `0x${string}`;
        }
      }
    } catch {
      continue;
    }
  }
  return null;
}

async function getDecryptionProof(
  publicDecrypt: PublicDecryptFn,
  handle: string,
  maxAttempts = 8,
  delayMs = 2000
): Promise<{ cleartext: bigint; decryptionProof: `0x${string}` } | null> {
  for (let i = 0; i < maxAttempts; i++) {
    try {
      const result = await publicDecrypt([handle]);
      const proof =
        result?.decryptionProof ??
        (result as { decryptionProof?: string })?.decryptionProof;
      const clearValues =
        result?.clearValues ??
        (result as { clearValues?: Record<string, bigint | number> })
          ?.clearValues;
      if (proof && clearValues != null && handle in clearValues) {
        const val = clearValues[handle]!;
        const cleartext = typeof val === "bigint" ? val : BigInt(Number(val));
        return {
          cleartext,
          decryptionProof: proof.startsWith("0x")
            ? (proof as `0x${string}`)
            : (`0x${proof}` as `0x${string}`),
        };
      }
    } catch {
      // gateway not ready yet
    }
    if (i < maxAttempts - 1) {
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  return null;
}

export type UnwrapTokenParams = {
  publicClient: AnyPublicClient;
  walletClient: AnyWalletClient;
  account: Address;
  chainId: number;
  tokenKey: TokenKey;
  amount: string | bigint;
  encryptAmount: EncryptAmountFn;
  publicDecrypt: PublicDecryptFn;
  contractsOverrides?: Partial<NetworkContractsConfig>;
};

export async function unwrapToken(params: UnwrapTokenParams): Promise<Hash> {
  const {
    publicClient,
    walletClient,
    account,
    chainId,
    tokenKey,
    amount,
    encryptAmount,
    publicDecrypt,
    contractsOverrides,
  } = params;

  const contracts = getContractsForChainId(chainId, contractsOverrides);
  if (!contracts) {
    throw new Error(`Unsupported chainId ${chainId}`);
  }

  const config = TOKEN_CONFIGS[tokenKey];
  const amountBigInt =
    typeof amount === "bigint"
      ? amount
      : parseAmount(amount, config.decimals);

  if (amountBigInt <= 0n) {
    throw new Error("Enter a valid amount to unwrap");
  }

  const confToken = getConfTokenAddress(tokenKey, contracts);

  // Step 1: encrypt amount
  const encrypted = await encryptAmount(amountBigInt, confToken);
  if (!encrypted?.handles?.[0]) {
    throw new Error("Encryption failed");
  }
  const handle = encrypted.handles[0];

  // Step 2: unwrap (burn confidential tokens)
  const unwrapHash = await walletClient.writeContract({
    address: confToken,
    abi: CONF_TOKEN_ABI,
    functionName: "unwrap",
    args: [account, account, handle, encrypted.inputProof],
    account,
    chain: walletClient.chain,
  });
  const unwrapReceipt = await publicClient.waitForTransactionReceipt({
    hash: unwrapHash,
  });
  if (unwrapReceipt.status !== "success") {
    throw new Error("Unwrap transaction reverted");
  }

  const burntHandle =
    parseBurntHandleFromReceipt(unwrapReceipt as TransactionReceipt, confToken) ??
    handle;

  // Step 3: get decryption proof from relayer
  const proofResult = await getDecryptionProof(publicDecrypt, burntHandle);
  if (!proofResult) {
    throw new Error(
      "Decryption proof not ready. Try again when the relayer is available."
    );
  }

  const cleartextU64 =
    proofResult.cleartext <= 0xffff_ffff_ffff_ffffn ? proofResult.cleartext : 0n;

  // Step 4: finalize unwrap to receive clear tokens
  const finalizeHash = await walletClient.writeContract({
    address: confToken,
    abi: CONF_TOKEN_ABI,
    functionName: "finalizeUnwrap",
    args: [burntHandle, cleartextU64, proofResult.decryptionProof],
    account,
    chain: walletClient.chain,
  });
  const finalizeReceipt = await publicClient.waitForTransactionReceipt({
    hash: finalizeHash,
  });
  if (finalizeReceipt.status !== "success") {
    throw new Error("Finalize unwrap transaction reverted");
  }

  return finalizeHash;
}

export type ConfidentialTransferParams = {
  publicClient: AnyPublicClient;
  walletClient: AnyWalletClient;
  account: Address;
  chainId: number;
  tokenKey: TokenKey;
  to: Address;
  amount: string | bigint;
  encryptAmount: EncryptAmountFn;
  contractsOverrides?: Partial<NetworkContractsConfig>;
};

export async function confidentialTransfer(
  params: ConfidentialTransferParams
): Promise<Hash> {
  const {
    publicClient,
    walletClient,
    account,
    chainId,
    tokenKey,
    to,
    amount,
    encryptAmount,
    contractsOverrides,
  } = params;

  const contracts = getContractsForChainId(chainId, contractsOverrides);
  if (!contracts) {
    throw new Error(`Unsupported chainId ${chainId}`);
  }

  const config = TOKEN_CONFIGS[tokenKey];
  const amountBigInt =
    typeof amount === "bigint"
      ? amount
      : parseAmount(amount, config.decimals);

  if (amountBigInt <= 0n) {
    throw new Error("Amount must be greater than zero");
  }

  const confToken = getConfTokenAddress(tokenKey, contracts);

  // Step 1: encrypt amount via FHE relayer
  const encrypted = await encryptAmount(amountBigInt, confToken);
  if (!encrypted?.handles?.[0]) {
    throw new Error("Encryption failed");
  }
  const handle = encrypted.handles[0];

  // Step 2: confidentialTransfer on-chain
  const hash = await walletClient.writeContract({
    address: confToken,
    abi: CONF_TOKEN_ABI,
    functionName: "confidentialTransfer",
    args: [to, handle, encrypted.inputProof],
    account,
    chain: walletClient.chain,
  });

  await publicClient.waitForTransactionReceipt({ hash });
  return hash;
}

