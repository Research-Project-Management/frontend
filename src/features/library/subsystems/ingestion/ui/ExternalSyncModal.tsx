'use client';

import React, { useState, useId } from 'react';
import { ChevronDown, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { Button } from '@/shared/components/ui/button';
import { Checkbox } from '@/shared/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/shared/components/ui/popover';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/shared/components/ui/tooltip';
import { Label } from '@/shared/components/ui/label';
import { ZoteroIcon, MendeleyIcon } from '@/shared/components/icons/IntegrationIcons';
import {
  useIntegrations,
  useRemoteCollections,
} from '@/features/library/core/adapters/external-features.adapter';
import { useSyncExternalBibtexMutation } from '@/features/library/subsystems/ingestion/core/ingestion.coordinator';
import type { Collection } from '@/features/library/types/core.types';

interface ExternalSyncModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultProvider?: 'zotero' | 'mendeley';
  spaceId?: string;
  collections?: Collection[];
  defaultCollectionId?: string | null;
}

export default function ExternalSyncModal({
  open,
  onOpenChange,
  defaultProvider = 'zotero',
  spaceId = 'user',
  collections = [],
  defaultCollectionId = null,
}: ExternalSyncModalProps) {
  const activeProvider = defaultProvider;
  const providerLabel = activeProvider === 'mendeley' ? 'Mendeley' : 'Zotero';
  const ProviderIcon = activeProvider === 'mendeley' ? MendeleyIcon : ZoteroIcon;
  const syncExternalBibtexMutation = useSyncExternalBibtexMutation(spaceId);
  const [selectedRemoteCollections, setSelectedRemoteCollections] = useState<string[]>([]);
  const [targetCollectionIds, setTargetCollectionIds] = useState<string[]>(
    defaultCollectionId ? [defaultCollectionId] : ['__root__'],
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [sourceOpen, setSourceOpen] = useState(false);
  const [destOpen, setDestOpen] = useState(false);
  const sourceCollectionSelectId = useId();
  const targetCollectionSelectId = useId();

  const [prevDefaultCollectionId, setPrevDefaultCollectionId] = useState(defaultCollectionId);
  if (prevDefaultCollectionId !== defaultCollectionId) {
    setPrevDefaultCollectionId(defaultCollectionId);
    setTargetCollectionIds(defaultCollectionId ? [defaultCollectionId] : ['__root__']);
  }

  const {
    integrations,
    connect,
    isConnecting,
    disconnect,
    isDisconnecting,
  } = useIntegrations();

  const currentIntegration = integrations.find((i) => i.provider === activeProvider);
  const isConnected =
    currentIntegration?.status === 'connected' &&
    !currentIntegration.needsReconnect;

  const {
    data: remoteCollections = [],
    isLoading: isLoadingRemoteCollections,
    refetch: refetchCollections,
  } = useRemoteCollections(activeProvider, open && isConnected);

  const toggleRemoteCollection = (id: string) => {
    const rootId = remoteCollections[0]?.id;
    setSelectedRemoteCollections((prev) => {
      const base = prev.length > 0 ? prev : rootId ? [rootId] : [];
      if (rootId && id === rootId) {
        return [rootId];
      }
      const withoutRoot = rootId ? base.filter((item) => item !== rootId) : base;
      const next = withoutRoot.includes(id)
        ? withoutRoot.filter((item) => item !== id)
        : [...withoutRoot, id];
      return next.length > 0 ? next : rootId ? [rootId] : [];
    });
  };

  const toggleTargetCollection = (id: string) => {
    setTargetCollectionIds((prev) => {
      if (id === '__root__') {
        return ['__root__'];
      }
      const withoutRoot = prev.filter((item) => item !== '__root__');
      const next = withoutRoot.includes(id)
        ? withoutRoot.filter((item) => item !== id)
        : [...withoutRoot, id];
      return next.length > 0 ? next : ['__root__'];
    });
  };

  const firstRemoteCollectionId = remoteCollections[0]?.id;
  const effectiveSelectedRemoteCollections =
    selectedRemoteCollections.length > 0
      ? selectedRemoteCollections
      : firstRemoteCollectionId
        ? [firstRemoteCollectionId]
        : [];

  const selectedRemoteSet = new Set(effectiveSelectedRemoteCollections);
  const targetCollectionSet = new Set(targetCollectionIds);

  const handleSyncToLibrary = async () => {
    if (effectiveSelectedRemoteCollections.length === 0) {
      toast.warning('Please select at least one collection');
      return;
    }

    setIsSyncing(true);

    try {
      const destinations = targetCollectionSet.has('__root__')
        ? [undefined]
        : targetCollectionIds;
      const remoteNameById = new Map(
        remoteCollections.map((c) => [
          c.id,
          c.name.replace(/\s*\(Entire Library\)\s*$/i, ''),
        ]),
      );

      let importedAny = false;
      for (const remoteId of effectiveSelectedRemoteCollections) {
        const remoteColName = remoteNameById.get(remoteId) || providerLabel;
        for (const destinationCollectionId of destinations) {
          const syncRes = await syncExternalBibtexMutation.mutateAsync({
            provider: activeProvider,
            remoteCollectionId: remoteId,
            collectionId: destinationCollectionId,
            remoteCollectionName: remoteColName,
          });
          if (!(syncRes && typeof syncRes === 'object' && 'empty' in syncRes && syncRes.empty)) {
            importedAny = true;
          }
        }
      }

      if (!importedAny) {
        toast.info('No references found in the selected collections.');
        return;
      }

      toast.success(`Synced from ${providerLabel}.`);
      onOpenChange(false);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to sync references into Library.';
      toast.error(msg);
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (isSyncing) return;
        onOpenChange(v);
      }}
    >
      <DialogContent
        onOpenAutoFocus={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => {
          if (isSyncing) {
            e.preventDefault();
          }
        }}
        className="sm:max-w-[440px] p-0 gap-0 overflow-hidden border-border bg-background"
      >
        <DialogHeader className="px-5 pt-5 pb-2">
          <DialogTitle className="text-sm font-semibold text-foreground flex items-center gap-2">
            <ProviderIcon className="size-4 shrink-0" />
            <span>Sync with {providerLabel}</span>
          </DialogTitle>
          <DialogDescription className="sr-only">
            Sync collections from your {providerLabel} account.
          </DialogDescription>
        </DialogHeader>

        <div className="px-5 py-2 space-y-4">
          {!isConnected ? (
            <p className="text-13 text-muted-foreground leading-relaxed">
              Connect your {providerLabel} account to import references and collections.
            </p>
          ) : (
            <div className="space-y-4">
              {/* Connected Account Row */}
              <div className="flex items-center justify-between gap-3 py-1">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="size-1.5 rounded-full bg-success shrink-0" />
                  <span className="text-xs font-medium text-foreground truncate">
                    {currentIntegration?.accountName ||
                      currentIntegration?.accountEmail ||
                      `${providerLabel} account`}
                  </span>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => refetchCollections()}
                        disabled={isLoadingRemoteCollections}
                        aria-label="Refresh collections"
                        className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        <RefreshCw
                          className={`size-3.5 ${isLoadingRemoteCollections ? 'animate-spin' : ''}`}
                        />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="top" sideOffset={6} className="text-11">
                      Refresh collections
                    </TooltipContent>
                  </Tooltip>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => disconnect(activeProvider)}
                    disabled={isDisconnecting}
                    className="h-7 px-2 text-11 text-muted-foreground hover:text-destructive cursor-pointer"
                  >
                    Disconnect
                  </Button>
                </div>
              </div>

              {/* Collection Pickers */}
              <div className="space-y-3.5">
                <div className="space-y-1.5">
                  <Label
                    htmlFor={sourceCollectionSelectId}
                    className="text-xs font-medium text-foreground block"
                  >
                    Source
                  </Label>
                  <Popover modal={true} open={sourceOpen} onOpenChange={setSourceOpen}>
                    <PopoverTrigger asChild>
                      <button
                        id={sourceCollectionSelectId}
                        type="button"
                        disabled={isLoadingRemoteCollections}
                        className="w-full h-8.5 px-3 rounded-md border border-border bg-background text-xs text-foreground flex items-center justify-between gap-2 hover:bg-muted/40 transition-colors cursor-pointer disabled:opacity-50 outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      >
                        <span className="truncate">
                          {isLoadingRemoteCollections
                            ? 'Loading collections...'
                            : effectiveSelectedRemoteCollections.length === 0
                              ? 'Select collections'
                              : effectiveSelectedRemoteCollections.length === 1
                                ? remoteCollections
                                    .find((c) => c.id === effectiveSelectedRemoteCollections[0])
                                    ?.name.replace(/\s*\(Entire Library\)\s*$/i, '') ||
                                  '1 selected'
                                : `${effectiveSelectedRemoteCollections.length} selected`}
                        </span>
                        <ChevronDown className="size-3.5 text-muted-foreground shrink-0" />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent
                      align="start"
                      sideOffset={4}
                      className="w-[var(--radix-popover-trigger-width)] p-1 rounded-md border border-border bg-popover shadow-overlay"
                    >
                      <div
                        onWheel={(e) => e.stopPropagation()}
                        className="max-h-52 overflow-y-auto overscroll-contain space-y-0.5"
                      >
                        {remoteCollections.map((col) => {
                          const checked = selectedRemoteSet.has(col.id);
                          const label = col.name.replace(/\s*\(Entire Library\)\s*$/i, '');
                          return (
                            <button
                              key={col.id}
                              type="button"
                              onClick={() => toggleRemoteCollection(col.id)}
                              className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-sm text-left text-xs text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
                            >
                              <Checkbox
                                checked={checked}
                                tabIndex={-1}
                                aria-hidden="true"
                                className="pointer-events-none"
                              />
                              <span className="truncate">{label}</span>
                            </button>
                          );
                        })}
                      </div>
                    </PopoverContent>
                  </Popover>
                </div>

                <div className="space-y-1.5">
                  <Label
                    htmlFor={targetCollectionSelectId}
                    className="text-xs font-medium text-foreground block"
                  >
                    Destination
                  </Label>
                  <Popover modal={true} open={destOpen} onOpenChange={setDestOpen}>
                    <PopoverTrigger asChild>
                      <button
                        id={targetCollectionSelectId}
                        type="button"
                        className="w-full h-8.5 px-3 rounded-md border border-border bg-background text-xs text-foreground flex items-center justify-between gap-2 hover:bg-muted/40 transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      >
                        <span className="truncate">
                          {targetCollectionIds.includes('__root__')
                            ? 'My Library'
                            : targetCollectionIds.length === 1
                              ? collections.find((c) => c.id === targetCollectionIds[0])?.name ||
                                'My Library'
                              : `${targetCollectionIds.length} selected`}
                        </span>
                        <ChevronDown className="size-3.5 text-muted-foreground shrink-0" />
                      </button>
                    </PopoverTrigger>
                    <PopoverContent
                      align="start"
                      sideOffset={4}
                      className="w-[var(--radix-popover-trigger-width)] p-1 rounded-md border border-border bg-popover shadow-overlay"
                    >
                      <div
                        onWheel={(e) => e.stopPropagation()}
                        className="max-h-52 overflow-y-auto overscroll-contain space-y-0.5"
                      >
                        {[
                          { id: '__root__', name: 'My Library' },
                          ...collections.map((col) => ({ id: col.id, name: col.name })),
                        ].map((col) => {
                          const checked = targetCollectionSet.has(col.id);
                          return (
                            <button
                              key={col.id}
                              type="button"
                              onClick={() => toggleTargetCollection(col.id)}
                              className="w-full flex items-center gap-2.5 px-2 py-1.5 rounded-sm text-left text-xs text-foreground hover:bg-muted/60 transition-colors cursor-pointer"
                            >
                              <Checkbox
                                checked={checked}
                                tabIndex={-1}
                                aria-hidden="true"
                                className="pointer-events-none"
                              />
                              <span className="truncate">{col.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </PopoverContent>
                  </Popover>
                </div>
              </div>
            </div>
          )}
        </div>

        <DialogFooter className="px-5 pt-3 pb-4 flex items-center justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            disabled={isSyncing || isConnecting}
            onClick={() => onOpenChange(false)}
            className="h-8 text-xs cursor-pointer"
          >
            Cancel
          </Button>
          {!isConnected ? (
            <Button
              type="button"
              size="sm"
              disabled={isConnecting}
              onClick={() => connect(activeProvider)}
              className="h-8 px-3.5 text-xs font-medium cursor-pointer"
            >
              {isConnecting ? 'Redirecting...' : `Continue with ${providerLabel}`}
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              disabled={effectiveSelectedRemoteCollections.length === 0 || isSyncing}
              onClick={handleSyncToLibrary}
              className="h-8 px-3.5 text-xs font-medium gap-1.5 cursor-pointer"
            >
              {isSyncing && <RefreshCw className="size-3.5 animate-spin" />}
              {isSyncing ? 'Syncing...' : 'Sync'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
