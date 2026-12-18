'use client';

import React, { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { PageLayout, PageContent } from '@/shared/components/layout/PageLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import AiByokTab from '../components/ai/AiByokTab';
import { AiKnowledgeTab } from '../components/ai/AiKnowledgeTab';

type AiSettingsSection = 'byok' | 'knowledge';

const SECTIONS: ReadonlyArray<{ id: AiSettingsSection; label: string }> = [
  { id: 'byok', label: 'API Keys' },
  { id: 'knowledge', label: 'Knowledge' },
];

export default function AiSettingsPage() {
  const [activeTab, setActiveTab] = useState<AiSettingsSection>('byok');

  return (
    <PageLayout>
      <PageHeader title="AI Assistant" icon={KeyRound} />
      <div
        role="tablist"
        aria-label="AI Assistant settings sections"
        className="flex items-center gap-1 border-b border-border overflow-x-auto no-scrollbar px-4 sm:px-6 bg-background select-none shrink-0 h-10 min-h-10"
      >
        {SECTIONS.map((sec) => {
          const active = activeTab === sec.id;
          return (
            <Button
              variant="ghost"
              key={sec.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(sec.id)}
              className={cn(
                'relative flex h-full items-center gap-2 px-3.5 py-0 rounded-none hover:bg-transparent text-13 font-medium transition-colors whitespace-nowrap cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0',
                active
                  ? 'text-primary'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <span>{sec.label}</span>
              {active && (
                <div className="absolute -bottom-[1px] left-0 right-0 h-[2px] bg-primary" />
              )}
            </Button>
          );
        })}
      </div>

      <PageContent maxWidth="full" noPadding>
        {activeTab === 'byok' && <AiByokTab />}
        {activeTab === 'knowledge' && <AiKnowledgeTab />}
      </PageContent>
    </PageLayout>
  );
}
