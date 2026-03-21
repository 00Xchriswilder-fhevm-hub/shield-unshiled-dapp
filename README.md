# Shield / Unshield dApp

A reference dApp and scaffold for the **Zama ecosystem** that lets users **shield** (wrap) and **unshield** (unwrap) **USDC ↔ cUSDC** and **USDT ↔ cUSDT**, and perform **confidential transfers**. It uses the **ERC-7984** confidential token standard and is a practical foundation for builders who are new to Zama and want to add confidential tokens to their projects.

## Why this repo?

- **For users:** Wrap public USDC/USDT into confidential tokens (cUSDC/cUSDT), send them privately, then unwrap back to public tokens.
- **For developers:** A working example and npm scaffold to add shield/unshield + confidential transfers to your app without starting from zero. The code explains how ERC-7984 wrapping, unwrapping, and finalization work.

## Install and run (recommended)

Use the npm package to scaffold a new project:

```bash
npx create-shield-unshield-dapp my-app
cd my-app
cp .env.example .env
# Edit .env: set VITE_MAINNET=true for mainnet, or set Sepolia contract addresses for testnet
npm install
npm run dev
```

See the [create-shield-unshield-dapp](packages/create-shield-unshield-dapp/README.md) package README for CLI options. The scaffolded project includes a [detailed README](frontend/README.md) with the token standard, wrap/unwrap/finalize flows, environment variables, and mainnet/testnet setup.

## Repo layout

- **frontend/** — Source of truth for the app. Run from here when developing in this repo. Contains the full reference implementation and documentation.
- **contracts/** — ERC-7984 wrapper (from payroll pattern), MockUSDC/MockUSDT, and Hardhat deploy scripts for **local** and **Sepolia** testing. New to Zama? Deploy your own tokens and wrappers and point the frontend at them. See [contracts/README.md](contracts/README.md).
- **packages/create-shield-unshield-dapp/** — npm scaffold package. Run `npm run copy-template` there to sync `template/` from `frontend/` and `contracts/` before publishing.

## Develop in this repo

```bash
cd frontend
npm install
cp .env.example .env
# Edit .env (see frontend/README.md)
npm run dev
```

Full docs: [frontend/README.md](frontend/README.md) — quick start, ERC-7984 overview, wrap/unwrap/finalize flow, env vars, and build.

## Deploy your own contracts for testing

If you want to test with **your own** underlying tokens and confidential wrappers (e.g. on Sepolia or a local Hardhat network), use the **contracts** folder:

```bash
cd contracts
npm install
cp .env.example .env
# For Sepolia: set PRIVATE_KEY to a funded wallet
npm run compile
npm run deploy:sepolia   # or deploy:local for Hardhat network
```

Copy the printed addresses into the frontend `.env`, then run the frontend and connect your wallet. See [contracts/README.md](contracts/README.md) for details.

## License

MIT.
