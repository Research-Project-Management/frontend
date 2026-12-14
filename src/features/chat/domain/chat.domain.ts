export interface ChatSenderLike {
  name?: string | null;
  avatar?: string | null;
  email?: string | null;
  profile?: {
    name?: string | null;
    avatar?: string | null;
  } | null;
}

export function resolveChatSenderName(
  sender: ChatSenderLike | null | undefined,
  fallback = 'User',
): string {
  const name = sender?.name?.trim() || sender?.profile?.name?.trim();
  if (name) return name;
  const emailPrefix = sender?.email?.split('@')[0]?.trim();
  return emailPrefix || fallback;
}

export function resolveChatSenderAvatar(
  sender: ChatSenderLike | null | undefined,
): string | null {
  return sender?.avatar || sender?.profile?.avatar || null;
}

export function extractChatErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) {
    return err.message;
  }
  return fallback;
}
