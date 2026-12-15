'use client';

import React, { useState } from 'react';
import { KeyRound } from 'lucide-react';
import { PageLayout, PageContent } from '@/shared/components/layout/PageLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { cn } from '@/shared/lib/utils';
import AiByokTab from '../components/ai/AiByokTab';
import { AiExtensionsTab } from '../components/ai/AiExtensionsTab';
import { AiMcpTab } from '../components/ai/AiMcpTab';
import { AiMemoryTab } from '../components/ai/AiMemoryTab';

type AiSettingsSection = 'byok' | 'memory' | 'mcp' | 'extensions';

const SECTIONS: ReadonlyArray<{ id: AiSettingsSection; label: string }> = [
  { id: 'byok', label: 'API Keys' },
  { id: 'memory', label: 'Space Memory' },
  { id: 'mcp', label: 'MCP Servers' },
  { id: 'extensions', label: 'Skills & Presets' },
];

export default function AiSettingsPage() {
  const [activeTab, setActiveTab] = useState<AiSettingsSection>('byok');

  return (
    <PageLayout>
      <PageHeader title="AI Assistant" icon={KeyRound} />
      <div className="border-b border-border bg-background">
        <div
          role="tablist"
          aria-label="AI Assistant settings sections"
          className="w-full max-w-3xl mx-auto px-4 sm:px-6 md:px-8 flex items-center gap-5 overflow-x-auto scrollbar-none"
        >
          {SECTIONS.map((sec) => {
            const active = activeTab === sec.id;
            return (
              <button
                key={sec.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(sec.id)}
                className={cn(
                  'py-2.5 text-12 border-b-2 transition-colors whitespace-nowrap cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring',
                  active
                    ? 'border-primary text-foreground font-medium'
                    : 'border-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                {sec.label}
              </button>
            );
          })}
        </div>
      </div>

      <PageContent maxWidth="full" noPadding>
        {activeTab === 'byok' && <AiByokTab />}
        {activeTab === 'memory' && <AiMemoryTab />}
        {activeTab === 'mcp' && <AiMcpTab />}
        {activeTab === 'extensions' && <AiExtensionsTab />}
      </PageContent>
    </PageLayout>
  );
}
