import { decodeFunctionData, encodeFunctionData } from 'viem';
import { CONF_TOKEN_ABI } from './contracts';

export type ConfidentialTransferDecoded = {
  recipient: `0x${string}`;
  encryptedAmountHandle: `0x${string}`;
  proof: `0x${string}`;
};

/** Decode `confidentialTransfer(address,bytes32,bytes)` when calldata matches the confidential token ABI. */
export function tryDecodeConfidentialTransferCalldata(
  data: `0x${string}` | string | null | undefined
): ConfidentialTransferDecoded | null {
  if (!data || typeof data !== 'string' || data.length < 10 || !data.startsWith('0x')) return null;
  try {
    const decoded = decodeFunctionData({
      abi: CONF_TOKEN_ABI,
      data: data as `0x${string}`,
    });
    if (decoded.functionName !== 'confidentialTransfer') return null;
    const args = decoded.args as readonly [`0x${string}`, `0x${string}`, `0x${string}`];
    return {
      recipient: args[0],
      encryptedAmountHandle: args[1],
      proof: args[2],
    };
  } catch {
    return null;
  }
}

/** Extract `bytes32` amount handle from `confidentialTransfer` calldata (Safe tx `data` field). */
export function parseConfidentialTransferHandleFromCalldata(data: `0x${string}`): `0x${string}` | null {
  return tryDecodeConfidentialTransferCalldata(data)?.encryptedAmountHandle ?? null;
}

/** Calldata for Safe: confidential transfer using a handle already validated by FHEVMMultiSigHelper (empty proof). */
export function encodeConfidentialTransferMultisigCalldata(
  to: `0x${string}`,
  encryptedAmountHandle: `0x${string}`
): `0x${string}` {
  return encodeFunctionData({
    abi: CONF_TOKEN_ABI,
    functionName: 'confidentialTransfer',
    args: [to, encryptedAmountHandle, '0x'],
  });
}
