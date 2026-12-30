'use client';

import { Button } from '@/shared/components/ui/button';
import React, { useEffect, useMemo } from 'react';
import { Check, ChevronDown } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { cn } from '@/shared/lib/utils';
import {
  useAiByokStatus,
  useAiModelsQuery,
  useSelectedAiModel,
  type AiModelInfo,
} from '../../engine/queries';
import { getUnavailableModelIds, markModelUnavailable } from '../../transport/preferences';

const FALLBACK_MODELS: readonly AiModelInfo[] = [
  {
    id: 'auto',
    label: 'Auto',
    provider: 'Flux Gateway',
    tier: 'auto',
    context_window: 128_000,
    is_default: true,
  },
];

export interface ModelSelectorProps {
  compact?: boolean;
  disabled?: boolean;
}

export function ModelSelector({
  compact = false,
  disabled = false,
}: ModelSelectorProps) {
  const byok = useAiByokStatus();
  const { data } = useAiModelsQuery();
  const [selectedModelId, setSelectedModelId] = useSelectedAiModel();
  const unavailable = useMemo(() => new Set(getUnavailableModelIds()), [data, selectedModelId]);

  useEffect(() => {
    if (selectedModelId !== 'auto' && unavailable.has(selectedModelId)) {
      markModelUnavailable(selectedModelId);
    }
  }, [selectedModelId, unavailable]);

  if (byok.isActive) {
    return null;
  }

  const catalogModels = (data ?? []).filter(
    (model) => model.user_selectable !== false && !unavailable.has(model.id),
  );
  const models = catalogModels.length > 0 ? catalogModels : FALLBACK_MODELS;
  const active =
    models.find((m) => m.id === selectedModelId) ??
    models.find((m) => m.is_default) ??
    models[0];

  const triggerLabel = active?.label || 'Auto';

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost"
          type="button"
          disabled={disabled}
          aria-label="Select AI model"
          className={cn(
            'py-0 inline-flex items-center gap-1 rounded-md transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring select-none max-w-[160px]',
            'text-muted-foreground hover:text-foreground hover:bg-muted data-[state=open]:bg-muted data-[state=open]:text-foreground',
            compact ? 'h-7 px-2 text-11 has-[>svg]:px-2' : 'h-8 px-2.5 text-12 has-[>svg]:px-2.5',
            disabled && 'opacity-40 cursor-not-allowed disabled:opacity-40',
          )}
        >
          <span className="truncate font-medium">{triggerLabel}</span>
          <ChevronDown className="size-3 shrink-0 opacity-70" aria-hidden="true" />
        </Button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="start"
        side="top"
        sideOffset={8}
        className="w-52 p-1 rounded-lg shadow-overlay border border-border bg-popover text-foreground select-none space-y-0.5"
      >
        {models.map((item) => {
          const isSelected = active?.id === item.id;
          return (
            <DropdownMenuItem
              key={item.id}
              onClick={() => setSelectedModelId(item.id)}
              className="h-8 flex items-center justify-between gap-2 px-2.5 rounded-md cursor-pointer hover:bg-muted focus:bg-muted text-foreground"
            >
              <span
                className={cn(
                  'truncate text-13',
                  isSelected ? 'font-medium text-foreground' : 'font-normal text-foreground/90',
                )}
              >
                {item.label}
              </span>
              {isSelected && (
                <Check className="size-3.5 text-foreground shrink-0" aria-hidden="true" />
              )}
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
