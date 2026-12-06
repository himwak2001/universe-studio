/**
 * Universe Studio — CI Validation Script
 * Checks JS syntax, security guardrails, subpath safety, and local HTML asset links.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const errors = [];

function walkFiles(dir, predicate, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === '.git' || entry.name === 'node_modules' || entry.name === '_site') {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, predicate, out);
    } else if (predicate(full)) {
      out.push(full);
    }
  }
  return out;
}

const jsFiles = walkFiles(path.join(ROOT, 'js'), (f) => f.endsWith('.js'));
const htmlFiles = walkFiles(ROOT, (f) => f.endsWith('.html'));

// 1. JavaScript Syntax Check
for (const file of jsFiles) {
  try {
    execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
  } catch (err) {
    errors.push(`JS syntax error in ${path.relative(ROOT, file)}: ${err.stderr?.toString() || err.message}`);
  }
}

// 2. Secret / Service-Role Key Guardrail
const secretPatterns = [
  /sb_secret_[A-Za-z0-9_-]+/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /(?:service_role_key|serviceRoleKey)\s*[:=]\s*['"][^'"]+['"]/i,
  /eyJ[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{15,}\.[A-Za-z0-9_-]{10,}/
];

for (const file of [...jsFiles, ...htmlFiles]) {
  const rel = path.relative(ROOT, file);
  const content = fs.readFileSync(file, 'utf8');
  for (const pattern of secretPatterns) {
    if (pattern.test(content)) {
      errors.push(`Forbidden secret pattern (${pattern}) found in ${rel}`);
    }
  }
}

// 3. Ensure public pages/services only query `public_*` views
const publicDataFiles = [
  path.join(ROOT, 'js', 'services', 'public.js'),
  ...walkFiles(path.join(ROOT, 'js', 'pages'), (f) => {
    const base = path.basename(f);
    return base === 'home.js' || base.startsWith('public-');
  })
];

for (const file of publicDataFiles) {
  if (!fs.existsSync(file)) continue;
  const rel = path.relative(ROOT, file);
  const content = fs.readFileSync(file, 'utf8');
  const fromMatches = [...content.matchAll(/\.from\(\s*['"]([^'"]+)['"]\s*\)/g)];
  for (const match of fromMatches) {
    if (!match[1].startsWith('public_')) {
      errors.push(`Public module ${rel} queries non-public relation "${match[1]}"`);
    }
  }
}

// 4. Verify GitHub Pages Subpath Safety & Local Asset Links in HTML
for (const file of htmlFiles) {
  const rel = path.relative(ROOT, file);
  const dir = path.dirname(file);
  const content = fs.readFileSync(file, 'utf8');

  // Disallow root-relative href="/..." or src="/..."
  if (/(?:href|src)=["']\/(?!\/)/.test(content)) {
    errors.push(`Root-relative path found in ${rel} (breaks GitHub Pages subpath deployment)`);
  }

  // Verify local CSS/JS references exist on disk
  const assetRefs = [...content.matchAll(/(?:href|src)=["']([^"'#?]+)["']/g)];
  for (const match of assetRefs) {
    const target = match[1];
    if (/^(https?:|mailto:|tel:|data:|javascript:)/i.test(target)) {
      continue;
    }
    const resolved = path.resolve(dir, target);
    if (!fs.existsSync(resolved)) {
      errors.push(`Broken local reference "${target}" in ${rel}`);
    }
  }
}

// 5. Required Entrypoint Files Check
for (const required of ['index.html', 'auth/login.html', 'auth/reset-password.html', 'studio/index.html']) {
  if (!fs.existsSync(path.join(ROOT, required))) {
    errors.push(`Missing required entrypoint: ${required}`);
  }
}

if (errors.length > 0) {
  console.error('CI validation failed:\n' + errors.map((e) => ` - ${e}`).join('\n'));
  process.exit(1);
}

console.log(`CI validation passed: checked ${jsFiles.length} JS modules and ${htmlFiles.length} HTML files.`);
