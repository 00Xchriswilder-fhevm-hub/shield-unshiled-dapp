#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const TEMPLATE_DIR = path.join(__dirname, '..', 'template');

function parseArgs() {
  const args = process.argv.slice(2);
  const force = args.includes('--force') || args.includes('-f');
  const noInstall = args.includes('--no-install');
  const target = args.find((a) => !a.startsWith('-')) || 'shield-unshield-app';
  return { target, force, noInstall };
}

function copyRecursive(src, dest, force) {
  if (!fs.existsSync(src)) {
    console.error('Template not found at', src);
    process.exit(1);
  }
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest, { recursive: true });
    }
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry), force);
    }
  } else {
    if (fs.existsSync(dest) && !force) return;
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

function main() {
  const { target, force, noInstall } = parseArgs();
  const targetPath = path.resolve(process.cwd(), target);

  if (fs.existsSync(targetPath) && fs.readdirSync(targetPath).length > 0 && !force) {
    console.error(`Directory "${target}" already exists and is not empty. Use --force to overwrite.`);
    process.exit(1);
  }

  console.log('Creating Shield/Unshield dApp in', targetPath);
  if (!fs.existsSync(targetPath)) {
    fs.mkdirSync(targetPath, { recursive: true });
  }
  copyRecursive(TEMPLATE_DIR, targetPath, force);
  console.log('Template copied.');

  if (!noInstall) {
    console.log('Running npm install...');
    try {
      execSync('npm install', { cwd: targetPath, stdio: 'inherit' });
    } catch (e) {
      console.warn('npm install failed. Run "npm install" in the project folder manually.');
    }
  }

  console.log('\nDone! Next steps:\n');
  console.log(`  cd ${target}`);
  console.log('  cp .env.example .env');
  console.log('  # Edit .env: set VITE_MAINNET=true for mainnet, or set Sepolia contract addresses for testnet.');
  console.log('  # See README.md for full environment and mainnet/testnet docs.');
  console.log('  npm run dev');
  console.log('\n  Deploy your own confidential wrapper + mock tokens (for testing):');
  console.log(`  cd ${target}/contracts`);
  console.log('  npm install --legacy-peer-deps');
  console.log('  npm run compile');
  console.log('  npm run deploy:local   # Hardhat + mocks, or deploy:sepolia for Sepolia');
  console.log('  # Paste the printed addresses into the app .env, then run the app.\n');
}

main();
