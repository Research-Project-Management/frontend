import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const EXPERIMENTS_ROOT = resolve(__dirname, '../../../src/features/experiments');

function walkTsFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = resolve(dir, entry);
    if (statSync(full).isDirectory()) {
      results.push(...walkTsFiles(full));
    } else if (full.endsWith('.ts') || full.endsWith('.tsx')) {
      results.push(full);
    }
  }
  return results;
}

type LayerRank =
  | 'types'
  | 'domain'
  | 'sdk-base'
  | 'sdk-client'
  | 'sdk-query'
  | 'core-adapter'
  | 'core-store'
  | 'core-vm'
  | 'core-coord'
  | 'ui'
  | 'entry';

function classifyLayer(relPath: string): { layer: LayerRank; subsystem: string | null } {
  const norm = relPath.replaceAll('\\', '/');
  const subMatch = norm.match(/^subsystems\/([^/]+)\/(.+)$/);
  const subsystem = subMatch ? subMatch[1] : null;
  const inner = subMatch ? subMatch[2] : norm;

  if (norm === 'index.ts') return { layer: 'entry', subsystem: null };
  if (inner.startsWith('types/')) return { layer: 'types', subsystem };
  if (inner.startsWith('domain/')) return { layer: 'domain', subsystem };
  if (inner === 'sdk/keys.ts' || inner === 'sdk/ports.ts') {
    return { layer: 'sdk-base', subsystem };
  }
  if (inner.startsWith('sdk/clients/') || inner.endsWith('.client.ts')) {
    return { layer: 'sdk-client', subsystem };
  }
  if (inner.startsWith('sdk/queries/') || inner.endsWith('.queries.ts')) {
    return { layer: 'sdk-query', subsystem };
  }
  if (inner.startsWith('core/adapters/')) return { layer: 'core-adapter', subsystem };
  if (inner.startsWith('core/store/')) return { layer: 'core-store', subsystem };
  if (inner.startsWith('core/view-models/') || inner.endsWith('.vm.ts')) {
    return { layer: 'core-vm', subsystem };
  }
  if (inner.startsWith('core/coordinator/') || inner.endsWith('.coordinator.ts')) {
    return { layer: 'core-coord', subsystem };
  }
  if (inner.startsWith('ui/')) return { layer: 'ui', subsystem };
  throw new Error(`Unclassified file in experiments: ${norm}`);
}

const ALLOWED_INTERNAL_TARGETS: Record<LayerRank, ReadonlySet<LayerRank>> = {
  types: new Set(['types']),
  domain: new Set(['types', 'domain']),
  'sdk-base': new Set(['types']),
  'sdk-client': new Set(['types']),
  'sdk-query': new Set(['types', 'domain', 'sdk-base', 'sdk-client']),
  'core-adapter': new Set(['types', 'sdk-base']),
  'core-store': new Set(['types']),
  'core-vm': new Set(['types', 'domain']),
  'core-coord': new Set([
    'types',
    'domain',
    'sdk-base',
    'sdk-query',
    'core-adapter',
    'core-store',
    'core-vm',
    'core-coord',
  ]),
  ui: new Set(['types', 'core-store', 'core-vm', 'core-coord', 'ui']),
  entry: new Set(['types', 'ui']),
};

function extractModuleSpecifiers(filePath: string, content: string): string[] {
  const sf = ts.createSourceFile(filePath, content, ts.ScriptTarget.Latest, true);
  const specs: string[] = [];

  const visit = (node: ts.Node) => {
    if (
      (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
      node.moduleSpecifier &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      specs.push(node.moduleSpecifier.text);
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments[0] &&
      ts.isStringLiteral(node.arguments[0])
    ) {
      specs.push(node.arguments[0].text);
    }
    ts.forEachChild(node, visit);
  };

  visit(sf);
  return specs;
}

function resolveInternalTarget(fromFile: string, spec: string): string | null {
  let candidateBase: string | null = null;
  if (spec.startsWith('.')) {
    candidateBase = resolve(dirname(fromFile), spec);
  } else if (spec.startsWith('@/features/experiments/')) {
    candidateBase = resolve(
      EXPERIMENTS_ROOT,
      spec.slice('@/features/experiments/'.length),
    );
  } else {
    return null;
  }

  for (const ext of ['', '.ts', '.tsx', '/index.ts']) {
    const full = `${candidateBase}${ext}`;
    try {
      if (statSync(full).isFile()) {
        return relative(EXPERIMENTS_ROOT, full).replaceAll('\\', '/');
      }
    } catch (_err) {
      // Try next extension
    }
  }
  return null;
}

describe('Experiments Closed 1-Way Layered Architecture & Craft Rules', () => {
  const allFiles = walkTsFiles(EXPERIMENTS_ROOT);

  it('enforces strict one-way closed layering with zero skipping and zero cross-subsystem imports', () => {
    const violations: string[] = [];

    for (const file of allFiles) {
      const rel = relative(EXPERIMENTS_ROOT, file).replaceAll('\\', '/');
      const sourceMeta = classifyLayer(rel);
      const text = readFileSync(file, 'utf8');
      const specs = extractModuleSpecifiers(file, text);

      for (const spec of specs) {
        // UI must never bypass core/adapters to import external features or sonner directly
        if (sourceMeta.layer === 'ui') {
          if (spec.startsWith('@/features/') && !spec.startsWith('@/features/experiments')) {
            violations.push(`${rel} imports external feature "${spec}" directly in ui/`);
          }
          if (spec === 'sonner') {
            violations.push(`${rel} imports "sonner" directly in ui/ (use coordinator/adapter)`);
          }
        }

        // Domain and Types must stay 100% framework-free
        if (sourceMeta.layer === 'types' || sourceMeta.layer === 'domain') {
          if (spec === 'react' || spec.startsWith('next/') || spec.startsWith('@/shared/')) {
            violations.push(`${rel} (${sourceMeta.layer}) must stay pure, found "${spec}"`);
          }
        }

        // SDK queries must never call @/shared/lib/api directly (must go through sdk/clients)
        if (sourceMeta.layer === 'sdk-query' && spec === '@/shared/lib/api') {
          violations.push(`${rel} skips sdk-client by importing "@/shared/lib/api" directly`);
        }

        const targetRel = resolveInternalTarget(file, spec);
        if (!targetRel) continue;

        const targetMeta = classifyLayer(targetRel);

        if (!ALLOWED_INTERNAL_TARGETS[sourceMeta.layer].has(targetMeta.layer)) {
          violations.push(
            `${rel} (${sourceMeta.layer}) -> ${targetRel} (${targetMeta.layer}) violates closed 1-way flow`,
          );
        }

        // Sibling subsystems must never import each other
        if (
          sourceMeta.subsystem &&
          targetMeta.subsystem &&
          sourceMeta.subsystem !== targetMeta.subsystem
        ) {
          violations.push(
            `${rel} (subsystem:${sourceMeta.subsystem}) imports sibling subsystem:${targetMeta.subsystem} (${targetRel})`,
          );
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('enforces DESIGN.md craft rules (<= 450 LOC per file, no font-bold, no raw colors, no border-l-2/4)', () => {
    const violations: string[] = [];

    for (const file of allFiles) {
      const rel = relative(EXPERIMENTS_ROOT, file).replaceAll('\\', '/');
      const text = readFileSync(file, 'utf8');
      const loc = text.split('\n').length;

      if (loc > 450) {
        violations.push(`${rel} exceeds single-business size ceiling (${loc} LOC)`);
      }
      if (/\bfont-(?:bold|extrabold|black)\b/.test(text)) {
        violations.push(`${rel} uses forbidden font-bold+ class`);
      }
      if (/\b(?:text|bg|border)-(?:amber|red|emerald|rose)-\d+\b/.test(text)) {
        violations.push(`${rel} uses raw Tailwind palette color instead of semantic token`);
      }
      if (/\bborder-l-(?:2|4|\[[2-9]px\])\b/.test(text)) {
        violations.push(`${rel} uses forbidden asymmetric left border`);
      }
    }

    expect(violations).toEqual([]);
  });
});
