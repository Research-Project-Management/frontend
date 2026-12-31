import type {
  Collection,
  CollectionFormValues,
  Item,
} from '@/features/library/types/core.types';
import type { SavedFeedSubscription, SavedSearch } from '@/features/library/types/ingestion.types';

export interface LibraryModalPayload {
  item?: Item;
  itemId?: string;
  currentType?: string;
  itemTitle?: string;
  spaceId?: string;
  items?: Item[];
  duplicates?: Item[];
  recommendedMasterId?: string;
  targetType?: string;
  collectionId?: string;
  collection?: Collection;
  name?: string;
  color?: string;
  initialName?: string;
  initialDescription?: string;
  initialColor?: string;
  parentId?: string | null;
  parentCollectionId?: string | null;
  collections?: Collection[];
  rootLabel?: string;
  rootType?: 'personal' | 'project';
  onSubmit?: (data: CollectionFormValues) => void | Promise<void>;
  title?: string;
  description?: string;
  confirmLabel?: string;
  itemIds?: string[];
  permanent?: boolean;
  files?: File[];
  initialFiles?: File[];
  mode?: 'file' | 'folder';
  savedSearch?: SavedSearch | null;
  provider?: 'zotero' | 'mendeley';
  onConfirm?: (options?: {
    contributorId?: string | null;
    isPublic?: boolean;
    openAccessLicense?: string | null;
    includeAttachments?: boolean;
  }) => Promise<void> | void;
  onDismissDuplicate?: (itemIds: string[]) => void | Promise<void>;
  assignToItemId?: string;
  currentCollectionIds?: string[];
  existingTitles?: string[];
  currentStyleId?: string;
  onSelectStyle?: (style: { id: string; label: string }) => void;
  feed?: SavedFeedSubscription | null;
}
