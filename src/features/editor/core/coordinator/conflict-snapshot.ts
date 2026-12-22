export async function fetchLatestConflictSnapshot(
  adapter: {
    getById?: (fileId: string) => Promise<
      { content?: unknown; rev?: number; lines?: string[] } | null | undefined
    >;
  },
  fileId: string,
): Promise<{ content?: string; rev?: number }> {
  if (typeof adapter.getById !== 'function') return {};
  const latest = await adapter.getById(fileId);
  if (!latest || typeof latest !== 'object') return {};
  const content = typeof latest.content === 'string'
    ? latest.content
    : Array.isArray(latest.lines)
      ? latest.lines.join('\n')
      : undefined;
  return { content, rev: typeof latest.rev === 'number' ? latest.rev : undefined };
}
