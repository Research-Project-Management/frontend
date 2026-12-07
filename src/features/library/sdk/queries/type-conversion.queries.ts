'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { sdkNotify as toast } from '@/features/library/sdk/ports';
import { ItemsService } from '../clients/items.client';
import type {
  DroppedField,
  FieldMappingChange,
  CreatorRoleChange,
  TypeConversionPreview,
} from '@/features/library/types/core.types';
import { mapBackendItem } from '@/features/library/domain/metadata/mapper';
import { asRecord } from '@/features/library/domain/type-guards';
import { itemKeys, normalizeSpaceId } from '@/features/library/sdk/query-keys';
import {
  patchItemAcrossScopeCaches,
  invalidateLibraryCatalogDependencies,
  resolveCachedItemFromScope,
} from './cache-patcher.queries';

export type {
  DroppedField,
  FieldMappingChange,
  CreatorRoleChange,
  TypeConversionPreview,
};

function unwrapTypeConversionPreview(
  res:
    | { preview?: TypeConversionPreview; data?: TypeConversionPreview }
    | TypeConversionPreview,
): TypeConversionPreview {
  if ('preview' in res && res.preview) return res.preview;
  if ('data' in res && res.data) return res.data;
  if ('targetType' in res) return res;
  return {
    sourceType: '',
    targetType: '',
    preservedFields: [],
    droppedFields: [],
  };
}

export function useItemTypeConversionPreviewQuery(
  spaceId: string,
  itemId: string | undefined,
  targetType: string | undefined,
  enabled = true,
) {
  const effectiveSpaceId = normalizeSpaceId(spaceId);

  return useQuery({
    queryKey: itemKeys.typeConversionPreview(effectiveSpaceId, itemId, targetType),
    queryFn: () =>
      ItemsService.previewConvertType(
        effectiveSpaceId,
        itemId || '',
        targetType || '',
        true,
      ).then(unwrapTypeConversionPreview),
    enabled: Boolean(enabled && itemId && targetType),
  });
}

export function useItemTypeConversion(spaceId?: string) {
  const queryClient = useQueryClient();
  const effectiveSpaceId = normalizeSpaceId(spaceId);

  const convertMutation = useMutation({
    mutationFn: ({
      itemId,
      targetType,
      expectedVersion,
      retainUnmappedInExtra = true,
      silent: _silent = false,
    }: {
      itemId: string;
      targetType: string;
      expectedVersion?: number;
      retainUnmappedInExtra?: boolean;
      silent?: boolean;
    }) => {
      const resolvedExpectedVersion =
        expectedVersion ??
        resolveCachedItemFromScope(queryClient, effectiveSpaceId, itemId)?.version;
      return ItemsService.convertType(
        effectiveSpaceId,
        itemId,
        targetType,
        resolvedExpectedVersion,
        retainUnmappedInExtra,
      );
    },
    onSuccess: (data, variables) => {
      const dataRec = asRecord(data);
      const rawUpdated = asRecord(dataRec?.item) ?? asRecord(dataRec?.data) ?? dataRec;
      if (rawUpdated && typeof rawUpdated.id === 'string') {
        const mapped = mapBackendItem(rawUpdated);
        patchItemAcrossScopeCaches(queryClient, effectiveSpaceId, variables.itemId, mapped);
      }
      void invalidateLibraryCatalogDependencies(queryClient, effectiveSpaceId, {
        itemId: variables.itemId,
        itemsList: true,
        counts: true,
        smartCollections: true,
      });
      if (!variables.silent) {
        toast.success('Item type converted', {
          description: variables.retainUnmappedInExtra
            ? 'Unmapped fields have been preserved in Extra.'
            : undefined,
          id: 'type-conversion',
        });
      }
    },
    onError: (err: Error, variables) => {
      void queryClient.invalidateQueries({
        queryKey: itemKeys.byId(effectiveSpaceId, variables.itemId),
      });
      toast.error('Conversion failed', {
        description: err.message || 'Could not convert item type.',
        id: 'type-conversion',
      });
    },
  });

  return {
    convertAsync: convertMutation.mutateAsync,
    isConverting: convertMutation.isPending,
  };
}

