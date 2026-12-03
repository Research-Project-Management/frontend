'use client';

import React, { useState } from 'react';
import { ChevronLeft, AlertCircle } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Badge } from '@/shared/components/ui/badge';
import { Card } from '@/shared/components/ui/card';
import type { IntegrationProvider, IntegrationStatusItem } from '../../types/integration.types';
import { getProviderIcon } from './IntegrationCard';

interface IntegrationDetailViewProps {
  item: IntegrationStatusItem;
  onBack: () => void;
  onConnect: (provider: IntegrationProvider) => Promise<unknown>;
  onDisconnect: (provider: IntegrationProvider) => Promise<unknown>;
  isConnecting?: boolean;
}

export function IntegrationDetailView({
  item,
  onBack,
  onConnect,
  onDisconnect,
  isConnecting = false,
}: IntegrationDetailViewProps) {
  const [isLocalProcessing, setIsLocalProcessing] = useState(false);

  const Icon = getProviderIcon(item.provider);
  const isConnected = item.status === 'connected' && !item.needsReconnect;
  const needsReconnect = item.needsReconnect;
  const isProcessing = isConnecting || isLocalProcessing;

  const handleConnect = async () => {
    setIsLocalProcessing(true);
    try {
      await onConnect(item.provider);
    } finally {
      setIsLocalProcessing(false);
    }
  };

  const handleDisconnect = async () => {
    setIsLocalProcessing(true);
    try {
      await onDisconnect(item.provider);
    } finally {
      setIsLocalProcessing(false);
    }
  };

  const getActionTitle = () => {
    if (item.provider === 'orcid') return 'Connect Profile';
    return 'Connect Account';
  };

  const getActionDescription = () => {
    if (item.provider === 'orcid') {
      return 'Connect your ORCID researcher record with Flux.';
    }
    return `Connect your ${item.name} account with Flux.`;
  };

  const accountLabel = item.accountName || item.accountEmail || 'Connected account';
  const secondaryEmail =
    item.accountName && item.accountEmail && item.accountEmail !== item.accountName
      ? item.accountEmail
      : null;

  return (
    <div className="w-full max-w-5xl mx-auto p-6 md:p-8 space-y-5">
      {/* Back navigation */}
      <Button
        variant="ghost"
        size="sm"
        onClick={onBack}
        className="h-8 px-2 text-13 font-medium text-muted-foreground hover:text-foreground hover:bg-muted -ml-2 gap-1.5 relative before:absolute before:-inset-1.5 md:before:hidden"
      >
        <ChevronLeft className="size-4" />
        <span>Back to integrations</span>
      </Button>

      {/* Header Banner: white surface, gray container only wrapping the provider logo */}
      <div className="rounded-lg bg-background border border-border p-5 flex items-center gap-4">
        <div className="size-12 rounded-lg bg-muted flex items-center justify-center shrink-0">
          <Icon className="size-7 shrink-0" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="text-16 font-semibold text-foreground">
            {item.name}
          </h2>
          <p className="text-13 font-normal text-muted-foreground mt-0.5">
            {item.description}
          </p>
        </div>
      </div>

      {/* Connection Action Box */}
      <Card className="p-5 py-5 gap-4 flex flex-col sm:flex-row sm:items-center sm:justify-between rounded-lg border border-border bg-background shadow-none">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-14 font-semibold text-foreground">
              {isConnected ? accountLabel : getActionTitle()}
            </h3>
            {isConnected && (
              <Badge
                variant="outline"
                className="bg-success/10 text-success border-success/20 gap-1.5 shrink-0"
              >
                <span className="size-1.5 rounded-full bg-success" />
                Connected
              </Badge>
            )}
            {needsReconnect && (
              <Badge
                variant="outline"
                className="bg-warning/10 text-warning border-warning/20 gap-1.5 shrink-0"
              >
                <AlertCircle className="size-3" />
                Action required
              </Badge>
            )}
          </div>
          {isConnected ? (
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-12 text-muted-foreground">
              {secondaryEmail && <span>{secondaryEmail}</span>}
              {secondaryEmail && item.lastSyncedAt && <span aria-hidden="true">·</span>}
              {item.lastSyncedAt && (
                <span>Last synced {new Date(item.lastSyncedAt).toLocaleString()}</span>
              )}
              {!secondaryEmail && !item.lastSyncedAt && (
                <span>Connected to {item.name}</span>
              )}
            </div>
          ) : (
            <p className="text-13 font-normal text-muted-foreground">
              {getActionDescription()}
            </p>
          )}
        </div>

        {/* Action Button on the Right */}
        <div className="shrink-0">
          {isConnected ? (
            <Button
              variant="destructive"
              size="sm"
              disabled={isProcessing}
              onClick={handleDisconnect}
              className="text-12 font-medium h-8 px-3.5 cursor-pointer shadow-none relative before:absolute before:-inset-1 md:before:hidden"
            >
              {isProcessing ? 'Disconnecting...' : 'Disconnect'}
            </Button>
          ) : needsReconnect ? (
            <Button
              variant="default"
              size="sm"
              disabled={isProcessing}
              onClick={handleConnect}
              className="text-12 font-medium h-8 px-4 cursor-pointer shadow-none relative before:absolute before:-inset-1 md:before:hidden"
            >
              {isProcessing ? 'Connecting...' : 'Reconnect'}
            </Button>
          ) : (
            <Button
              variant="default"
              size="sm"
              disabled={isProcessing}
              onClick={handleConnect}
              className="text-12 font-medium h-8 px-4 cursor-pointer shadow-none relative before:absolute before:-inset-1 md:before:hidden"
            >
              {isProcessing ? 'Connecting...' : 'Connect'}
            </Button>
          )}
        </div>
      </Card>
    </div>
  );
}

export default IntegrationDetailView;
