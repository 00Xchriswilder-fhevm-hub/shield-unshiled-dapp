import { decodeFunctionData, encodeFunctionData } from 'viem';
import { CONF_TOKEN_ABI } from './contracts';

/** Extract `bytes32` amount handle from `confidentialTransfer` calldata (Safe tx `data` field). */
export function parseConfidentialTransferHandleFromCalldata(data: `0x${string}`): `0x${string}` | null {
  if (!data || data.length < 10) return null;
  try {
    const decoded = decodeFunctionData({
      abi: CONF_TOKEN_ABI,
      data,
    });
    if (decoded.functionName !== 'confidentialTransfer') return null;
    const args = decoded.args as readonly [string, `0x${string}`, `0x${string}`];
    return args[1];
  } catch {
    return null;
  }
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
