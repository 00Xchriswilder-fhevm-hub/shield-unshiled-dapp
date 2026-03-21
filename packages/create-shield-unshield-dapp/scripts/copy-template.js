const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..', '..');
const FRONTEND_DIR = path.join(ROOT, 'frontend');
const CONTRACTS_DIR = path.join(ROOT, 'contracts');
const TEMPLATE_DIR = path.join(__dirname, '..', 'template');

const EXCLUDE = new Set(['node_modules', '.env', '.git', 'package-lock.json', 'artifacts', 'cache', 'types', 'coverage', 'fhevmTemp']);

function copyRecursive(src, dest, exclude) {
  if (!fs.existsSync(src)) return false;
  const stat = fs.statSync(src);
  const base = path.basename(src);
  if (exclude.has(base)) return true;
  if (stat.isDirectory()) {
    if (!fs.existsSync(dest)) {
      fs.mkdirSync(dest, { recursive: true });
    }
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry), exclude);
    }
  } else {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
  return true;
}

if (require.main === module) {
  console.log('Syncing frontend to template...');
  if (fs.existsSync(TEMPLATE_DIR)) {
    fs.rmSync(TEMPLATE_DIR, { recursive: true });
  }
  if (!copyRecursive(FRONTEND_DIR, TEMPLATE_DIR, EXCLUDE)) {
    console.error('Frontend not found at', FRONTEND_DIR);
    process.exit(1);
  }
  if (fs.existsSync(CONTRACTS_DIR)) {
    console.log('Syncing contracts to template/contracts...');
    copyRecursive(CONTRACTS_DIR, path.join(TEMPLATE_DIR, 'contracts'), EXCLUDE);
  }
  console.log('Done. Template at', TEMPLATE_DIR);
}
