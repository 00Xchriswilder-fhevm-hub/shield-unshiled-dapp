import { useSyncExternalStore } from 'react';
import { getAddress, isAddress } from 'viem';

/** Shared with Confidential Tx flow — persists last Safe multisig address. */
export const LAST_MULTISIG_SAFE_STORAGE_KEY = 'shield-unshield:lastMultisigSafe';

const listeners = new Set<() => void>();

function subscribeLastMultisigSafe(callback: () => void): () => void {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

function notifyLastMultisigSafeListeners(): void {
  listeners.forEach((cb) => cb());
}

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === LAST_MULTISIG_SAFE_STORAGE_KEY) notifyLastMultisigSafeListeners();
  });
}

export function loadLastMultisigSafe(): `0x${string}` | null {
  try {
    const raw = localStorage.getItem(LAST_MULTISIG_SAFE_STORAGE_KEY);
    if (raw && isAddress(raw)) return getAddress(raw) as `0x${string}`;
  } catch {
    /* ignore */
  }
  return null;
}

export function saveLastMultisigSafe(address: string): void {
  const t = address.trim();
  if (!t || !isAddress(t)) return;
  try {
    localStorage.setItem(LAST_MULTISIG_SAFE_STORAGE_KEY, getAddress(t));
  } catch {
    /* ignore */
  }
  notifyLastMultisigSafeListeners();
}

/** Re-renders when the persisted Safe changes (save, other tab, etc.). */
export function useLastMultisigSafeAddress(): `0x${string}` | null {
  return useSyncExternalStore(subscribeLastMultisigSafe, loadLastMultisigSafe, () => null);
}
