import {
  EncryptionFailedError,
  matchZamaError,
  type ZamaError,
  type InsufficientConfidentialBalanceError,
  type InsufficientERC20BalanceError,
  type RelayerRequestFailedError,
  type TransactionRevertedError,
  type ConfigurationError,
} from '@zama-fhe/sdk';

/** Match confidential-shield-app `ShieldUnshieldFlow` error strings for Zama mutations. */
export function zamaHumanizeError(err: unknown): string {
  if (err instanceof EncryptionFailedError) {
    return 'Encryption failed — please retry.';
  }
  if (!(err instanceof Error)) return 'Something went wrong.';
  const m = matchZamaError(err, {
    SIGNING_REJECTED: () => 'You rejected the wallet request.',
    ENCRYPTION_FAILED: () => 'Encryption failed — please retry.',
    INSUFFICIENT_ERC20_BALANCE: (e: ZamaError) => {
      const x = e as InsufficientERC20BalanceError;
      return `Not enough public tokens (have ${x.available}, need ${x.requested}).`;
    },
    INSUFFICIENT_CONFIDENTIAL_BALANCE: (e: ZamaError) => {
      const x = e as InsufficientConfidentialBalanceError;
      return `Not enough confidential balance (have ${x.available}, need ${x.requested}).`;
    },
    RELAYER_REQUEST_FAILED: (e: ZamaError) => {
      const x = e as RelayerRequestFailedError;
      const code = x.statusCode != null ? ` (${String(x.statusCode)})` : '';
      return `Relayer request failed${code}. Start relayer-web-proxy locally (see .env.example) or set VITE_RELAYER_WEB_ORIGIN for your deployed proxy.`;
    },
    TRANSACTION_REVERTED: (e: ZamaError) =>
      `Transaction reverted: ${(e as TransactionRevertedError).message}`,
    CONFIGURATION: (e: ZamaError) =>
      `Configuration error: ${(e as ConfigurationError).message}`,
    _: () => err.message,
  });
  return m ?? err.message;
}
