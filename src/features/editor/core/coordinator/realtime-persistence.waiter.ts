import { lruDocumentCache } from '@/features/editor/domain/document/lru-document-cache';

export class RealtimePersistenceWaiter {
  private readonly waiters = new Map<string, Set<() => void>>();

  public notify(docId: string): void {
    for (const notify of this.waiters.get(docId) ?? []) notify();
  }

  public async wait(
    fileIds: readonly string[],
    capturedVersions: ReadonlyMap<string, number>,
    timeoutMs: number,
  ): Promise<{ failedFileIds: string[] }> {
    const pendingIds = new Set(fileIds.filter((fileId) => {
      const model = lruDocumentCache.getModel(fileId);
      return Boolean(model?.isDirty && lruDocumentCache.getContentVersion(fileId) <= (capturedVersions.get(fileId) ?? -1));
    }));
    if (pendingIds.size === 0) return { failedFileIds: [] };

    await new Promise<void>((resolve) => {
      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        for (const fileId of pendingIds) {
          const listeners = this.waiters.get(fileId);
          listeners?.delete(check);
          if (listeners?.size === 0) this.waiters.delete(fileId);
        }
        resolve();
      };
      const check = () => {
        for (const fileId of [...pendingIds]) {
          const model = lruDocumentCache.getModel(fileId);
          if (!model?.isDirty || lruDocumentCache.getContentVersion(fileId) > (capturedVersions.get(fileId) ?? -1)) {
            pendingIds.delete(fileId);
          }
        }
        if (pendingIds.size === 0) finish();
      };
      const timer = setTimeout(finish, timeoutMs);
      for (const fileId of pendingIds) {
        let listeners = this.waiters.get(fileId);
        if (!listeners) {
          listeners = new Set();
          this.waiters.set(fileId, listeners);
        }
        listeners.add(check);
      }
      check();
    });

    return {
      failedFileIds: [...pendingIds].filter((fileId) => lruDocumentCache.getModel(fileId)?.isDirty),
    };
  }

  public notifyAll(): void {
    for (const listeners of this.waiters.values()) {
      for (const notify of listeners) notify();
    }
    this.waiters.clear();
  }
}
