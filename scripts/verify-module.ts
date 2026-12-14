/**
 * Per-feature verification runner for `frontend/`.
 *
 * Usage:
 *   pnpm run verify:module list
 *   pnpm run verify:module <feature> [--fast] [--test-only] [--no-test]
 *
 * Runs scoped Oxlint (type-aware unless --fast), AST gates, and Vitest unit tests
 * for the selected feature/subsystem.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

interface FeatureSpec {
  src: string[];
  tests: string[];
}

const REPO_ROOT = resolve(__dirname, '..');

const FEATURES: Record<string, FeatureSpec> = {
  architecture: { src: ['src/features/editor', 'src/features/experiments'], tests: ['tests/unit/architecture'] },
  shared: { src: ['src/shared'], tests: ['tests/unit/shared'] },
  ai: { src: ['src/features/ai'], tests: ['tests/unit/ai'] },
  auth: { src: ['src/features/auth'], tests: ['tests/unit/auth'] },
  call: { src: ['src/features/call'], tests: ['tests/unit/call'] },
  chat: { src: ['src/features/chat'], tests: ['tests/unit/chat'] },
  editor: {
    src: ['src/features/editor'],
    tests: ['tests/unit/editor', 'tests/unit/architecture/editor-layer-boundaries.test.ts'],
  },
  experiments: {
    src: ['src/features/experiments'],
    tests: ['tests/unit/experiments', 'tests/unit/architecture/experiments-layer-boundaries.test.ts'],
  },
  library: { src: ['src/features/library'], tests: ['tests/unit/library'] },
  marketing: { src: ['src/features/marketing'], tests: [] },
  onboarding: { src: ['src/features/onboarding'], tests: ['tests/unit/onboarding'] },
  pages: { src: ['src/features/pages'], tests: ['tests/unit/pages'] },
  projects: { src: ['src/features/projects'], tests: ['tests/unit/projects'] },
  settings: { src: ['src/features/settings'], tests: ['tests/unit/settings'] },
  shell: { src: ['src/features/shell'], tests: ['tests/unit/shell'] },
};

function existing(paths: string[]): string[] {
  return paths.filter((p) => existsSync(join(REPO_ROOT, p)));
}

function collectTsFiles(dirs: string[]): string[] {
  const out: string[] = [];
  const walk = (abs: string): void => {
    for (const entry of readdirSync(abs)) {
      const full = join(abs, entry);
      const st = statSync(full);
      if (st.isDirectory()) {
        walk(full);
      } else if ((entry.endsWith('.ts') || entry.endsWith('.tsx')) && !entry.endsWith('.d.ts')) {
        out.push(relative(REPO_ROOT, full).replace(/\\/g, '/'));
      }
    }
  };
  for (const d of dirs) {
    const abs = join(REPO_ROOT, d);
    if (existsSync(abs)) {
      if (statSync(abs).isDirectory()) walk(abs);
      else out.push(d);
    }
  }
  return out.sort();
}

function runStep(label: string, cmd: string, args: string[]): number {
  console.log(`\n==> ${label}`);
  const t0 = Date.now();
  const res = spawnSync(cmd, args, {
    cwd: REPO_ROOT,
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  const dt = ((Date.now() - t0) / 1000).toFixed(2);
  const code = res.status ?? 1;
  console.log(`<== ${label}: ${code === 0 ? 'PASS' : `FAIL (exit=${code})`} [${dt}s]`);
  return code;
}

function printList(): void {
  console.log('Available frontend features/subsystems:');
  for (const [name, spec] of Object.entries(FEATURES)) {
    const srcFiles = collectTsFiles(existing(spec.src));
    const testFiles = collectTsFiles(existing(spec.tests));
    console.log(
      `  - ${name.padEnd(13)} src=${String(srcFiles.length).padStart(3)} files  tests=${String(testFiles.length).padStart(2)} files`,
    );
  }
  console.log('\nUsage:');
  console.log('  pnpm run verify:module <name> [--fast] [--test-only] [--no-test]');
}

function main(): number {
  const argv = process.argv.slice(2);
  if (argv.length === 0 || argv[0] === 'list' || argv[0] === '--help' || argv[0] === '-h') {
    printList();
    return 0;
  }

  const name = argv[0].toLowerCase();
  const spec = FEATURES[name];
  if (!spec) {
    console.error(`Unknown feature "${argv[0]}". Valid: ${Object.keys(FEATURES).join(', ')}`);
    return 2;
  }

  const flags = new Set(argv.slice(1));
  const fast = flags.has('--fast');
  const testOnly = flags.has('--test-only');
  const noTest = flags.has('--no-test');

  const srcTargets = existing(spec.src);
  const testTargets = existing(spec.tests);
  const tsFiles = collectTsFiles(srcTargets);

  if (!testOnly) {
    if (srcTargets.length > 0) {
      const oxlintArgs = ['exec', 'oxlint', '--config', '.oxlintrc.json'];
      if (!fast) oxlintArgs.push('--type-aware');
      oxlintArgs.push(...srcTargets);
      if (runStep(`[${name}] oxlint${fast ? ' (fast)' : ' (--type-aware)'}`, 'pnpm', oxlintArgs) !== 0) {
        return 1;
      }
    }

    if (tsFiles.length > 0) {
      const BATCH_SIZE = 40;
      for (let i = 0; i < tsFiles.length; i += BATCH_SIZE) {
        const batch = tsFiles.slice(i, i + BATCH_SIZE);
        const batchSuffix =
          tsFiles.length > BATCH_SIZE
            ? ` (${Math.floor(i / BATCH_SIZE) + 1}/${Math.ceil(tsFiles.length / BATCH_SIZE)})`
            : '';
        if (
          runStep(`[${name}] ast-gates${batchSuffix}`, 'pnpm', [
            'exec',
            'tsx',
            'scripts/gates/run-gates.ts',
            ...batch,
          ]) !== 0
        ) {
          return 1;
        }
      }
    }
  }

  if (!noTest && testTargets.length > 0) {
    if (runStep(`[${name}] vitest`, 'pnpm', ['exec', 'vitest', 'run', ...testTargets]) !== 0) {
      return 1;
    }
  }

  return 0;
}

process.exit(main());
