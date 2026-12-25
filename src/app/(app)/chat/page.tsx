export const dynamic = 'force-dynamic';
import type { Metadata } from 'next';
import { ChatView } from '@/features/chat/components/ChatView';

export const metadata: Metadata = {
  title: 'Messages',
  description: 'Unified Messenger, Project Channels, and Collaborative Discussions',
};

export default function ChatPage() {
  return (
    <div className="size-full overflow-hidden">
      <ChatView />
    </div>
  );
}
