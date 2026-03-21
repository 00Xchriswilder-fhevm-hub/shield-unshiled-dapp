# Shield / Unshield dApp

A reference dApp for the **Zama ecosystem**: wrap and unwrap **USDC ↔ cUSDC** and **USDT ↔ cUSDT**, and **transfer** confidential tokens. Supports **Ethereum Mainnet** and **Sepolia** testnet. Built on **ERC-7984** (confidential token standard). Use it as a foundation or guide when implementing confidential tokens in your own project.

---

## Token standard: ERC-7984

This app uses **ERC-7984** (Confidential Token Standard). In short:

- **Underlying token:** A normal ERC-20 (e.g. USDC, USDT).
- **Confidential wrapper:** A contract that holds the underlying and mints/burns **confidential** balances. On-chain amounts are encrypted (FHE); only the owner and authorized systems can decrypt with a proof.
- **cUSDC / cUSDT:** The confidential versions of USDC and USDT. Balances are stored as encrypted handles; you see your balance by decrypting (e.g. via Zama’s relayer/gateway).

Key contract functions we use:

| Function | Purpose |
|----------|---------|
| `wrap(to, amount)` | Lock underlying (e.g. USDC) in the contract and mint confidential balance for `to`. |
| `unwrap(from, to, encryptedAmount, inputProof)` | Burn confidential balance and request unwrap; the amount is still encrypted until proven. Emits `UnwrapRequested`. |
| `finalizeUnwrap(burntAmount, burntAmountCleartext, decryptionProof)` | Prove the burnt amount to the contract; contract releases that much underlying to the receiver. |
| `confidentialTransfer(to, encryptedAmount, inputProof)` | Transfer confidential balance to `to`; amount stays encrypted on-chain. |
| `confidentialBalanceOf(account)` | Returns an encrypted balance handle (decrypt off-chain to show amount). |

---

## How wrapping works (shield)

**Goal:** Turn public USDC/USDT into confidential cUSDC/cUSDT.

1. **Approve:** User approves the confidential token contract to spend their underlying (USDC or USDT).
2. **Wrap:** User calls `wrap(to, amount)` on the cUSDC/cUSDT contract. The contract:
   - Pulls `amount` of underlying from the user (transferFrom).
   - Mints confidential balance for `to` (the user). On-chain, the amount is stored in encrypted form.
3. **Balance:** The user’s cUSDC/cUSDC balance increases (shown after decrypting the handle). Their USDC/USDT balance decreases.

No relayer needed for wrapping; it’s a single on-chain transaction.

---

## How unwrapping works (unshield) — two steps

**Goal:** Turn confidential cUSDC/cUSDT back into public USDC/USDT.

Unwrap is **two-step** because the contract only holds encrypted amounts. To release the right amount of underlying, the contract must be given a **decryption proof** that matches the burnt confidential amount. The Zama relayer (gateway) produces that proof after the first step.

### Step 1: `unwrap(from, to, encryptedAmount, inputProof)`

1. User chooses amount and the app **encrypts** it (FHE) for the contract, producing an encrypted handle and `inputProof`.
2. User sends a tx calling `unwrap(from, to, encryptedAmount, inputProof)`. The contract:
   - Burns the confidential balance corresponding to that encrypted amount.
   - Emits `UnwrapRequested(receiver, amount)` where `amount` is the encrypted (handle) value.
   - Does **not** send underlying yet — it waits for a decryption proof.
3. The app (or backend) sends the emitted handle to the **Zama relayer**. The relayer decrypts it and returns a **decryption proof**.

### Step 2: `finalizeUnwrap(burntAmount, burntAmountCleartext, decryptionProof)`

1. The app calls `finalizeUnwrap(burntAmount, burntAmountCleartext, decryptionProof)` with:
   - `burntAmount`: the handle from `UnwrapRequested`.
   - `burntAmountCleartext`: the decrypted amount (so the contract can release the right amount).
   - `decryptionProof`: proof from the relayer that the decryption is correct.
2. The contract verifies the proof and sends `burntAmountCleartext` of underlying (USDC/USDT) to the receiver.
3. User’s public USDC/USDT balance increases.

In this app, both steps run in one flow after the user clicks Unwrap/Unshield: we wait for the unwrap tx, get the proof from the relayer, then call `finalizeUnwrap` and wait for that receipt so the UI can refetch balances and show the updated USDC/USDT.

---

## How confidential transfer works

**Goal:** Send cUSDC/cUSDT to another address without revealing the amount on-chain.

1. Sender enters amount and recipient address.
2. The app encrypts the amount (FHE) for the contract, producing an encrypted handle and `inputProof`.
3. User sends a tx: `confidentialTransfer(to, encryptedAmount, inputProof)`. The contract deducts the encrypted amount from the sender and adds it to the recipient’s confidential balance. The amount stays encrypted; no relayer needed.

---

## Features (summary)

- **Wrap (shield):** USDC → cUSDC, USDT → cUSDT (approve + one tx).
- **Unwrap (unshield):** cUSDC → USDC, cUSDT → USDT (two-step: unwrap tx → relayer proof → finalizeUnwrap tx).
- **Transfer:** Send cUSDC or cUSDT confidentially (one tx).

---

## Prerequisites

- Node.js 18+
- A wallet (e.g. MetaMask, Rainbow) on the network you use (Mainnet or Sepolia).

---

## Quick start

1. Install dependencies (if not already done):

   ```bash
   npm install
   ```

2. Copy the example env and edit it:

   ```bash
   cp .env.example .env
   ```

3. Configure for your target network:
   - **Testnet (Sepolia):** Set the four contract addresses in `.env` (see [Environment variables](#environment-variables)).
   - **Mainnet:** Set only `VITE_MAINNET=true` in `.env`; contract addresses are built-in.

4. Run the app:

   ```bash
   npm run dev
   ```

5. Open the URL (e.g. http://localhost:5173), connect your wallet to the correct network (Sepolia or Mainnet), and use the app.

---

## Mainnet vs testnet

| Mode    | Set in `.env`                    | Contract addresses |
|---------|----------------------------------|--------------------|
| Testnet | `VITE_MAINNET=false` or omit     | **Required:** `VITE_USDC_ADDRESS`, `VITE_CONF_USDC_ADDRESS`, `VITE_USDT_ADDRESS`, `VITE_CONF_USDT_ADDRESS` (Sepolia). |
| Mainnet | `VITE_MAINNET=true`              | **Built-in.** Optional: `VITE_MAINNET_RPC_URL`. |

- After changing `.env`, restart the dev server (`npm run dev`) or rebuild (`npm run build`).
- Mainnet: Wrap and transfer work with built-in addresses. Unwrap/decrypt on mainnet may require a relayer API key (contact the Zama team for access).

---

## Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `VITE_MAINNET` | No | Set to `"true"` for Ethereum Mainnet; anything else or unset = Sepolia testnet. |
| `VITE_SEPOLIA_RPC_URL` | No | Sepolia RPC URL (default: public node). |
| `VITE_USDC_ADDRESS` | Yes (testnet) | USDC (underlying) contract on Sepolia. |
| `VITE_CONF_USDC_ADDRESS` | Yes (testnet) | cUSDC (wrapper) contract on Sepolia. |
| `VITE_USDT_ADDRESS` | Yes (testnet) | USDT (underlying) contract on Sepolia. |
| `VITE_CONF_USDT_ADDRESS` | Yes (testnet) | cUSDT (wrapper) contract on Sepolia. |
| `VITE_MAINNET_RPC_URL` | No | Mainnet RPC URL when `VITE_MAINNET=true` (default: public RPC). |
| `VITE_WALLETCONNECT_PROJECT_ID` | No | WalletConnect project ID (optional). |

---

## Where to get Sepolia addresses

Obtain the USDC, cUSDC, USDT, and cUSDT contract addresses from your deployment or from Zama/contract documentation. The app does not ship valid default addresses for Sepolia.

**Testing with your own contracts:** If you have the `contracts/` folder (ERC-7984 wrapper + mocks + Hardhat), you can deploy your own wrappers and mocks for local or Sepolia testing. Run `npm run deploy:local` or `npm run deploy:sepolia` in the `contracts/` directory and paste the printed addresses into this app’s `.env`. See `contracts/README.md` in the same project.

---

## Contract structure (`contracts/` folder)

When you scaffold or clone this project, the **contracts/** folder contains a Hardhat project so you can deploy your own ERC-7984 wrappers and test tokens. Layout:

| Path | Description |
|------|--------------|
| `contracts/contracts/ConfidentialTokenWrapper.sol` | ERC-7984 wrapper (same pattern as Zama payroll). Wraps any ERC-20 into a confidential token with `wrap`, `unwrap`, `finalizeUnwrap`, `confidentialTransfer`. |
| `contracts/contracts/test/MockUSDC.sol` | Mock ERC-20 (6 decimals, `mint`) for **local testing only**. |
| `contracts/contracts/test/MockUSDT.sol` | Mock ERC-20 (6 decimals, `mint`) for **local testing only**. |
| `contracts/scripts/deploy-local.ts` | Deploys mocks + two wrappers (cUSDC, cUSDT) on Hardhat network, mints test tokens, prints `.env` lines. |
| `contracts/scripts/deploy-sepolia.ts` | Deploys wrappers on Sepolia using real USDC (and optional USDT). Requires `PRIVATE_KEY` in `contracts/.env`. |
| `contracts/hardhat.config.ts` | Hardhat config (networks: `hardhat`, `sepolia`). |
| `contracts/package.json` | Run `npm install --legacy-peer-deps` then `npm run compile`, `npm run deploy:local`, or `npm run deploy:sepolia`. |

Full setup and usage: **contracts/README.md**.

---

## Build and preview

```bash
npm run build
```

Output is in `dist/`. To serve locally:

```bash
npm run preview
```

---

## Architecture

- **Frontend only:** No backend or indexer; reads from the chain and uses the Zama relayer for unwrap decryption proof.
- **Contracts:** ERC-7984 confidential token wrappers with `wrap`, `unwrap`, `finalizeUnwrap`, and `confidentialTransfer`.
- **Two token pairs:** USDC/cUSDC and USDT/cUSDT; on testnet you supply all four addresses via env; on mainnet they are built-in.

---

## License

MIT.
