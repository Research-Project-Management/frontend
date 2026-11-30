'use client';

import React from 'react';
import { ArrowRight, AlertCircle } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Badge } from '@/shared/components/ui/badge';
import {
  ZoteroIcon,
  MendeleyIcon,
  OrcidIcon,
  GitHubIcon,
} from '@/shared/components/icons';
import type { IntegrationProvider, IntegrationStatusItem } from '../../types/integration.types';

interface IntegrationCardProps {
  item: IntegrationStatusItem;
  onConfigure: (item: IntegrationStatusItem) => void;
}

export function getProviderIcon(provider: IntegrationProvider): React.ComponentType<{ className?: string }> {
  switch (provider) {
    case 'zotero':
      return ZoteroIcon;
    case 'mendeley':
      return MendeleyIcon;
    case 'orcid':
      return OrcidIcon;
    case 'github':
      return GitHubIcon;
    default:
      return ZoteroIcon;
  }
}

export const IntegrationCard = React.memo(function IntegrationCard({ item, onConfigure }: IntegrationCardProps) {
  const Icon = getProviderIcon(item.provider);
  const isConnected = item.status === 'connected' && !item.needsReconnect;
  const needsReconnect = item.needsReconnect;

  return (
    <div className="flex flex-col items-stretch sm:flex-row sm:items-center justify-between p-4 py-3.5 gap-3 sm:gap-4 rounded-lg border border-border bg-background hover:bg-muted/30 transition-colors">
      <div className="flex items-start sm:items-center gap-3.5 min-w-0 flex-1">
        <Icon className="size-10 sm:size-11 shrink-0" />

        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-14 font-semibold text-foreground truncate">
              {item.name}
            </h3>
            {isConnected && (
              <Badge
                variant="outline"
                className="bg-success/10 text-success border-success/20 text-11 px-1.5 py-0 h-4.5 gap-1 shrink-0 font-normal"
              >
                <span className="size-1.5 rounded-full bg-success" />
                Connected
              </Badge>
            )}
            {needsReconnect && (
              <Badge
                variant="outline"
                className="bg-warning/10 text-warning border-warning/20 text-11 px-1.5 py-0 h-4.5 gap-1 shrink-0 font-normal"
              >
                <AlertCircle className="size-2.5" />
                Action required
              </Badge>
            )}
          </div>
          <p className="text-13 text-muted-foreground font-normal mt-0.5 sm:truncate">
            {item.description}
          </p>
        </div>
      </div>

      <Button
        variant="ghost"
        size="sm"
        onClick={() => onConfigure(item)}
        className="h-8 px-2.5 text-13 font-medium text-foreground hover:text-foreground hover:bg-muted shrink-0 self-end sm:self-center relative before:absolute before:-inset-1.5 [@media(pointer:fine)]:before:hidden"
      >
        <span>Configure</span>
        <ArrowRight className="size-3.5" />
      </Button>
    </div>
  );
});

export default IntegrationCard;
