/**
 * Pure TypeScript Contracts for Library Bibliographic Item-Type Schema (Zotero Schema v42).
 *
 * `types/` is the lowest contract layer and MUST stay 100% free of runtime imports
 * from `domain/`, `sdk/`, `core/`, or `ui/`.
 * Runtime registry & helpers live in `@/features/library/domain/metadata/item-type-registry`.
 */

export interface SchemaFieldDefinition {
  field: string;
  label: string;
  placeholder?: string;
  type: 'text' | 'textarea' | 'date' | 'number' | 'url';
  category?: 'core' | 'venue' | 'publication' | 'identifiers' | 'archive' | 'extra';
  mono?: boolean;
  /** Canonical semantic field supplied by Zotero Schema v42 baseField mappings */
  baseField?: string;
  order?: number;
}

export interface ItemTypeCategoryGroup {
  id: string;
  label: string;
  types: { value: string; label: string }[];
}

export interface SchemaCreatorTypeDefinition {
  creatorType: string;
  label: string;
  primary?: boolean;
}

export type ItemFieldDefinition = SchemaFieldDefinition;

export interface SchemaItemTypeDefinition {
  itemType: string;
  label: string;
  category?: 'academic' | 'books' | 'articles' | 'legal' | 'media' | 'documents' | 'special';
  primaryCreatorType: string;
  creatorTypes: SchemaCreatorTypeDefinition[];
  fields: SchemaFieldDefinition[];
  isBibliographic?: boolean;
  isSpecial?: boolean;
}

export interface RegistryItemTypeDefinition {
  itemType: string;
  label: string;
  category: SchemaItemTypeDefinition['category'];
  primaryCreatorType: string;
  creatorTypes: SchemaCreatorTypeDefinition[];
  fields: Array<{
    key?: string;
    field?: string;
    label: string;
    placeholder?: string;
    type?: SchemaFieldDefinition['type'];
    category?: SchemaFieldDefinition['category'];
    mono?: boolean;
    baseField?: string;
    order?: number;
  }>;
  isBibliographic?: boolean;
  isSpecial?: boolean;
}
