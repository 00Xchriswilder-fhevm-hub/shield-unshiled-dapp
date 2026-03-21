# Tweet copy — Shield/Unshield dApp for Zama

Use as a thread (one block = one tweet) or adapt for LinkedIn/long-form.

---

**Tweet 1 (hook)**  
New in the Zama ecosystem: an npm package so your app can let users shield & unshield USDC/USDT and use confidential transfers—without starting from zero. Built on ERC-7984. 🧵

**Tweet 2 (who it’s for)**  
If you’re new to Zama or want to add confidential tokens to your product: this scaffold is a foundation guide. One command, a full dApp, and a README that explains the token standard and how wrap → unwrap → finalize really work.

**Tweet 3 (what you get)**  
• Wrap (shield): USDC → cUSDC, USDT → cUSDT  
• Unwrap (unshield): two-step flow (unwrap tx → Zama relayer proof → finalizeUnwrap)  
• Confidential transfer: send cUSDC/cUSDT with amounts hidden on-chain  

**Tweet 4 (how it works)**  
ERC-7984 = confidential token standard. You have an underlying (USDC/USDT) and a wrapper (cUSDC/cUSDT). Wrap locks underlying and mints confidential balance. Unwrap burns confidential balance; the contract needs a decryption proof from the relayer before it releases the underlying—that’s why it’s two steps.

**Tweet 5 (CTA)**  
Try it:  
npx create-shield-unshield-dapp my-app  

Docs and flow details are in the scaffolded README. Mainnet + Sepolia.  
https://www.npmjs.com/package/create-shield-unshield-dapp  

#Zama #FHE #ConfidentialTokens #ERC7984 #web3

---

**Single long post (e.g. LinkedIn or paste)**  
New in the Zama ecosystem: an npm package for projects that want to let users shield and unshield USDC/USDT and use confidential transfers. If you’re new to Zama or implementing ERC-7984, this scaffold is a foundation guide—one command gives you a full dApp and a README that explains the token standard and how wrapping, unwrapping, and finalize unwrap work. You get wrap (USDC → cUSDC, USDT → cUSDT), two-step unwrap (unwrap tx → Zama relayer decryption proof → finalizeUnwrap to receive USDC/USDT), and confidential transfer (amounts hidden on-chain). Run: npx create-shield-unshield-dapp my-app — then check the scaffolded README for env vars and mainnet vs Sepolia. https://www.npmjs.com/package/create-shield-unshield-dapp
