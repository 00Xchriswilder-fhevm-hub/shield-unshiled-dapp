# Confidential Safe (shield-unshield-dapp)

React + Vite app for **ERC-7984 confidential tokens** on **Gnosis Safe** treasuries: shield/unshield, multisig confidential transfers, Safe balance decryption, delegated decryption, and in-app Safe Transaction Service (propose / sign / execute) without opening Safe Wallet for every step.

**Networks:** Ethereum mainnet (`VITE_MAINNET=true`) or Sepolia (default).

**Related repo services (not in this folder):**

| Path | Role |
|------|------|
| `../relayer-web-proxy/` | Browser-facing relayer HTTP proxy (`/api/relayer/{chainId}/v2`); adds API key server-side |
| `../md-files/` | Local Zama protocol guides + React/SDK reference |

---

## Quick start

```bash
cd frontend
cp .env.example .env
# Set VITE_SAFE_API_KEY (https://developer.safe.global/) for multisig + queue features
npm install
npm run dev
```

Run **`relayer-web-proxy`** on port `3001` locally (or set `VITE_RELAYER_WEB_ORIGIN`) so `RelayerWeb` can encrypt/decrypt in the browser.

---

## SDK & dependency stack

| Package | Version (approx.) | Role in this app |
|---------|-------------------|------------------|
| `@zama-fhe/react-sdk` | ^3.0.0 | `ZamaProvider`, hooks: `useShield`, `useUnshield`, `useConfidentialTransfer`, `useEncrypt`, `useAllow`, `useDecryptBalanceAs`, `useDelegationStatus`, etc. |
| `@zama-fhe/sdk` | ^3.0.0 | `RelayerWeb`, `ViemSigner`, delegation contract builders (`delegateForUserDecryptionContract`, `revokeDelegationContract`) |
| `wagmi` + `viem` | ^2.x / ^2.43 | Wallet, RPC reads, `useWriteContract` for helper/ACL txs |
| `@rainbow-me/rainbowkit` | ^2.2 | Connect wallet UI |
| `@safe-global/api-kit` | ^4.0 | Safe Transaction Service: propose, confirm, list pending, history |
| `@safe-global/protocol-kit` | ^6.1 | Build/sign/execute Safe transactions from connected EOA |
| `@tanstack/react-query` | ^5.90 | Safe tx status, pending queue, history polling |
| `react-router-dom` | ^7.11 | Routes / navigation |
| `ethers` | ^6.16 | Transitive / Safe kit compatibility |

**On-chain contracts (configured in `lib/contracts.ts`):**

- **ERC-20** USDC / USDT (underlying)
- **ERC-7984** cUSDC / cUSDT (confidential)
- **ACL proxy** — `allow(handle, token)` for multisig spend + balance decrypt paths
- **FHEVM multisig helper** — `allowForSafeMultiSig` / `allowForCustomMultiSigOwners`
- **ACL (delegation)** — `delegateForUserDecryption` / `revokeDelegationForUserDecryption` (via Safe proposals)

---

## Routes (user-facing)

| Path | Page | Purpose |
|------|------|---------|
| `/` | `LandingPage` | Overview / entry |
| `/assets` | `AssetsPage` | Safe confidential balances (handles), propose ACL for owners, decrypt |
| `/tokens` | `ShieldUnshieldPage` | Wrap, unwrap, EOA confidential send |
| `/transactions` | `MultisigPage` (`view=transfer`) | 4-step confidential Safe transfer + propose/sign/execute |
| `/pending-transactions` | `SafeQueuePage` | Pending STS txs needing your signature |
| `/safe-history` | `MultisigPage` (`view=history`) | Executed/pending Safe history table |
| `/delegated-decrypt` | `DelegatedDecryptPage` | Propose delegation grant/revoke via Safe; decrypt as delegate |

Legacy redirects: `/multisig` → `/transactions`, `/safe-queue` → `/pending-transactions`.

---

## File structure

The repo is a **monorepo** (not only `frontend/`). A full listing (~330 paths, excluding `node_modules` / `dist`) includes:

| Top-level | Role |
|-----------|------|
| `frontend/` | **Confidential Safe UI** (this doc’s main focus) — Vite + React |
| `contracts/` | Hardhat — `ConfidentialTokenWrapper`, mock USDC/USDT, deploy scripts, `artifacts/` + `types/` |
| `packages/shield-unshield-sdk/` | Shared TS helpers (`contracts.ts`, `flows.ts`) |
| `packages/create-shield-unshield-dapp/` | Scaffold CLI + `test-app/` template |
| `docs/` | Additional project docs (if present) |

```
shield-unshield-dapp/
├── README.md                          ← this file
├── contracts/                         ← Hardhat / fhEVM (see contracts/README.md)
│   ├── contracts/ConfidentialTokenWrapper.sol
│   ├── contracts/test/MockUSDC.sol, MockUSDT.sol
│   ├── scripts/deploy-local.ts, deploy-sepolia.ts
│   ├── hardhat.config.ts
│   └── artifacts/, types/             ← compiled output (large; usually gitignored partially)
├── packages/
│   ├── shield-unshield-sdk/           ← reusable SDK surface
│   └── create-shield-unshield-dapp/   ← generator + test-app
└── frontend/
    ├── .env.example                   ← VITE_* contract addresses, Safe API key, relayer origin
    ├── index.html                     ← SPA shell
    ├── package.json
    ├── vite.config.ts                 ← COOP/COEP headers for RelayerWeb WASM; SPA 404 copy
    ├── public/
    │   └── approval-delegation-off-outline.svg   ← nav icon for Delegated decrypt
    └── src/
        ├── main.tsx                   ← Provider tree: Theme → Wallet → Zama → App
        ├── App.tsx                    ← React Router routes
        ├── index.css                  ← Global / design tokens
        ├── vite-env.d.ts
        │
        ├── providers/
        │   ├── WalletProvider.tsx     ← wagmi + RainbowKit (mainnet + Sepolia)
        │   └── ZamaSdkProvider.tsx    ← ViemSigner + RelayerWeb + ZamaProvider TTL/storage
        │
        ├── theme/
        │   └── ThemeProvider.tsx      ← Light/dark mode
        │
        ├── pages/
        │   ├── LandingPage.tsx
        │   ├── AssetsPage.tsx         ← Safe balance handles + ACL propose + userDecrypt
        │   ├── ShieldUnshieldPage.tsx ← Shield / unshield / EOA confidential transfer
        │   ├── MultisigPage.tsx       ← Confidential Tx wizard + Safe history view
        │   ├── SafeQueuePage.tsx      ← Co-signer queue → deep-link to Confidential Tx
        │   └── DelegatedDecryptPage.tsx
        │
        ├── components/
        │   ├── AppLayout.tsx          ← Sidebar nav, pending badge, outlet
        │   ├── WalletConnectControl.tsx
        │   ├── ThemeModeToggle.tsx
        │   ├── ThemedToaster.tsx
        │   ├── PoweredBySafeZama.tsx
        │   ├── overview/
        │   │   └── OverviewExperience.tsx
        │   └── ui/                    ← Button, Card, Input, Badge
        │
        ├── hooks/
        │   ├── useMultisigTransferFlow.ts    ← wagmi writes: helper + ACL allow
        │   ├── useAclAllowsBalanceDecrypt.ts ← read ACL.isAllowed per owner EOA
        │   └── useSafePendingSignatures.ts   ← STS pending txs for connected owner
        │
        └── lib/
            ├── contracts.ts           ← Addresses, ABIs, chain helpers, ACL/helper getters
            ├── createZamaRelayer.ts   ← RelayerWeb → relayer-web-proxy per chain
            ├── safeMultisig.ts        ← Safe API Kit + Protocol Kit; propose/sign/execute
            ├── multisig.ts            ← Encode/decode confidentialTransfer calldata
            ├── lastMultisigSafe.ts    ← localStorage: last Safe address (shared UX)
            ├── zamaEncryptHex.ts      ← Relayer encrypt result → Solidity hex handles
            ├── zamaHumanizeError.ts   ← User-facing Zama error strings
            └── utils.ts               ← cn, formatAmount, parseAmount, errors
```

**Note:** Token logos (`/usdc.svg`, `/usdt.svg`) are referenced in UI; add them under `frontend/public/` if missing.

---

## File reference (what each module does)

### Entry & shell

| File | Responsibility |
|------|----------------|
| `main.tsx` | Mounts `ThemeProvider` → `WalletProvider` → `ZamaSdkProvider` → `App` + toast |
| `App.tsx` | Declares all routes inside `AppLayout` |
| `AppLayout.tsx` | Sidebar, mobile drawer, pending-signature badge, `Outlet` for pages |

### Providers

| File | Responsibility |
|------|----------------|
| `WalletProvider.tsx` | `WagmiProvider`, `QueryClientProvider`, RainbowKit; RPC from `getRpcUrlForChainId` |
| `ZamaSdkProvider.tsx` | `ViemSigner` (wallet + public client), `createZamaRelayer()`, `ZamaProvider` with IndexedDB session storage; `sessionTTL` ≤ `keypairTTL` (24h) |

### Pages

| File | Responsibility |
|------|----------------|
| `LandingPage.tsx` | Marketing / overview entry |
| `ShieldUnshieldPage.tsx` | Per-token shield, unshield, resume finalize; EOA `useConfidentialTransfer` |
| `MultisigPage.tsx` | **Confidential Tx:** encrypt → helper tx → ACL tx → Safe propose/sign/execute; co-signer mode; optional amount decrypt before sign |
| `SafeQueuePage.tsx` | Lists STS pending txs for connected owner; links to `/transactions?safe=&safeTxHash=&cosigner=1` |
| `AssetsPage.tsx` | Read `confidentialBalanceOf(Safe)`; propose multisig `ACL.allow` per owner; `sdk.allow` + `userDecrypt` |
| `DelegatedDecryptPage.tsx` | Propose ACL delegation grant/revoke via STS; `useDecryptBalanceAs` as delegate |

### `lib/`

| File | Responsibility |
|------|----------------|
| `contracts.ts` | `CONTRACTS`, env overrides, `CONF_TOKEN_ABI`, ACL/helper addresses, `getContractsForChainId` |
| `createZamaRelayer.ts` | `RelayerWeb` transports pointing at `VITE_RELAYER_WEB_ORIGIN` proxy |
| `safeMultisig.ts` | STS + Protocol Kit: `proposeSafeTransaction`, `confirmSafeTransaction`, `executeSafeTransaction`, delegation proposals, balance ACL batch propose, history decode |
| `multisig.ts` | `encodeConfidentialTransferMultisigCalldata(to, handle)` with empty proof; calldata decode helpers |
| `lastMultisigSafe.ts` | `localStorage` key `shield-unshield:lastMultisigSafe` + hook |
| `zamaEncryptHex.ts` | Normalizes encrypt output to `handles[]` + `inputProof` for Solidity |
| `zamaHumanizeError.ts` | Maps relayer/SDK errors to short UI messages |
| `utils.ts` | Tailwind `cn`, amount format/parse, generic error helper |

### Hooks

| File | Responsibility |
|------|----------------|
| `useMultisigTransferFlow.ts` | On-chain: `allowForSafeMultiSig`, `allowForCustomMultiSigOwners`, `aclAllowHandleForToken` |
| `useAclAllowsBalanceDecrypt.ts` | Whether ACL allows connected EOA to decrypt a balance handle |
| `useSafePendingSignatures.ts` | React Query wrapper around STS “pending for signer” |

---

## Architecture (provider & external services)

```mermaid
flowchart TB
  subgraph Browser["Browser"]
    UI[React pages]
    WAGMI[wagmi / viem]
    ZAMA[@zama-fhe/react-sdk ZamaProvider]
    RW[RelayerWeb WASM]
    IDB[(IndexedDB: FHE keypair + session)]
    LS[(localStorage: last Safe)]
    SS[(sessionStorage: safeTxHash)]
  end

  subgraph Wallet["Wallet"]
    MM[MetaMask / Rabby / etc. EIP-1193]
  end

  subgraph OffChain["Off-chain services"]
    STS[Safe Transaction Service API]
    PROXY[relayer-web-proxy]
    ZREL[Zama hosted relayer /v2]
  end

  subgraph Chain["Ethereum L1"]
    SAFE[Gnosis Safe]
    CT[cUSDC / cUSDT ERC-7984]
    ACL[ACL proxy]
    HLP[FHEVM multisig helper]
  end

  UI --> WAGMI --> MM
  UI --> ZAMA --> RW
  ZAMA --> IDB
  UI --> LS
  UI --> SS
  RW --> PROXY --> ZREL
  WAGMI --> Chain
  UI --> STS
  STS --> SAFE
  SAFE --> CT
  SAFE --> ACL
  WAGMI --> HLP
  WAGMI --> ACL
```

---

## Persistence & session memory (what lives where)

```mermaid
flowchart LR
  subgraph Ephemeral["Session / tab"]
    ENC[Encrypted amount handle + proof in React state MultisigPage]
    HASH[safeTxHash in sessionStorage per chain+Safe]
  end

  subgraph Durable["Cross-visit browser storage"]
    LS[last multisig Safe address localStorage]
    IDB1[Zama primary IndexedDB credentials]
    IDB2[Zama wallet session IndexedDB zama-fhe-wallet-session-v1]
  end

  subgraph OffChainQueue["Safe Transaction Service"]
    PEND[Pending multisig proposals + confirmations]
    HIST[Transaction history index]
  end

  ENC --> HLP
  ENC --> ACL
  ENC --> HASH
  HASH --> PEND
  LS --> UI2[Assets / Confidential Tx / Queue]
  IDB1 --> ZAMA[RelayerWeb encrypt/decrypt]
  IDB2 --> ALLOW[EIP-712 allow session]
```

| Store | Key / location | Used for |
|-------|----------------|----------|
| React state | `MultisigPage` | Current encrypt handle, helper/ACL tx hashes, form fields |
| `sessionStorage` | `shield-unshield:safeTxHash:{chainId}:{safe}` | Auto-load Safe tx hash for co-signers |
| `localStorage` | `shield-unshield:lastMultisigSafe` | Shared Safe address across pages |
| IndexedDB (Zama) | Default + `zama-fhe-wallet-session-v1` | FHE keypair, wallet allow signatures |
| STS (remote) | Safe address + `safeTxHash` | Proposals, signatures, execution status |

---

## Flow 1: Confidential Safe transfer (Confidential Tx)

**Goal:** Safe sends **cUSDC/cUSDT** to a recipient; amount stays encrypted on-chain; **threshold owners** sign via STS.

**Not used here:** `setOperator` on the confidential token. The Safe calls `confidentialTransfer` as `msg.sender` after helper + ACL prepared the handle.

```mermaid
sequenceDiagram
  autonumber
  participant O as Safe owner EOA
  participant App as MultisigPage
  participant RW as RelayerWeb
  participant H as FHEVM helper
  participant ACL as ACL proxy
  participant STS as Safe Transaction Service
  participant S as Gnosis Safe
  participant T as cUSDC/cUSDT

  O->>App: Encrypt amount (useEncrypt)
  App->>RW: FHE encrypt euint64
  RW-->>App: handle + inputProof

  O->>App: Submit helper tx
  App->>H: allowForSafeMultiSig(safe, handle, proof)
  H-->>App: mined

  O->>App: Submit ACL tx
  App->>ACL: allow(handle, confidentialToken)
  ACL-->>App: mined

  O->>App: Propose to Safe
  App->>STS: proposeTransaction(confidentialTransfer)
  STS-->>App: safeTxHash

  loop Until threshold
    participant O2 as Other owners
    O2->>STS: confirmTransaction(safeTxHash)
  end

  O->>App: Execute
  App->>S: execTransaction
  S->>T: confidentialTransfer(recipient, handle, emptyProof)
```

**Co-signer path:** Owner B opens `/pending-transactions` or `/transactions?safeTxHash=…&cosigner=1` — skips steps 1–3 in UI; loads calldata from STS; **Sign** → **Execute** only.

---

## Flow 2: Delegated decryption (treasury Safe → delegate EOA)

**Goal:** Safe **delegates** decrypt rights on its confidential balance to another wallet; delegate decrypts after multisig **executes** ACL delegation on-chain.

```mermaid
sequenceDiagram
  autonumber
  participant O as Safe owner EOA
  participant App as DelegatedDecryptPage
  participant STS as Safe Transaction Service
  participant S as Gnosis Safe
  participant ACL as ACL contract
  participant D as Delegate EOA
  participant Z as Zama SDK

  O->>App: Propose delegation grant
  App->>STS: propose → ACL.delegateForUserDecryption(delegate, token, expiry)
  Note over STS,S: Owners sign off-chain; then Execute
  STS->>S: execute
  S->>ACL: delegateForUserDecryption (msg.sender = Safe)

  D->>App: Connect as delegate
  D->>Z: allow(confidential token) if needed
  D->>Z: decryptBalanceAs(delegatorAddress = Safe)
  Z-->>D: cleartext balance
```

**Revoke:** Same STS path with `revokeDelegationForUserDecryption`.

---

## Flow 3: Shield / unshield / EOA confidential send

```mermaid
flowchart LR
  subgraph ShieldUnshield["/tokens ShieldUnshieldPage"]
    A[Approve underlying ERC-20]
    B[shield → cToken balance]
    C[unshield + finalizeUnwrap]
    D[useConfidentialTransfer to recipient]
  end

  A --> B
  B --> C
  B --> D
```

Uses `@zama-fhe/react-sdk` token hooks + optional `useWrapperDiscovery` for wrapper address. Transfers are **direct from connected wallet**, not via Safe.

---

## Flow 4: Assets — decrypt Safe balance

```mermaid
sequenceDiagram
  participant App as AssetsPage
  participant RPC as viem readContract
  participant STS as Safe Transaction Service
  participant S as Gnosis Safe
  participant ACL as ACL proxy
  participant O as Owner EOA
  participant Z as Zama SDK

  App->>RPC: confidentialBalanceOf(Safe)
  RPC-->>App: balance handle

  O->>App: Propose ACL for balance
  App->>STS: batch ACL.allow(handle, eachOwner)
  Note over STS,S: Multisig execute
  S->>ACL: allow per owner

  O->>Z: allow(token) + userDecrypt(handle)
  Z-->>App: cleartext balance display
```

---

## Flow 5: Pending signatures (co-signers)

```mermaid
flowchart TD
  Q[SafeQueuePage / AppLayout badge]
  Q --> STS[getPendingTransactions / getMultisigTransactions]
  STS --> LIST[Txs where connected EOA is owner and not yet confirmed]
  LIST --> LINK["/transactions?safe=&safeTxHash=&cosigner=1"]
  LINK --> SIGN[confirmSafeTransaction]
  SIGN --> EXEC[executeSafeTransaction when threshold met]
```

---

## Environment variables (summary)

See `frontend/.env.example`. Critical keys:

| Variable | Required for |
|----------|----------------|
| `VITE_MAINNET` | `true` = mainnet, else Sepolia |
| `VITE_*_USDC/USDT/CONF_*` | Token contract addresses |
| `VITE_SAFE_API_KEY` | Propose, sign, execute, queue, history, delegation proposals |
| `VITE_MAINNET_ACL_PROXY` | Mainnet multisig ACL + delegation |
| `VITE_RELAYER_WEB_ORIGIN` | Relayer proxy base (default `http://localhost:3001`) |
| `VITE_WALLETCONNECT_PROJECT_ID` | RainbowKit (optional) |

---

## Common pitfalls

1. **New token (e.g. cUSDT) “will fail” on first Safe transfer** — Run the full Confidential Tx pipeline **for that token**: new encrypt → helper → ACL → propose. Handles are per-transfer; USDC steps do not carry over.
2. **`setOperator`** — Only needed for **operator** pattern (`confidentialTransferFrom` / approved spender). This app’s Safe spends use **`confidentialTransfer` from the Safe itself**, not `setOperator`.
3. **Delegation** — On-chain delegator is the **Safe** only **after** the ACL delegation proposal is **executed**; until then `useDelegationStatus` stays inactive.
4. **Relayer** — Browser needs COOP/COEP (configured in `vite.config.ts`) and a reachable `relayer-web-proxy` or CORS-enabled relayer URL.
5. **sessionTTL warning** — `ZamaSdkProvider` sets `sessionTTL === keypairTTL` (86400s) so the SDK does not clamp and log TTL warnings.

---

## Scripts

```bash
cd frontend
npm run dev      # Vite dev server
npm run build    # tsc + production bundle → dist/
npm run preview  # Preview production build
npm run lint     # ESLint
```

---

## Further reading

- Repo copy: `../md-files/guides/` (shield, transfer, operator approvals, configuration)
- [Zama Protocol docs](https://docs.zama.org/protocol/latest)
- [Safe Developer](https://developer.safe.global/) (API key + Transaction Service)
