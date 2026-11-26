#!/usr/bin/env node
/**
 * HaulPilot 360 - upload completeness checker.
 *
 *   node scripts/verify-upload.mjs            static checks + install/lint/build
 *   node scripts/verify-upload.mjs --no-run   static checks only (fast)
 *   node scripts/verify-upload.mjs --install  force npm install even if node_modules exists
 *
 * Exit 0 = upload complete and all checks pass, 1 = something is missing or failing.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { builtinModules } from 'node:module';
import path from 'node:path';
import process from 'node:process';
import { spawnSync } from 'node:child_process';

const ROOT = process.cwd();
const FLAGS = new Set(process.argv.slice(2));
const RUN_STEPS = !FLAGS.has('--no-run');
const FORCE_INSTALL = FLAGS.has('--install');

const ok = (m) => console.log(`  \x1b[32mOK\x1b[0m    ${m}`);
const miss = (m) => console.log(`  \x1b[31mMISS\x1b[0m  ${m}`);
const warn = (m) => console.log(`  \x1b[33mWARN\x1b[0m  ${m}`);
const rel = (p) => path.relative(ROOT, p).split(path.sep).join('/');

// Every path the checked-in entry points resolve to.
const REQUIRED = [
  ['src/main.tsx', 'index.html <script type="module" src="/src/main.tsx">'],
  ['server/app.ts', "server.ts -> './server/app.ts' (createApp)"],
  ['public/apple-touch-icon.png', 'index.html apple-touch-icon + includeAssets'],
  ['public/icon.svg', 'index.html icon + includeAssets'],
  ['public/pwa-192x192.png', 'manifest icon 192x192'],
  ['public/pwa-512x512.png', 'manifest icon 512x512'],
  ['public/pwa-maskable-512x512.png', 'manifest icon maskable'],
];

// Part of a complete upload, but their absence does not break the build.
const EXPECTED = [
  ['src/vite-env.d.ts', 'tsconfig types: vite/client, vite-plugin-pwa/client'],
  ['agent-instructions/FREEBUFF_TASK.md', 'task instructions'],
];

/* ---------- import resolution ---------- */

const EXTS = ['', '.ts', '.tsx', '.js', '.jsx', '.css', '.json'];
const INDEX_FILES = ['index.ts', 'index.tsx', 'index.js', 'index.jsx'];

function resolveLocal(spec, fromFile) {
  const base = spec.startsWith('@/')
    ? path.join(ROOT, spec.slice(2))
    : path.resolve(path.dirname(fromFile), spec);
  const candidates = [...EXTS.map((e) => base + e), ...INDEX_FILES.map((f) => path.join(base, f))];
  return candidates.find((p) => existsSync(p) && statSync(p).isFile()) ?? null;
}

function sourceFiles(dir, out = []) {
  if (!existsSync(dir)) return out;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (!['node_modules', 'dist', 'dev-dist', '.git'].includes(entry.name)) sourceFiles(full, out);
    } else if (/\.(ts|tsx|js|jsx|mjs)$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

// import x from '…' | export … from '…' | import('…') | require('…') | import '…'
const IMPORT_RE = /(?:from|require\s*\(|import\s*\()\s*['"]([^'"]+)['"]|^\s*import\s*['"]([^'"]+)['"]/gm;

function importsOf(file) {
  const source = readFileSync(file, 'utf8');
  return [...source.matchAll(IMPORT_RE)].map((m) => ({
    spec: m[1] ?? m[2],
    line: source.slice(0, m.index).split('\n').length,
  }));
}

const pkgPath = path.join(ROOT, 'package.json');
const pkg = existsSync(pkgPath) ? JSON.parse(readFileSync(pkgPath, 'utf8')) : {};
const declared = new Set([
  ...Object.keys(pkg.dependencies ?? {}),
  ...Object.keys(pkg.devDependencies ?? {}),
  ...Object.keys(pkg.optionalDependencies ?? {}),
]);
const builtins = new Set(builtinModules);
const packageRoot = (spec) => (spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0]);

function scanImports() {
  const missing = [];
  const undeclared = [];
  const files = new Set([
    path.join(ROOT, 'server.ts'),
    ...sourceFiles(path.join(ROOT, 'src')),
    ...sourceFiles(path.join(ROOT, 'server')),
  ]);

  for (const file of files) {
    if (!existsSync(file)) continue;
    for (const { spec, line } of importsOf(file)) {
      if (spec.startsWith('.') || spec.startsWith('@/')) {
        if (!resolveLocal(spec, file)) missing.push(`${spec}  (referenced by ${rel(file)}:${line})`);
      } else if (!spec.startsWith('node:') && !spec.startsWith('virtual:') && !builtins.has(spec)) {
        const name = packageRoot(spec);
        if (!declared.has(name)) undeclared.push(`${name}  (imported by ${rel(file)}:${line})`);
      }
    }
  }
  return { missing, undeclared };
}

/* ---------- npm steps ---------- */

function runStep(label, args) {
  console.log(`\n$ npm ${args.join(' ')}`);
  const result = spawnSync('npm', args, {
    cwd: ROOT,
    shell: process.platform === 'win32',
    encoding: 'utf8',
    env: { ...process.env, CI: '1' },
  });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim();
  if (output) console.log(output);
  const passed = result.status === 0;
  console.log(`  -> ${label}: ${passed ? '\x1b[32mPASS\x1b[0m' : `\x1b[31mFAIL\x1b[0m (exit ${result.status ?? 'signal'})`}`);
  return { passed, output };
}

const MISSING_IN_OUTPUT = [
  /error TS2307: Cannot find module '([^']+)'/g,
  /Failed to resolve (\S+) from (\S+)/g,
  /Could not resolve "([^"]+)" from "([^"]+)"/g,
];

function parseMissing(output) {
  const found = new Set();
  for (const pattern of MISSING_IN_OUTPUT) {
    for (const m of output.matchAll(pattern)) found.add(m[2] ? `${m[1]}  (from ${rel(m[2])})` : m[1]);
  }
  return [...found];
}

/* ---------- main ---------- */

console.log('HaulPilot 360 - upload completeness check');
console.log(`root: ${ROOT}\n`);

console.log('[1/4] Required entry paths');
const missingPaths = [];
for (const [p, why] of REQUIRED) {
  if (existsSync(path.join(ROOT, p))) ok(p);
  else {
    miss(p);
    console.log(`          needed by ${why}`);
    missingPaths.push(p);
  }
}

console.log('\n[2/4] Expected support files');
for (const [p, why] of EXPECTED) {
  if (existsSync(path.join(ROOT, p))) ok(p);
  else warn(`${p} - absent (${why})`);
}

console.log('\n[3/4] Static import resolution');
const { missing, undeclared } = scanImports();
if (missing.length === 0) ok('every local import resolves');
else missing.forEach(miss);
if (undeclared.length > 0) {
  console.log('  undeclared packages imported by code:');
  undeclared.forEach(warn);
}

const failedSteps = [];
const reported = [];
if (!RUN_STEPS) {
  console.log('\n[4/4] npm install / lint / build skipped (--no-run)');
} else {
  console.log('\n[4/4] install, lint, build');
  if (existsSync(path.join(ROOT, 'node_modules')) && !FORCE_INSTALL) {
    console.log('  npm install: skipped (node_modules present; use --install to force)');
  } else if (!runStep('install', ['install', '--no-audit', '--no-fund']).passed) {
    failedSteps.push('install');
  }

  if (!existsSync(path.join(ROOT, 'node_modules'))) {
    console.log('  lint/build not run: dependencies are not installed.');
    failedSteps.push('lint', 'build');
  } else {
    for (const [step, script] of [['lint', 'lint'], ['build', 'build']]) {
      const { passed, output } = runStep(step === 'lint' ? 'lint (tsc --noEmit)' : 'build (vite build)', ['run', script]);
      if (!passed) failedSteps.push(step);
      reported.push(...parseMissing(output));
    }
    if (reported.length > 0) {
      console.log('\nStill missing, reported by the tools:');
      [...new Set(reported)].forEach(miss);
    }
  }
}

console.log('\n===== SUMMARY =====');
console.log(`required paths missing: ${missingPaths.length}${missingPaths.length ? ` -> ${missingPaths.join(', ')}` : ''}`);
console.log(`unresolved local imports: ${missing.length}`);
console.log(`failed steps: ${failedSteps.length ? failedSteps.join(', ') : 'none'}`);

const complete = missingPaths.length === 0 && missing.length === 0 && failedSteps.length === 0;
console.log(complete
  ? '\x1b[32mUpload looks complete and the project installs, typechecks and builds.\x1b[0m'
  : '\x1b[31mUpload is incomplete or the project does not build yet - see MISS/WARN lines above.\x1b[0m');
process.exit(complete ? 0 : 1);
