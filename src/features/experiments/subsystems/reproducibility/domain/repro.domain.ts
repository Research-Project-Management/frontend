import type { CapsuleItem, ProtocolItem, ProtocolStep } from '../types/repro.types';

export function filterProtocols(
  protocols: readonly ProtocolItem[],
  query: string,
): ProtocolItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...protocols];
  return protocols.filter(
    (p) =>
      p.title.toLowerCase().includes(q) ||
      (p.abstract?.toLowerCase().includes(q) ?? false),
  );
}

export function computeProtocolVerification(steps: readonly ProtocolStep[]): {
  total: number;
  verified: number;
  percent: number;
} {
  const list = Array.isArray(steps) ? steps : [];
  const total = list.length;
  const verified = list.filter((s) => s.isVerified).length;
  const percent = total > 0 ? Math.round((verified / total) * 100) : 0;
  return { total, verified, percent };
}

export function deriveProtocolCode(
  title: string,
  protocols: readonly ProtocolItem[],
): string {
  const existing = new Set(protocols.map((p) => p.code.toUpperCase()));
  const stem = title
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 12) || 'PROTOCOL';

  if (!existing.has(stem)) return stem;

  let suffix = 2;
  while (existing.has(`${stem}-${suffix}`)) {
    suffix++;
  }
  return `${stem}-${suffix}`;
}

export function filterCapsules(
  capsules: readonly CapsuleItem[],
  query: string,
): CapsuleItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...capsules];
  return capsules.filter(
    (c) =>
      c.name.toLowerCase().includes(q) ||
      (c.baseImage?.toLowerCase().includes(q) ?? false) ||
      (c.gitCommit?.toLowerCase().includes(q) ?? false) ||
      (c.pythonVersion?.toLowerCase().includes(q) ?? false),
  );
}

export function slugifyCapsuleFilename(name: string): string {
  const slug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'capsule';
}

export function serializeCapsuleManifest(capsule: CapsuleItem): string {
  return `${JSON.stringify(capsule.manifest ?? {}, null, 2)}\n`;
}

export function buildCapsuleMarkdown(capsule: CapsuleItem, runName?: string): string {
  const resolvedRunName = runName ?? capsule.manifest?.run?.name ?? capsule.runId;
  const score = capsule.manifest?.completeness?.score ?? null;
  const missing = capsule.manifest?.completeness?.missing ?? [];
  const gitBranch = capsule.manifest?.code?.gitBranch ?? null;
  const gitCommit = capsule.gitCommit ?? capsule.manifest?.code?.gitCommit ?? null;

  const lines: string[] = [
    `# Reproducibility Capsule: ${capsule.name}`,
    '',
    `- **Source Run:** \`${resolvedRunName}\` (\`${capsule.runId}\`)`,
    ...(score !== null
      ? [
          `- **Completeness Score:** ${score}%${
            missing.length > 0 ? ` (missing: ${missing.join(', ')})` : ''
          }`,
        ]
      : []),
    '',
    '## Environment & Runtime',
    '',
    `- **Base Container Image:** \`${capsule.baseImage ?? 'unspecified'}\``,
    `- **Docker Digest:** \`${capsule.dockerDigest ?? 'unspecified'}\``,
    `- **Python Version:** \`${capsule.pythonVersion ?? 'unspecified'}\``,
    `- **CUDA / Accelerator:** \`${capsule.cudaVersion ?? 'CPU / unspecified'}\``,
    '',
    '## Source Code Checkout',
    '',
    `- **Git Branch:** \`${gitBranch ?? 'unspecified'}\``,
    `- **Git Commit:** \`${gitCommit ?? 'unspecified'}\``,
  ];

  if (gitCommit) {
    lines.push('', '```bash', `git checkout ${gitCommit}`, '```');
  }
  if (capsule.baseImage) {
    lines.push('', '```bash', `docker pull ${capsule.baseImage}`, '```');
  }

  return `${lines.join('\n')}\n`;
}
