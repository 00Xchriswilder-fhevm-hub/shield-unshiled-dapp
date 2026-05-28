import { type Hex, toHex } from 'viem';

/** Maps RelayerWeb `useEncrypt` byte blobs to `0x…` for contract calldata. */
export function encryptResultToSolidityHex(result: {
  handles: (Uint8Array | Hex | string)[];
  inputProof: Uint8Array | Hex | string;
}): { handles: Hex[]; inputProof: Hex } {
  const toH = (x: Uint8Array | Hex | string): Hex => {
    if (typeof x === 'string' && x.startsWith('0x')) return x as Hex;
    return toHex(x as Uint8Array);
  };
  return {
    handles: result.handles.map(toH),
    inputProof: toH(result.inputProof),
  };
}
