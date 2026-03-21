# Shield / Unshield — contracts

ERC-7984 confidential token **wrapper** and **mock tokens** for local and Sepolia testing. New to Zama? Deploy these to get your own cUSDC/cUSDT and point the frontend at them.

## What’s here

- **ConfidentialTokenWrapper.sol** — Wraps any ERC-20 (e.g. USDC, USDT) into an ERC-7984 confidential token (wrap, unwrap, finalizeUnwrap, confidentialTransfer). Same pattern as the payroll app’s `ConfidentialPayrollToken`.
- **MockUSDC.sol / MockUSDT.sol** — Simple ERC-20 mocks (6 decimals, `mint`) for **local testing only**. Do not use on mainnet.
- **deploy-local.ts** — Deploys mocks + two wrappers on Hardhat network, mints test tokens to deployer, prints addresses for frontend `.env`.
- **deploy-sepolia.ts** — Deploys wrappers on Sepolia using real USDC (and optional USDT). You need a funded Sepolia wallet.

## Prerequisites

- Node.js 20+
- For Sepolia: a funded Sepolia account (set `PRIVATE_KEY` in `.env`).

## Setup

```bash
cd contracts
npm install --legacy-peer-deps
cp .env.example .env
# Edit .env: set PRIVATE_KEY for Sepolia deploys
```

(Use `--legacy-peer-deps` because of a peer dependency between `@openzeppelin/confidential-contracts` and `@fhevm/solidity`.)

## Compile

```bash
npm run compile
```

## Deploy for local testing (Hardhat network)

Deploys MockUSDC, MockUSDT, and two ConfidentialTokenWrappers (cUSDC, cUSDT), then mints 1M of each mock to the deployer.

```bash
npm run deploy:local
```

Copy the printed addresses into the **frontend** `.env` (see script output). To use the frontend against this local chain, you must run a local node (e.g. `npx hardhat node`) in another terminal and point the frontend at it; the app’s testnet mode expects Sepolia by default, so you may need to add the Hardhat network (chainId 31337) to your wallet and use the same mnemonic.

## Deploy to Sepolia

Uses **real USDC** on Sepolia. Optionally set `USDT_SEPOLIA` in `.env` if you have a USDT contract on Sepolia; otherwise only cUSDC is deployed.

```bash
npm run deploy:sepolia
```

Copy the printed addresses into the **frontend** `.env`:

- `VITE_MAINNET=false`
- `VITE_USDC_ADDRESS=...`
- `VITE_CONF_USDC_ADDRESS=...`
- `VITE_USDT_ADDRESS=...` (or leave zero if you didn’t deploy cUSDT)
- `VITE_CONF_USDT_ADDRESS=...`

Then run the frontend (`npm run dev` in the frontend folder), connect your wallet to Sepolia, and use the dApp.

## Contract overview (ERC-7984)

- **ConfidentialTokenWrapper** extends OpenZeppelin’s `ERC7984ERC20Wrapper` and Zama’s `ZamaEthereumConfig`. It:
  - **wrap(to, amount)** — Pulls underlying from caller, mints confidential balance to `to`.
  - **unwrap(from, to, encryptedAmount, inputProof)** — Burns confidential balance, emits `UnwrapRequested`; relayer produces decryption proof.
  - **finalizeUnwrap(burntAmount, cleartext, decryptionProof)** — Verifies proof and sends underlying to receiver.
  - **confidentialTransfer(to, encryptedAmount, inputProof)** — Transfers confidential balance; amount stays encrypted.

The frontend README has a longer explanation of the token standard and the wrap/unwrap/finalize flow.

## License

MIT (contracts); BSD-3-Clause for code that follows the Zama/OpenZeppelin confidential-contracts pattern.
