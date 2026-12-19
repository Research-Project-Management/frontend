'use client';

import React from 'react';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/components/ui/button';
import {
  PagesStackIllustration,
  PagesSearchStackIllustration,
  PagesLabelStackIllustration,
  PagesArchivedStackIllustration,
  PagesStarredStackIllustration,
  PagesReviewStackIllustration,
  PagesTemplatesStackIllustration,
} from './PagesIllustrations';

export interface PagesEmptyStateProps {
  searchQuery?: string;
  onClearSearch?: () => void;
  labelName?: string;
  onClearFilter?: () => void;
  variant?:
    | 'default'
    | 'search'
    | 'label'
    | 'starred'
    | 'needs-review'
    | 'templates'
    | 'system-templates'
    | 'archived'
    | 'trash';
  isProjectMode?: boolean;
  className?: string;
}

type PagesEmptyVariant =
  | 'default'
  | 'search'
  | 'label'
  | 'starred'
  | 'needs-review'
  | 'templates'
  | 'system-templates'
  | 'archived'
  | 'trash';

interface PagesEmptyConfig {
  illustration: React.ComponentType<{ className?: string }>;
  title: string;
  description: string;
}

export function PagesEmptyState({
  searchQuery = '',
  onClearSearch,
  labelName,
  onClearFilter,
  variant: propVariant,
  isProjectMode = false,
  className,
}: PagesEmptyStateProps) {
  const isSearchActive = Boolean(searchQuery.trim());

  const variant: PagesEmptyVariant = (() => {
    if (isSearchActive) return 'search';
    if (labelName || propVariant === 'label') return 'label';
    if (propVariant === 'trash') return 'trash';
    if (propVariant) return propVariant;
    return 'default';
  })();

  const getConfig = (): PagesEmptyConfig => {
    switch (variant) {
      case 'search':
        return {
          illustration: PagesSearchStackIllustration,
          title: 'No matching writing',
          description: searchQuery
            ? `No writing found matching "${searchQuery}". Try adjusting your keywords.`
            : 'No writing matches the search criteria.',
        };
      case 'label':
        return {
          illustration: PagesLabelStackIllustration,
          title: 'No labeled writing',
          description: labelName
            ? `No writing is assigned the "${labelName}" label.`
            : 'No writing matches the selected label filter.',
        };
      case 'starred':
        return {
          illustration: PagesStarredStackIllustration,
          title: 'No starred writing',
          description:
            'Star important documents to pin them to your sidebar for one-click access.',
        };
      case 'needs-review':
        return {
          illustration: PagesReviewStackIllustration,
          title: 'All caught up',
          description:
            'No documents in this project have unresolved review comments or pending approvals.',
        };
      case 'templates':
        return {
          illustration: PagesTemplatesStackIllustration,
          title: isProjectMode ? 'No project templates yet' : 'No templates yet',
          description: isProjectMode
            ? 'Save a page from this project as a reusable template for your team, or browse built-in templates in the System templates tab.'
            : 'Save any page as a reusable template, or browse built-in templates in the System templates tab.',
        };
      case 'system-templates':
        return {
          illustration: PagesTemplatesStackIllustration,
          title: 'No system templates available',
          description: 'Built-in templates will appear here once configured.',
        };
      case 'archived':
        return {
          illustration: PagesArchivedStackIllustration,
          title: 'No archived writing',
          description:
            'Archived documents stay here for reference without cluttering your active space.',
        };
      case 'trash':
        return {
          illustration: PagesArchivedStackIllustration,
          title: 'Trash is empty',
          description: 'Deleted documents will appear here so you can restore or permanently remove them.',
        };
      case 'default':
      default:
        return {
          illustration: PagesStackIllustration,
          title: 'No writing yet',
          description: 'Create your first page to start writing and collaborating.',
        };
    }
  };

  const config = getConfig();
  const IllustrationComponent = config.illustration;

  return (
    <div
      role="region"
      aria-label="Empty writing state"
      className={cn(
        'flex-1 w-full h-full min-h-[440px] flex flex-col items-center justify-center p-8 text-center select-none animate-in fade-in-50 duration-200 bg-transparent',
        className,
      )}
    >
      {/* 3D Isometric Multi-Layer Pages Illustration */}
      <div className="workspace-pages-illustration mb-6 flex items-center justify-center">
        <IllustrationComponent />
      </div>

      {/* Title (h2 ensures valid heading hierarchy after page h1) */}
      <h2 className="text-16 font-semibold text-foreground mb-2 tracking-tight">
        {config.title}
      </h2>

      {/* Description */}
      <p className="text-13 text-muted-foreground max-w-[420px] leading-relaxed font-normal">
        {config.description}
      </p>

      {/* Optional Search / Filter Reset Controls */}
      {variant === 'search' && onClearSearch && (
        <div className="mt-3">
          <Button
            variant="outline"
            size="sm"
            onClick={onClearSearch}
            className="h-7 px-3 text-12 font-medium text-muted-foreground hover:text-foreground cursor-pointer shadow-none relative before:absolute before:-inset-1 md:before:hidden focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            Clear search
          </Button>
        </div>
      )}

      {variant === 'label' && onClearFilter && (
        <div className="mt-3">
          <Button
            variant="outline"
            size="sm"
            onClick={onClearFilter}
            className="h-7 px-3 text-12 font-medium text-muted-foreground hover:text-foreground cursor-pointer shadow-none relative before:absolute before:-inset-1 md:before:hidden focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            Clear label filter
          </Button>
        </div>
      )}
    </div>
  );
}

export default PagesEmptyState;
