'use client';

import { useState, useEffect, useRef, useMemo } from 'react';
import { useItemTypes } from '@/features/library/sdk/queries/catalog.queries';
import { useCollectionsQuery } from '@/features/library/sdk/queries/collections.queries';
import { useTags } from '@/features/library/sdk/queries/tags.queries';
import { useSavedSearches, useSavedSearchResults } from '@/features/library/sdk/queries/saved-searches.queries';

export {
  useSavedSearches,
  useSavedSearchResults,
};
import { extractServerErrorMessage } from '@/features/library/types/core.types';
import { mapRegistryItemTypes } from '@/features/library/domain/metadata/item-type-registry';
import type {
  CreateSavedSearchInput,
  SavedSearchField,
  SavedSearchOperator,
  SavedSearchConditionGroup,
  SavedSearch,
} from '@/features/library/types/ingestion.types';
import { getDefaultSortDirection } from '@/features/library/types/ingestion.types';
import type { Item } from '@/features/library/types/items.types';
import type { ConditionRow } from '@/features/library/domain/saved-search-ast';
import { SavedSearchAstEngine } from '@/features/library/domain/saved-search-ast';
import { getCanonicalSpaceId, isProjectSpaceId } from '@/shared/lib/space-scope';

export type SavedSearchBuilderSortBy =
  | 'dateAdded'
  | 'updatedAt'
  | 'year'
  | 'title'
  | 'creator'
  | 'publicationTitle'
  | 'citationKey';

interface UseSavedSearchBuilderParams {
  open: boolean;
  savedSearch?: SavedSearch | null;
  spaceId?: string;
  onSubmit: (data: CreateSavedSearchInput) => Promise<unknown> | void;
  onOpenChange: (open: boolean) => void;
}

function resolveSavedSearchScope(
  search?: SavedSearch | null,
  rawSpaceId?: string,
): string {
  const isVirtualView = (value?: string | null) =>
    !value || ['all', 'trash', 'duplicates', 'unfiled'].includes(value);

  if (search) {
    const legacySearch = search as SavedSearch & {
      projectId?: string;
      spaceType?: string;
      userId?: string;
      createdById?: string;
    };
    if (isProjectSpaceId(legacySearch.projectId)) {
      return legacySearch.projectId;
    }
    if (legacySearch.spaceType === 'personal') {
      return getCanonicalSpaceId() ?? '';
    }
    const creatorId = legacySearch.createdById || legacySearch.userId;
    if (isProjectSpaceId(search.spaceId) && search.spaceId !== creatorId) {
      return search.spaceId;
    }
    if (search.spaceId && creatorId && search.spaceId === creatorId) {
      return getCanonicalSpaceId() ?? '';
    }
  }
  return !isVirtualView(rawSpaceId) && isProjectSpaceId(rawSpaceId)
    ? rawSpaceId
    : getCanonicalSpaceId() ?? '';
}

export function useSavedSearchBuilder({
  open,
  savedSearch,
  spaceId = getCanonicalSpaceId() ?? '',
  onSubmit,
  onOpenChange,
}: UseSavedSearchBuilderParams) {
  const [targetScope, setTargetScope] = useState<string>(() =>
    resolveSavedSearchScope(savedSearch, spaceId),
  );

  const { types: registryItemTypes } = useItemTypes(targetScope);
  const itemTypeOptions = useMemo(() => {
    return mapRegistryItemTypes(registryItemTypes)
      .filter(
        (t) =>
          t.isBibliographic !== false &&
          !t.isSpecial &&
          t.itemType !== 'attachment' &&
          t.itemType !== 'note' &&
          t.itemType !== 'annotation',
      )
      .map((t) => ({ value: t.itemType, label: t.label }))
      .sort((a, b) => a.label.localeCompare(b.label));
  }, [registryItemTypes]);

  const { data: collections = [] } = useCollectionsQuery(targetScope, {
    enabled: open,
  });
  const { tags } = useTags(targetScope, { enabled: open });
  const { previewConditions } = useSavedSearches(targetScope, { enabled: false });
  const tagList = useMemo(
    () =>
      Array.from(
        new Set<string>(
          tags.map((t: { name?: string } | string) =>
            typeof t === 'string' ? t : t?.name || '',
          ),
        ),
      ).filter(Boolean),
    [tags],
  );

  const [name, setName] = useState('');
  const [conjunction, setConjunction] = useState<'AND' | 'OR'>('AND');
  const [sortBy, setSortByState] = useState<SavedSearchBuilderSortBy>('dateAdded');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');

  const setSortBy = (nextSortBy: SavedSearchBuilderSortBy) => {
    setSortByState(nextSortBy);
    setSortOrder(getDefaultSortDirection(nextSortBy));
  };

  const [searchSubcollections, setSearchSubcollections] = useState(true);
  const [showOnlyTopLevel, setShowOnlyTopLevel] = useState(false);
  const [includeParentAndChild, setIncludeParentAndChild] = useState(true);

  const [conditions, setConditions] = useState<ConditionRow[]>(
    () => SavedSearchAstEngine.hydrate(null).rows,
  );
  const [preservedNestedGroups, setPreservedNestedGroups] = useState<SavedSearchConditionGroup[]>(
    [],
  );
  const [error, setError] = useState<string | null>(null);

  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [previewSamples, setPreviewSamples] = useState<Item[]>([]);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);
  const debounceRef = useRef<NodeJS.Timeout | null>(null);
  const previewRequestSeqRef = useRef(0);

  const hydrationKey = `${String(open)}::${savedSearch?.id ?? ''}::${savedSearch?.updatedAt ?? ''}::${spaceId}`;
  const [prevHydrationKey, setPrevHydrationKey] = useState(hydrationKey);

  if (prevHydrationKey !== hydrationKey) {
    setPrevHydrationKey(hydrationKey);
    if (!open) {
      setIsPreviewLoading(false);
    } else {
      setTargetScope(resolveSavedSearchScope(savedSearch, spaceId));

      if (savedSearch) {
        setName(savedSearch.name || '');
        const rawGroup =
          typeof savedSearch.conditions === 'object' && savedSearch.conditions !== null
            ? savedSearch.conditions
            : null;
        const hydrated = SavedSearchAstEngine.hydrate(rawGroup);
        const conj = savedSearch.conjunction || hydrated.conjunction;
        setConjunction(conj === 'OR' ? 'OR' : 'AND');

        const rawSort = savedSearch.sortBy;
        const normalizedSort: SavedSearchBuilderSortBy =
          rawSort === 'year' ||
          rawSort === 'title' ||
          rawSort === 'creator' ||
          rawSort === 'updatedAt' ||
          rawSort === 'publicationTitle' ||
          rawSort === 'citationKey'
            ? rawSort
            : rawSort === 'authors'
              ? 'creator'
              : rawSort === 'publication'
                ? 'publicationTitle'
                : 'dateAdded';
        setSortByState(normalizedSort);
        setSortOrder(savedSearch.sortOrder || getDefaultSortDirection(normalizedSort));

        const scopeOpts = savedSearch.scopeOptions || hydrated.scopeOptions;
        setSearchSubcollections(scopeOpts.searchSubcollections);
        setShowOnlyTopLevel(scopeOpts.showOnlyTopLevel);
        setIncludeParentAndChild(scopeOpts.includeParentsAndChildren);

        setPreservedNestedGroups(hydrated.preservedGroups);
        setConditions(hydrated.rows);
      } else {
        const hydrated = SavedSearchAstEngine.hydrate(null);
        setPreservedNestedGroups([]);
        setName('');
        setConjunction(hydrated.conjunction);
        setSortByState('dateAdded');
        setSortOrder('desc');
        setSearchSubcollections(hydrated.scopeOptions.searchSubcollections);
        setShowOnlyTopLevel(hydrated.scopeOptions.showOnlyTopLevel);
        setIncludeParentAndChild(hydrated.scopeOptions.includeParentsAndChildren);
        setConditions(hydrated.rows);
      }
      setError(null);
      setPreviewCount(null);
      setPreviewSamples([]);
    }
  }

  useEffect(() => {
    if (!open) {
      previewRequestSeqRef.current += 1;
      if (debounceRef.current) {
        clearTimeout(debounceRef.current);
      }
    }
  }, [open]);

  const activePreviewValidation = useMemo(
    () =>
      SavedSearchAstEngine.validate(
        conditions,
        conjunction,
        preservedNestedGroups,
        'preview',
        {
          searchSubcollections,
          showOnlyTopLevel,
          includeParentsAndChildren: includeParentAndChild,
        },
      ),
    [
      conditions,
      conjunction,
      preservedNestedGroups,
      searchSubcollections,
      showOnlyTopLevel,
      includeParentAndChild,
    ],
  );

  useEffect(() => {
    if (!open) return undefined;

    if (debounceRef.current) {
      clearTimeout(debounceRef.current);
    }

    if (!activePreviewValidation.hasActiveConditions) {
      previewRequestSeqRef.current += 1;
      return undefined;
    }

    let cancelled = false;

    debounceRef.current = setTimeout(() => {
      setIsPreviewLoading(true);
      const seq = ++previewRequestSeqRef.current;
      void previewConditions({
        conditions: activePreviewValidation.payload,
        sortBy,
        sortOrder,
        scopeOptions: activePreviewValidation.payload.scopeOptions,
        spaceId: targetScope,
      })
        .then((res) => {
          if (!cancelled && seq === previewRequestSeqRef.current) {
            setPreviewCount(res.count ?? 0);
            setPreviewSamples(res.sampleItems || []);
          }
        })
        .catch(() => {
          // Silently ignore preview errors during active typing
        })
        .finally(() => {
          if (!cancelled && seq === previewRequestSeqRef.current) {
            setIsPreviewLoading(false);
          }
        });
    }, 350);

    return () => {
      cancelled = true;
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [
    activePreviewValidation,
    open,
    sortBy,
    sortOrder,
    previewConditions,
    targetScope,
  ]);

  const handleAddCondition = (afterIndex?: number) => {
    const newRow: ConditionRow = {
      id: `row-${Date.now()}-${Math.random().toString(36).substring(2, 5)}`,
      field: 'title',
      operator: 'contains',
      value: '',
    };

    if (typeof afterIndex === 'number') {
      const updated = [...conditions];
      updated.splice(afterIndex + 1, 0, newRow);
      setConditions(updated);
    } else {
      setConditions((prev) => [...prev, newRow]);
    }
  };

  const handleRemoveCondition = (id: string) => {
    if (conditions.length <= 1) return;
    setConditions((prev) => prev.filter((c) => c.id !== id));
  };

  const handleFieldChange = (id: string, newField: SavedSearchField) => {
    setConditions((prev) =>
      prev.map((c) =>
        c.id === id
          ? SavedSearchAstEngine.transitionCondition(
              c,
              { field: newField },
              { itemTypeOptions, collections },
            )
          : c,
      ),
    );
  };

  const handleOperatorChange = (id: string, newOperator: SavedSearchOperator) => {
    setConditions((prev) =>
      prev.map((c) =>
        c.id === id
          ? SavedSearchAstEngine.transitionCondition(c, { operator: newOperator })
          : c,
      ),
    );
  };

  const handleValueChange = (id: string, newValue: string) => {
    setConditions((prev) =>
      prev.map((c) =>
        c.id === id
          ? SavedSearchAstEngine.transitionCondition(c, { value: newValue })
          : c,
      ),
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const validation = SavedSearchAstEngine.validate(
      conditions,
      conjunction,
      preservedNestedGroups,
      'submit',
      {
        searchSubcollections,
        showOnlyTopLevel,
        includeParentsAndChildren: includeParentAndChild,
      },
    );

    if (!validation.valid) {
      setError(
        validation.errors[0] ||
          'Please enter or select a search value for every condition.',
      );
      return;
    }

    const resolvedName =
      name.trim() ||
      SavedSearchAstEngine.synthesizeAutoName(conditions, { collections });

    setError(null);

    const payload: CreateSavedSearchInput = {
      name: resolvedName,
      conjunction,
      conditions: validation.payload,
      ...(validation.payload.scopeOptions
        ? { scopeOptions: validation.payload.scopeOptions }
        : {}),
      sortBy,
      sortOrder,
      spaceId: targetScope,
    };

    try {
      await onSubmit(payload);
      onOpenChange(false);
    } catch (err: unknown) {
      setError(
        extractServerErrorMessage(
          err,
          'Failed to save search. Please verify your conditions and try again.',
        ),
      );
    }
  };

  const isDirty = useMemo(() => {
    if (savedSearch) {
      return true;
    }
    if (name.trim().length > 0) return true;
    if (conditions.length > 1) return true;
    return conditions.some((c) => Boolean(c.value && c.value.trim()));
  }, [savedSearch, name, conditions]);

  return {
    targetScope,
    setTargetScope,
    itemTypeOptions,
    collections,
    tagList,
    name,
    setName,
    conjunction,
    setConjunction,
    sortBy,
    setSortBy,
    sortOrder,
    setSortOrder,
    searchSubcollections,
    setSearchSubcollections,
    showOnlyTopLevel,
    setShowOnlyTopLevel,
    includeParentAndChild,
    setIncludeParentAndChild,
    conditions,
    error,
    setError,
    isDirty,
    previewCount: activePreviewValidation.hasActiveConditions ? previewCount : null,
    previewSamples: activePreviewValidation.hasActiveConditions ? previewSamples : [],
    isPreviewLoading: activePreviewValidation.hasActiveConditions ? isPreviewLoading : false,
    handleAddCondition,
    handleRemoveCondition,
    handleFieldChange,
    handleOperatorChange,
    handleValueChange,
    handleSubmit,
  };
}
