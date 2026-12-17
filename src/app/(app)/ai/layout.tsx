'use client';

import { useEffect } from 'react';
import { APP_EVENTS, onAppEvent } from '@/config/events';
import { ChatSidebar, useAiUIStore } from '@/features/ai';
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from '@/shared/components/ui/tooltip';
import {
  MEDIA_QUERY_TABLET,
  subscribeMediaQuery,
  useIsTablet,
} from '@/shared/hooks/use-media-query';
import { PanelLeft } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';

export default function ChatAiLayout({
  children,
}: {
  children?: React.ReactNode;
}) {
  return <ChatAiContent>{children}</ChatAiContent>;
}

function ChatAiContent({ children }: { children?: React.ReactNode }) {
  const isTablet = useIsTablet();
  const isSidebarOpen = useAiUIStore((s) => s.isSidebarOpen);
  const toggleSidebar = useAiUIStore((s) => s.toggleSidebar);
  const setSidebarOpen = useAiUIStore((s) => s.setSidebarOpen);

  useEffect(() => {
    const offSidebar = onAppEvent(APP_EVENTS.TOGGLE_AI_SIDEBAR, toggleSidebar);
    if (window.matchMedia(MEDIA_QUERY_TABLET).matches) {
      setSidebarOpen(false);
    }
    const offMedia = subscribeMediaQuery(MEDIA_QUERY_TABLET, (matches) => {
      if (matches) {
        setSidebarOpen(false);
      }
    });
    return () => {
      offSidebar();
      offMedia();
    };
  }, [setSidebarOpen, toggleSidebar]);

  return (
    <div className="flex-1 bg-background size-full flex overflow-hidden relative">
      {/* Tablet/mobile backdrop for slide-over sidebar */}
      {isTablet && isSidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/40 lg:hidden animate-in fade-in duration-150 motion-reduce:animate-none"
          aria-hidden="true"
        />
      )}

      {/* History sidebar — left */}
      {isSidebarOpen && <ChatSidebar />}

      {/* Main chat area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden relative">
        {/* Floating toggle sidebar button when sidebar is collapsed (or overlay on tablet) */}
        {(!isSidebarOpen || isTablet) && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                onClick={toggleSidebar}
                className="px-0 py-0 gap-0 font-normal absolute top-2.5 left-3.5 z-20 size-8 before:absolute before:-inset-2 [@media(pointer:fine)]:before:hidden flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ai"
                aria-label="Open sidebar"
              >
                <PanelLeft className="size-4 shrink-0" aria-hidden="true" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="right" className="text-12">
              Open sidebar
            </TooltipContent>
          </Tooltip>
        )}

        <div className="flex-1 overflow-hidden relative">{children}</div>
      </div>
    </div>
  );
}
