import { getEffectiveBaseUrl } from '@/shared/lib/api';
import { copyToClipboard } from '@/shared/lib/clipboard';

export function resolveApiBaseUrl(): string {
  return getEffectiveBaseUrl();
}

export async function copyTextWithFeedback(text: string): Promise<boolean> {
  return copyToClipboard(text);
}
