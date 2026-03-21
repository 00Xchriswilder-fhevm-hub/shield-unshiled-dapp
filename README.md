# Shield / Unshield dApp

A reference dApp and scaffold for the **Zama ecosystem** that lets users **shield** (wrap) and **unshield** (unwrap) **USDC ↔ cUSDC** and **USDT ↔ cUSDT**, perform **confidential transfers**, and run **confidential multisig flows** (Gnosis Safe + Zama helper / ACL). It uses the **ERC-7984** confidential token standard and is a practical foundation for builders who are new to Zama.

**This file (`README.md` at the repo root) is the main documentation** for the `shield-unshield-dapp` project. It consolidates what used to live only under `frontend/README.md`, plus repo layout and where each part of the code lives.

---

## Why this repo?

- **For users:** Wrap public USDC/USDT into confidential tokens (cUSDC/cUSDT), send them privately, unwrap back to public tokens, and (optionally) spend from a multisig Safe using Zama’s helper + ACL flow.
- **For developers:** A working example and npm scaffold to add shield/unshield + confidential transfers + multisig to your app without starting from zero.

---

## Install and run (npm scaffold)

Use the npm package to scaffold a new project:

```bash
npx create-shield-unshield-dapp my-app
cd my-app
cp .env.example .env
# Edit .env: set VITE_MAINNET=true for mainnet, or set Sepolia contract addresses for testnet
npm install
npm run dev
```

See the [create-shield-unshield-dapp](packages/create-shield-unshield-dapp/README.md) package README for CLI options. Run `npm run copy-template` inside that package to sync `template/` from `frontend/` and `contracts/` before publishing.

---

## Develop in this repository

All day-to-day app work happens under **`frontend/`**:

```bash
cd frontend
npm install
cp .env.example .env
# Edit .env (see [Environment variables](#environment-variables))
npm run dev
```

---

# Developer guide (ERC-7984, flows, multisig, env)

The sections below are the full developer guide for the Vite/React app (formerly the standalone `frontend/README.md`).

A reference dApp for the **Zama ecosystem**: wrap and unwrap **USDC ↔ cUSDC** and **USDT ↔ cUSDT**, and **transfer** confidential tokens. Supports **Ethereum Mainnet** and **Sepolia** testnet. Built on **ERC-7984** (confidential token standard) and **@zama-fhe/relayer-sdk** (Relayer V2 routes). Use it as a foundation or guide when implementing confidential tokens in your own project.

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

## Confidential multisig transfer (Gnosis Safe + Zama)

This app includes a **Multisig** page (`/multisig`) that follows Zama’s recommended flow for **confidential transfers from a multisig** (e.g. Gnosis Safe): encrypt against the official **FHEVM multisig helper**, grant access on the helper and on the **ACL** contract, then have the **Safe** execute `confidentialTransfer(recipient, handle, 0x)` with an **empty proof** (the helper has already validated the encrypted amount).

**Important:** At least one step (encrypt + helper ACL + token ACL) is signed by an **owner EOA**. The final transfer is a **Safe transaction** that you create in the Safe UI (Transaction Builder) or via the in-app Safe SDK when `VITE_SAFE_API_KEY` is set.

### What you need before you start

| Requirement | Notes |
|---------------|--------|
| **Network** | **Sepolia** is the intended test network (deployed helper + ACL addresses match Zama docs). Use `VITE_MAINNET=false` in `.env`. |
| **A Gnosis Safe on Sepolia** | The Safe holds the **confidential** balance (cUSDC / cUSDT), not the multisig logic from this repo—the Safe is your on-chain “wallet”. |
| **Owner wallets** | Safe **owners** should be normal EOAs (MetaMask, etc.). One of them runs this dApp for steps 1–3. |
| **cUSDC or cUSDT in the Safe** | The multisig must already have a confidential balance. Typical path: an owner uses the **Home** page to wrap test USDC/USDT, then uses **Send** to `confidentialTransfer` to the **Safe address**, or wraps with `to = Safe`. |
| **Environment** | `.env` must include valid Sepolia `VITE_CONF_USDC_ADDRESS` / `VITE_CONF_USDT_ADDRESS` (and underlying tokens). Optional overrides: see [Multisig-related environment variables](#multisig-related-environment-variables). |

### 1. Create and configure a Safe on Sepolia

1. Open **[Safe{Wallet}](https://app.safe.global/)** and connect with an EOA you control.
2. Switch the app to **Ethereum Sepolia** (chain id `11155111`).
3. **Create a new Safe** (or use an existing Sepolia Safe):
   - **Add owners:** Enter each co-owner’s **Ethereum address** (0x…). These are the addresses that will sign proposals. You can add several owners now or adjust later according to Safe’s settings (adding owners may require existing owner approval).
   - **Set threshold:** e.g. **2-of-3** means any transaction needs **2** signatures out of **3** owners. Pick values that match how you want to test (for solo testing, **1-of-1** is simplest).
4. Complete the deployment flow and **copy the Safe address** (you will paste it into the Multisig page as “Safe address”).

**Testing tip:** For a quick end-to-end test, a **1-of-1** Safe with only your wallet as owner avoids coordinating multiple signers; you can still go through encrypt → helper → ACL → Safe execution to validate the flow.

### 2. Fund the Safe with confidential tokens

The multisig transfer spends **cUSDC** or **cUSDT** that belongs to the **Safe address**.

1. Connect the same wallet you use as a Safe owner (or any wallet with underlying test USDC/USDT).
2. On the **Home** page, **wrap** USDC or USDT. If you want the confidential balance to sit on the Safe, either:
   - **Wrap with recipient = Safe:** use the wrap flow if your UI supports setting `to` to the Safe (this app wraps to the connected account by default—then use **Send** below), or  
   - **Send cUSDC/cUSDT to the Safe:** after wrapping to your EOA, use the **Send** section to confidential-transfer to the **Safe address**.
3. Wait for transactions to confirm. The Safe now has an encrypted balance you can spend via the multisig flow.

### 3. Install and run the dApp

```bash
cd frontend
npm install
cp .env.example .env
# Edit .env: Sepolia USDC/cUSDC/USDT/cUSDT addresses, VITE_MAINNET=false
npm run dev
```

Open the printed URL (e.g. `http://localhost:5173`), connect a wallet that is a **Safe owner**, and ensure the wallet network is **Sepolia**.

### 4. Run the Multisig flow (step by step)

Go to **Multisig** in the header (or open `/multisig`).

| Step | What you do | What happens |
|------|----------------|---------------|
| **Prepare** | Choose **cUSDC** or **cUSDT**, enter the **Safe address**, **recipient** (gets the confidential transfer), and **amount** (use token decimals, e.g. `1.5` = 1.5 USDC if 6 decimals). | — |
| **1. Encrypt amount** | Click **Encrypt amount**. | The app encrypts the amount for the **FHEVM multisig helper** contract (not the token). You get an encrypted **handle** and proof material for the next txs. |
| **2. Allow on helper** | Choose **Gnosis Safe** (or **Custom owners** for non-Safe multisigs). Click **Allow on helper**. | Your EOA submits `allowForSafeMultiSig` (or `allowForCustomMultiSigOwners` with a comma-separated owner list). This ties the handle to the Safe and owners. |
| **3. ACL allow (token)** | Click **ACL allow (token)**. | Your EOA calls `allow(handle, confidentialToken)` on the **ACL proxy** so the token contract can use that handle when the Safe executes the transfer. |
| **4. Safe transaction** | Copy the **calldata** (and optional **Open Safe Transaction Builder** link). In Safe: **New transaction → Transaction Builder**, set **Enter address** = your **confidential token** address (`VITE_CONF_USDC_ADDRESS` or `VITE_CONF_USDT_ADDRESS`), paste **calldata**, **Review** and collect signatures until the threshold is met, then **Execute**. | The Safe calls `confidentialTransfer(to, encryptedHandle, 0x)` **from the Safe**, moving confidential balance from the Safe to the recipient. |
| **5. Verify (optional)** | Click **Decrypt handle** before or after Safe votes. | Any owner can decrypt the same handle against the **confidential token** contract to verify the cleartext amount (matches Zama’s verification step). |

**Order matters:** Complete **step 2** and **step 3** before executing the Safe tx. If something fails, check Sepolia explorers for the helper and ACL addresses shown at the bottom of the Multisig page.

### 5. Custom multisig (not Gnosis Safe)

If your multisig is **not** a Safe (e.g. another contract), select **Custom owners**, enter the **multisig contract address**, and list **all owner EOAs** (comma-separated). Step 2 uses `allowForCustomMultiSigOwners` instead of `allowForSafeMultiSig`. You are responsible for matching the list to your real on-chain config. **Gnosis Safe** is the only mode that uses the Safe SDK and Transaction Service in-app; **Custom owners** is not the Safe app—you execute calldata with your own workflow (governance, custom multisig, etc.).

### Multisig-related environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `VITE_SEPOLIA_FHEVM_MULTISIG_HELPER` | No | Default: Zama’s Sepolia helper. Override only if you redeploy. |
| `VITE_MAINNET_FHEVM_MULTISIG_HELPER` | No | Default: Zama’s mainnet helper. Used when `VITE_MAINNET=true`. |
| `VITE_SEPOLIA_ACL_PROXY` | No | Default: Sepolia ACL **proxy** (the address you call for `allow`). |
| `VITE_MAINNET_ACL_PROXY` | Yes for multisig on **mainnet** | Mainnet ACL proxy; multisig + ACL UI needs this when not on Sepolia. |
| `VITE_SAFE_API_KEY` | Yes for **in-app** Safe Propose / Sign / Execute | Free key from [developer.safe.global](https://developer.safe.global/). Without it, use copy-calldata + **Open Safe (backup)**. |

---

## Features (summary)

- **Wrap (shield):** USDC → cUSDC, USDT → cUSDT (approve + one tx).
- **Unwrap (unshield):** cUSDC → USDC, cUSDT → USDT (two-step: unwrap tx → relayer proof → finalizeUnwrap tx).
- **Transfer:** Send cUSDC or cUSDT confidentially (one tx).
- **Multisig:** Zama helper + ACL + optional Safe Transaction Service (`/multisig`): **Propose**, **Sign**, **Execute** with `VITE_SAFE_API_KEY`, or manual Safe UI via backup link. **Safe history** lists recent txs (method names decoded locally for Zama contracts when the Safe API has no ABI). **Explorer links** use Etherscan for reliability.

---

## Prerequisites

- Node.js 18+
- A wallet (e.g. MetaMask, Rainbow) on the network you use (Mainnet or Sepolia).

---

## Quick start (from `frontend/`)

1. Install dependencies:

   ```bash
   cd frontend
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
| `VITE_SEPOLIA_ACL_PROXY`, `VITE_MAINNET_ACL_PROXY`, `VITE_*_FHEVM_MULTISIG_HELPER` | No | See [Multisig-related environment variables](#multisig-related-environment-variables) (defaults match Zama deployments). |

---

## Where to get Sepolia addresses

Obtain the USDC, cUSDC, USDT, and cUSDT contract addresses from your deployment or from Zama/contract documentation. The app does not ship valid default addresses for Sepolia.

**Testing with your own contracts:** Use the `contracts/` folder (ERC-7984 wrapper + mocks + Hardhat). Deploy with `npm run deploy:local` or `npm run deploy:sepolia` under `contracts/` and paste the printed addresses into `frontend/.env`. See [contracts/README.md](contracts/README.md).

---

## Contract structure (`contracts/` folder)

The **contracts/** folder is a Hardhat project so you can deploy your own ERC-7984 wrappers and test tokens.

| Path | Description |
|------|--------------|
| `contracts/contracts/ConfidentialTokenWrapper.sol` | ERC-7984 wrapper. Wraps any ERC-20 into a confidential token with `wrap`, `unwrap`, `finalizeUnwrap`, `confidentialTransfer`. |
| `contracts/contracts/test/MockUSDC.sol` | Mock ERC-20 (6 decimals, `mint`) for **local testing only**. |
| `contracts/contracts/test/MockUSDT.sol` | Mock ERC-20 (6 decimals, `mint`) for **local testing only**. |
| `contracts/scripts/deploy-local.ts` | Deploys mocks + two wrappers (cUSDC, cUSDT) on Hardhat network, mints test tokens, prints `.env` lines. |
| `contracts/scripts/deploy-sepolia.ts` | Deploys wrappers on Sepolia using real USDC (and optional USDT). Requires `PRIVATE_KEY` in `contracts/.env`. |
| `contracts/hardhat.config.ts` | Hardhat config (networks: `hardhat`, `sepolia`). |
| `contracts/package.json` | Run `npm install --legacy-peer-deps` then `npm run compile`, `npm run deploy:local`, or `npm run deploy:sepolia`. |

Full setup: **[contracts/README.md](contracts/README.md)**.

---

## Build and preview

From **`frontend/`**:

```bash
npm run build
```

Output is in `frontend/dist/`. To serve locally:

```bash
npm run preview
```

---

## Architecture

- **Frontend only:** No backend or indexer; reads from the chain and uses the Zama relayer for unwrap decryption proof.
- **Contracts:** ERC-7984 confidential token wrappers with `wrap`, `unwrap`, `finalizeUnwrap`, and `confidentialTransfer`.
- **Two token pairs:** USDC/cUSDC and USDT/cUSDT; on testnet you supply all four addresses via env; on mainnet they are built-in.
- **Multisig:** `@safe-global/api-kit` / protocol-kit when `VITE_SAFE_API_KEY` is set; calldata and addresses from `frontend/src/lib/safeMultisig.ts` and `multisig.ts`.

---

## Repository layout (top level)

| Path | Purpose |
|------|---------|
| **`frontend/`** | **Vite + React app** — run `npm install` / `npm run dev` here. Main UI: Home (shield/unshield), `/multisig`. |
| **`contracts/`** | **Hardhat** — ERC-7984 wrapper, mocks, deploy scripts for local and Sepolia. |
| **`packages/create-shield-unshield-dapp/`** | **npm CLI** — `npx create-shield-unshield-dapp`; copies `template/` to new projects. |
| **`packages/shield-unshield-sdk/`** | SDK package (see its `package.json`). |
| **`mainnet-app/`** | Notes only (e.g. `MAINNET-RELAYER-SETUP.md`) for mainnet relayer setup. |
| **`TWEET.md`** | Optional marketing copy. |

---

## Frontend source (`frontend/src/`)

| Path | Role |
|------|------|
| `main.tsx` | App entry; providers (wallet, FHEVM), router, toasts. |
| `App.tsx` | Routes: `/` → `ShieldUnshieldPage`, `/multisig` → `MultisigPage`. |
| `components/AppLayout.tsx` | Header, nav (Home / Multisig), Rainbow `ConnectButton`. |
| `components/ui/*` | `Button`, `Input`, `Card`, `Badge`. |
| `pages/ShieldUnshieldPage.tsx` | Wrap, unwrap, confidential send. |
| `pages/MultisigPage.tsx` | Encrypt → helper → ACL → Safe tx; co-signer mode; Safe history tab. |
| `lib/contracts.ts` | Chain IDs, env-driven addresses, ABIs (token, ACL, helper). |
| `lib/multisig.ts` | Encode/decode `confidentialTransfer` calldata for multisig. |
| `lib/safeMultisig.ts` | Safe API kit: propose/confirm/execute, pending txs, history, method decode fallbacks, Etherscan URLs. |
| `lib/utils.ts` | Shared helpers (formatting, errors). |
| `hooks/useWrapToken.ts`, `useUnwrapToken.ts`, `useConfidentialTransfer.ts`, `useConfidentialBalance.ts` | Token flows. |
| `hooks/useFhevmEncrypt.ts`, `useFhevmDecrypt.ts` | FHE encrypt/decrypt via relayer SDK. |
| `hooks/useMultisigTransferFlow.ts` | Multisig step state and writes. |
| `providers/WalletProvider.tsx` | Wagmi + RainbowKit. |
| `providers/FhevmProvider.tsx`, `FhevmContext.tsx`, `useFhevmContext.ts` | Zama relayer / FHEVM client. |

---

## Deploy your own contracts for testing

```bash
cd contracts
npm install
cp .env.example .env
# For Sepolia: set PRIVATE_KEY to a funded wallet
npm run compile
npm run deploy:sepolia   # or deploy:local for Hardhat network
```

Copy the printed addresses into **`frontend/.env`**, then run the frontend.

---

## License

MIT.
