import {
  bytesToHex,
  decodeFunctionData,
  getAddress,
  hexToBytes,
  isAddress,
  type Abi,
  type Hex,
  parseAbi,
} from 'viem';
import {
  ACL_ABI,
  CONF_TOKEN_ABI,
  FHEVM_MULTISIG_HELPER_ABI,
  TOKEN_CONFIGS,
  getAclProxyForChainId,
  getConfTokenAddress,
  getFhevmMultisigHelperForChainId,
  type TokenKey,
} from './contracts';

/** `multiSend(bytes)` — Safe batched transactions (Protocol Kit batches ACL.allow, etc.). */
export const MULTISEND_SELECTOR = '0x8d80ff0a' as const;

const MULTISEND_ABI = parseAbi(['function multiSend(bytes transactions)']);

const KNOWN_DECODE_ABIS: Abi[] = [
  CONF_TOKEN_ABI,
  ACL_ABI,
  parseAbi([
    'function delegateForUserDecryption(address delegate, address contractAddress, uint64 expirationDate)',
    'function revokeDelegationForUserDecryption(address delegate, address contractAddress)',
  ]),
  FHEVM_MULTISIG_HELPER_ABI,
  parseAbi([
    'function allowForSafeMultiSig(address safeMultisig, bytes32[] inputHandles, bytes inputProof)',
    'function allowForCustomMultiSigOwners(address multisig, address[] owners, bytes32[] inputHandles, bytes inputProof)',
  ]),
];

export type DecodedParam = {
  name: string;
  type: string;
  value: string;
};

export type DecodedSafeAction = {
  index: number;
  operation: 'call' | 'delegateCall';
  to: `0x${string}`;
  value: bigint;
  functionName: string | null;
  contractLabel: string;
  title: string;
  params: DecodedParam[];
  calldata: `0x${string}`;
};

export type SafeTransactionDetails = {
  safeTxHash: string;
  to: `0x${string}`;
  value: bigint;
  operation: number;
  operationLabel: string;
  data: `0x${string}`;
  nonce: string;
  safeTxGas: string;
  baseGas: string;
  gasPrice: string;
  gasToken: string;
  refundReceiver: string;
  topLevelMethod: string | null;
  actions: DecodedSafeAction[];
  isBatch: boolean;
};

type PackedInnerTx = {
  operation: number;
  to: `0x${string}`;
  value: bigint;
  data: `0x${string}`;
};

type ApiDecodedParam = { name?: string; type?: string; value?: string };

function operationLabel(op: number): string {
  if (op === 1) return 'Delegate call';
  return 'Call';
}

function innerOperationLabel(op: number): 'call' | 'delegateCall' {
  return op === 1 ? 'delegateCall' : 'call';
}

export function contractLabelForAddress(address: string, chainId: number): string {
  try {
    const a = getAddress(address);
    const acl = getAclProxyForChainId(chainId);
    if (acl && a === acl) return 'ACL proxy';
    const helper = getFhevmMultisigHelperForChainId(chainId);
    if (helper && a === helper) return 'FHEVM multisig helper';
    for (const key of ['usdc', 'usdt'] as TokenKey[]) {
      if (getConfTokenAddress(key) === a) return TOKEN_CONFIGS[key].symbol;
    }
    return `${a.slice(0, 6)}…${a.slice(-4)}`;
  } catch {
    return address;
  }
}

function formatArgValue(type: string, value: unknown): string {
  if (value === undefined || value === null) return '—';
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'string') {
    if (type.includes('address') && isAddress(value)) {
      try {
        return getAddress(value);
      } catch {
        return value;
      }
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((v) => (typeof v === 'bigint' ? v.toString() : String(v))).join(', ');
  }
  return String(value);
}

function decodeCalldataToAction(
  chainId: number,
  packed: PackedInnerTx,
  index: number,
  apiParams?: ApiDecodedParam[] | null
): DecodedSafeAction {
  const contractLabel = contractLabelForAddress(packed.to, chainId);
  let functionName: string | null = null;
  let params: DecodedParam[] = [];

  if (apiParams?.length) {
    params = apiParams.map((p) => ({
      name: p.name ?? 'param',
      type: p.type ?? 'unknown',
      value: p.value ?? '—',
    }));
  }

  if (packed.data.length >= 10) {
    for (const abi of KNOWN_DECODE_ABIS) {
      try {
        const decoded = decodeFunctionData({ abi, data: packed.data });
        functionName = decoded.functionName;
        const fragment = abi.find(
          (item) => item.type === 'function' && item.name === decoded.functionName
        );
        if (fragment && fragment.type === 'function') {
          params = fragment.inputs.map((input, i) => ({
            name: input.name || `arg${i}`,
            type: input.type,
            value: formatArgValue(input.type, decoded.args?.[i]),
          }));
        }
        break;
      } catch {
        /* try next ABI */
      }
    }
  }

  if (!functionName && packed.data.length >= 10) {
    functionName = packed.data.slice(0, 10);
  }

  const title = functionName && functionName !== packed.data.slice(0, 10)
    ? `${contractLabel}: ${functionName}`
    : contractLabel;

  return {
    index,
    operation: innerOperationLabel(packed.operation),
    to: packed.to,
    value: packed.value,
    functionName,
    contractLabel,
    title,
    params,
    calldata: packed.data,
  };
}

/** Unpack Safe `multiSend` inner payload (operation, to, value, dataLength, data)* */
export function unpackMultiSendTransactions(transactionsHex: Hex): PackedInnerTx[] {
  const bytes = hexToBytes(transactionsHex);
  const out: PackedInnerTx[] = [];
  let offset = 0;

  while (offset < bytes.length) {
    const operation = bytes[offset];
    offset += 1;
    if (offset + 20 > bytes.length) break;

    const toBytes = bytes.slice(offset, offset + 20);
    offset += 20;
    const to = getAddress(bytesToHex(toBytes)) as `0x${string}`;

    if (offset + 32 > bytes.length) break;
    let value = 0n;
    for (let i = 0; i < 32; i++) {
      value = (value << 8n) | BigInt(bytes[offset + i]);
    }
    offset += 32;

    if (offset + 32 > bytes.length) break;
    let dataLen = 0;
    for (let i = 0; i < 32; i++) {
      dataLen = dataLen * 256 + bytes[offset + i];
    }
    offset += 32;

    if (offset + dataLen > bytes.length) break;
    const dataSlice = bytes.slice(offset, offset + dataLen);
    offset += dataLen;

    const data = dataLen === 0 ? ('0x' as `0x${string}`) : (bytesToHex(dataSlice) as `0x${string}`);

    out.push({ operation, to, value, data });
  }

  return out;
}

function normalizeCalldata(raw: unknown): `0x${string}` | null {
  if (typeof raw !== 'string' || !raw.startsWith('0x') || raw.length < 2) return null;
  return raw as `0x${string}`;
}

function parseBigIntField(raw: unknown): bigint {
  if (raw === undefined || raw === null) return 0n;
  try {
    return BigInt(String(raw));
  } catch {
    return 0n;
  }
}

function apiParamsFromDecoded(dataDecoded: unknown): ApiDecodedParam[] | null {
  if (!dataDecoded || typeof dataDecoded !== 'object') return null;
  const d = dataDecoded as { parameters?: ApiDecodedParam[] };
  return d.parameters?.length ? d.parameters : null;
}

/** Build expandable Safe-style action list from Transaction Service tx + local ABI decode. */
export function buildSafeTransactionDetails(
  chainId: number,
  tx: Record<string, unknown>
): SafeTransactionDetails | null {
  const safeTxHash = typeof tx.safeTxHash === 'string' ? tx.safeTxHash : '';
  if (!safeTxHash) return null;

  const data = normalizeCalldata(tx.data) ?? ('0x' as `0x${string}`);
  const toRaw = typeof tx.to === 'string' ? tx.to : '';
  let to: `0x${string}`;
  try {
    to = getAddress(toRaw) as `0x${string}`;
  } catch {
    return null;
  }

  const operation = typeof tx.operation === 'number' ? tx.operation : Number(tx.operation ?? 0);
  const dataDecoded = tx.dataDecoded as { method?: string; parameters?: ApiDecodedParam[] } | undefined;
  const topLevelMethod = dataDecoded?.method ?? null;

  let actions: DecodedSafeAction[] = [];
  let isBatch = false;

  const selector = data.length >= 10 ? data.slice(0, 10).toLowerCase() : '';
  if (selector === MULTISEND_SELECTOR) {
    isBatch = true;
    try {
      const decoded = decodeFunctionData({ abi: MULTISEND_ABI, data });
      const packedArg = decoded.args?.[0];
      if (typeof packedArg === 'string' && packedArg.startsWith('0x')) {
        const inner = unpackMultiSendTransactions(packedArg as Hex);
        actions = inner.map((innerTx, i) => decodeCalldataToAction(chainId, innerTx, i + 1, null));
      }
    } catch {
      /* fall through to single action */
    }
  }

  if (actions.length === 0) {
    actions = [
      decodeCalldataToAction(
        chainId,
        { operation: operation === 1 ? 1 : 0, to, value: parseBigIntField(tx.value), data },
        1,
        apiParamsFromDecoded(dataDecoded)
      ),
    ];
  }

  return {
    safeTxHash,
    to,
    value: parseBigIntField(tx.value),
    operation,
    operationLabel: operationLabel(operation),
    data,
    nonce: String(tx.nonce ?? '—'),
    safeTxGas: String(tx.safeTxGas ?? '0'),
    baseGas: String(tx.baseGas ?? '0'),
    gasPrice: String(tx.gasPrice ?? '0'),
    gasToken: typeof tx.gasToken === 'string' ? tx.gasToken : '0x0000000000000000000000000000000000000000',
    refundReceiver:
      typeof tx.refundReceiver === 'string'
        ? tx.refundReceiver
        : '0x0000000000000000000000000000000000000000',
    topLevelMethod,
    actions,
    isBatch,
  };
}

/** Walk top-level calldata and any multiSend inner calls for confidentialTransfer handle. */
export function findConfidentialTransferHandleInDetails(
  details: SafeTransactionDetails | null | undefined
): `0x${string}` | null {
  if (!details) return null;
  for (const action of details.actions) {
    if (action.calldata.length < 10) continue;
    try {
      const decoded = decodeFunctionData({ abi: CONF_TOKEN_ABI, data: action.calldata });
      if (decoded.functionName === 'confidentialTransfer') {
        const args = decoded.args as readonly [`0x${string}`, `0x${string}`, `0x${string}`];
        return args[1];
      }
    } catch {
      /* continue */
    }
  }
  return null;
}

export function detailsTargetsConfidentialToken(
  details: SafeTransactionDetails | null | undefined,
  confToken: `0x${string}`
): boolean {
  if (!details) return false;
  try {
    const want = getAddress(confToken);
    if (getAddress(details.to) === want) return true;
    return details.actions.some((a) => getAddress(a.to) === want);
  } catch {
    return false;
  }
}
