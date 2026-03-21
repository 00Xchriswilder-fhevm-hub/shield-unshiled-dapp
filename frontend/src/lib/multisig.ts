import { encodeFunctionData } from 'viem';
import { CONF_TOKEN_ABI } from './contracts';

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
