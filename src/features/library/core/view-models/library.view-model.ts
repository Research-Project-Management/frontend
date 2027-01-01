/**
 * Kernel Library View-Model Facade
 * Closed Layered Architecture facade: UI imports presentation/domain helpers
 * through core/ rather than skipping layers directly into domain/.
 */
export * from '@/features/library/domain/citations';
export * from '@/features/library/domain/collection-tree';
export * from '@/features/library/domain/creators';
export * from '@/features/library/domain/identifiers';
export * from '@/features/library/domain/item-sort';
export * from '@/features/library/domain/metadata/field-schema';
export * from '@/features/library/domain/metadata/item-type-mappings';
export * from '@/features/library/domain/metadata/item-type-registry';
export * from '@/features/library/domain/metadata/mapper';
export * from '@/features/library/domain/permissions.policy';
export * from '@/features/library/domain/saved-search-ast';
export * from '@/features/library/domain/system-views.policy';
export * from '@/features/library/domain/type-guards';
export { itemCanOpenInReader } from '@/features/library/subsystems/reader/domain/reader-attachments';
export { LIBRARY_UPLOAD_EXTENSIONS, partitionLibraryUploadFiles } from '@/features/library/subsystems/ingestion/domain/upload-file-policy';
