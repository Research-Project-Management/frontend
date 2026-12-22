'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Pencil, Trash2, Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  pagesService,
  type TemplateSummary,
  type TemplateCategory,
  TEMPLATE_CATEGORY_LABELS,
} from '@/features/editor/sdk/pages.service';
import { buildPageEditorHref } from '@/features/pages/utils/page-url';
import { PagesEmptyState } from '@/features/pages/components/layout/PagesEmptyState';
import { EditTemplateModal } from '@/features/pages/components/modals/EditTemplateModal';
import { WorkspaceCardGridSkeleton } from '@/shared/components/layout/WorkspaceSkeleton';
import { WorkspaceErrorState } from '@/shared/components/ui/WorkspaceErrorState';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/shared/components/ui/alert-dialog';
import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/components/ui/button';

type TemplateScopeTab = 'custom' | 'system';

interface TemplatesViewProps {
  spaceId: string;
  projectId: string | null;
  isProjectMode: boolean;
  searchQuery?: string;
  selectedCategories?: TemplateCategory[];
}

/**
 * Miniature geometric document sheet preview tailored to each academic category
 * (Academic document gallery — real paper proportions, zero emoji/clipart).
 */
function TemplatePaperPreview({ tpl }: { tpl: TemplateSummary }) {
  if (tpl.thumbnail) {
    return (
      <img
        src={tpl.thumbnail}
        alt={tpl.name}
        className="h-full w-full object-cover object-top"
        loading="lazy"
      />
    );
  }

  const cat = tpl.category;

  // 16:9 Slide Deck preview
  if (cat === 'presentation') {
    return (
      <div className="w-[82%] aspect-[16/10] rounded-[3px] bg-background border border-border/90 shadow-xs overflow-hidden flex flex-col">
        <div className="h-5 bg-foreground/90 px-2.5 flex items-center">
          <div className="h-1.5 w-16 rounded-full bg-background/80" />
        </div>
        <div className="flex-1 p-2.5 flex flex-col justify-center gap-1.5">
          <div className="h-2 w-3/4 rounded-full bg-foreground/25" />
          <div className="h-1.5 w-1/2 rounded-full bg-muted-foreground/25" />
          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            <div className="h-6 rounded-[2px] bg-muted/80" />
            <div className="h-6 rounded-[2px] bg-muted/60" />
          </div>
        </div>
      </div>
    );
  }

  // CV / Resume sidebar layout
  if (cat === 'cv') {
    return (
      <div className="w-[62%] aspect-[3/4] rounded-[3px] bg-background border border-border/90 shadow-xs overflow-hidden flex">
        <div className="w-[32%] bg-muted/80 p-2 flex flex-col gap-1.5">
          <div className="size-4 rounded-full bg-foreground/20 mx-auto" />
          <div className="h-1 w-full rounded-full bg-foreground/15 mt-1" />
          <div className="h-1 w-3/4 rounded-full bg-foreground/10" />
          <div className="h-1 w-4/5 rounded-full bg-foreground/10 mt-1" />
        </div>
        <div className="flex-1 p-2.5 flex flex-col gap-1.5">
          <div className="h-2 w-2/3 rounded-full bg-foreground/30" />
          <div className="h-1 w-1/2 rounded-full bg-muted-foreground/25" />
          <div className="h-px bg-border my-0.5" />
          <div className="h-1 w-full rounded-full bg-muted-foreground/20" />
          <div className="h-1 w-5/6 rounded-full bg-muted-foreground/20" />
          <div className="h-1 w-4/5 rounded-full bg-muted-foreground/15 mt-1" />
          <div className="h-1 w-full rounded-full bg-muted-foreground/15" />
        </div>
      </div>
    );
  }

  // Thesis / Book / Report formal title-page cover
  if (cat === 'thesis' || cat === 'book' || cat === 'report') {
    return (
      <div className="w-[62%] aspect-[3/4] rounded-[3px] bg-background border border-border/90 shadow-xs p-3 flex flex-col items-center justify-between text-center">
        <div className="w-full flex flex-col items-center gap-1 pt-1">
          <div className="h-1 w-10 rounded-full bg-muted-foreground/30" />
          <div className="h-px w-12 bg-border mt-1" />
        </div>
        <div className="w-full flex flex-col items-center gap-1.5">
          <div className="h-2 w-4/5 rounded-full bg-foreground/35" />
          <div className="h-2 w-3/5 rounded-full bg-foreground/25" />
          <div className="h-1 w-1/2 rounded-full bg-muted-foreground/25 mt-1" />
        </div>
        <div className="w-full flex flex-col items-center gap-1 pb-0.5">
          <div className="h-1 w-8 rounded-full bg-muted-foreground/25" />
          <div className="h-1 w-12 rounded-full bg-muted-foreground/15" />
        </div>
      </div>
    );
  }

  // Two-column academic paper (Journal / Conference / Default)
  return (
    <div className="w-[62%] aspect-[3/4] rounded-[3px] bg-background border border-border/90 shadow-xs p-2.5 flex flex-col gap-1.5">
      <div className="flex flex-col items-center gap-1 pb-1 border-b border-border/60">
        <div className="h-1.5 w-4/5 rounded-full bg-foreground/35" />
        <div className="h-1 w-1/2 rounded-full bg-muted-foreground/25" />
      </div>
      <div className="grid grid-cols-2 gap-2 flex-1 pt-0.5">
        <div className="flex flex-col gap-1">
          <div className="h-1 w-full rounded-full bg-muted-foreground/25" />
          <div className="h-1 w-5/6 rounded-full bg-muted-foreground/20" />
          <div className="h-1 w-full rounded-full bg-muted-foreground/20" />
          <div className="h-5 w-full rounded-[2px] bg-muted/80 my-0.5" />
          <div className="h-1 w-4/5 rounded-full bg-muted-foreground/20" />
        </div>
        <div className="flex flex-col gap-1">
          <div className="h-1 w-full rounded-full bg-muted-foreground/25" />
          <div className="h-1 w-4/5 rounded-full bg-muted-foreground/20" />
          <div className="h-1 w-full rounded-full bg-muted-foreground/20" />
          <div className="h-1 w-3/4 rounded-full bg-muted-foreground/20" />
          <div className="h-1 w-full rounded-full bg-muted-foreground/15 mt-0.5" />
          <div className="h-1 w-5/6 rounded-full bg-muted-foreground/15" />
        </div>
      </div>
    </div>
  );
}

export function TemplatesView({
  spaceId,
  projectId,
  isProjectMode,
  searchQuery = '',
  selectedCategories = [],
}: TemplatesViewProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  // The built-in catalog is the primary entry point. Custom templates remain
  // available as a secondary scope, but an empty custom scope must not make
  // the system catalog look missing on first open.
  const [activeTab, setActiveTab] = useState<TemplateScopeTab>('system');
  const [instantiatingId, setInstantiatingId] = useState<string | null>(null);
  const [editingTemplate, setEditingTemplate] = useState<TemplateSummary | null>(null);
  const [pendingDeleteTemplate, setPendingDeleteTemplate] = useState<TemplateSummary | null>(null);

  const effectiveSearch = searchQuery.trim();
  const querySpaceId = isProjectMode ? spaceId : undefined;

  const {
    data,
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ['pages', 'templates', querySpaceId ?? 'personal'],
    queryFn: () =>
      pagesService.templates.list({
        spaceId: querySpaceId,
        limit: 100,
      }),
    staleTime: 60_000,
  });

  const deleteMutation = useMutation({
    mutationFn: (templateId: string) => pagesService.templates.remove(templateId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['pages', 'templates'] });
      toast.success('Template deleted', { id: 'template-action' });
    },
    onError: (err: Error) => {
      toast.error(err.message || 'Failed to delete template', {
        id: 'template-action',
      });
    },
  });

  const handleCreateFromTemplate = async (tpl: TemplateSummary) => {
    if (instantiatingId) return;
    setInstantiatingId(tpl.id);
    try {
      const result = await pagesService.templates.instantiate(spaceId, tpl.id, {
        title: tpl.name,
      });
      void queryClient.invalidateQueries({ queryKey: ['pages', 'space'] });
      const targetUrl = buildPageEditorHref(
        {
          id: result.pageId,
          spaceId: result.spaceId,
          isPersonal: result.isPersonal,
          mainFile: result.mainFile,
          mainFileId: result.rootDocId,
        },
        result.isPersonal ? null : projectId,
      );
      router.push(targetUrl);
    } catch (err: unknown) {
      const message =
        err instanceof Error ? err.message : 'Failed to create page from template';
      toast.error(message, { id: 'template-action' });
    } finally {
      setInstantiatingId(null);
    }
  };

  const { customTemplates, systemTemplates } = useMemo(() => {
    const items = data ?? [];
    const custom: TemplateSummary[] = [];
    const system: TemplateSummary[] = [];
    for (const item of items) {
      if (item.isCustom) {
        if (isProjectMode) {
          if (item.spaceId === spaceId || item.scope === 'project') custom.push(item);
        } else if (item.scope === 'personal' || !item.spaceId || item.spaceId === spaceId) {
          custom.push(item);
        }
      } else {
        system.push(item);
      }
    }
    return {
      customTemplates: custom,
      systemTemplates: system,
    };
  }, [data, isProjectMode, spaceId]);

  const displayedTemplates = useMemo(() => {
    const base = activeTab === 'custom' ? customTemplates : systemTemplates;
    const q = effectiveSearch.toLowerCase();
    return base.filter((t) => {
      if (selectedCategories.length > 0 && !selectedCategories.includes(t.category)) {
        return false;
      }
      if (q) {
        const matchName = t.name.toLowerCase().includes(q);
        const matchDesc = t.description?.toLowerCase().includes(q) ?? false;
        const matchCat = t.category.toLowerCase().includes(q);
        if (!matchName && !matchDesc && !matchCat) return false;
      }
      return true;
    });
  }, [activeTab, customTemplates, systemTemplates, selectedCategories, effectiveSearch]);

  if (isLoading) {
    return <WorkspaceCardGridSkeleton variant="pages" count={8} />;
  }

  if (isError) {
    return (
      <WorkspaceErrorState
        title="Unable to load templates"
        description="An issue occurred while loading templates. Please try again."
        error={error}
      />
    );
  }

  return (
    <div className="flex flex-col w-full">
      {/* Sub-Navigation Bar matching Your work NavigationBar */}
      <nav
        role="tablist"
        aria-label="Template scope"
        className="flex items-center gap-4 border-b border-border px-4 sm:px-6 bg-transparent select-none shrink-0 h-10 min-h-10"
      >
        {(
          [
            {
              key: 'custom' as const,
              label: isProjectMode ? 'Project templates' : 'My templates',
            },
            {
              key: 'system' as const,
              label: 'System templates',
            },
          ] as const
        ).map((tab) => {
          const isActive = activeTab === tab.key;
          return (
            <Button variant="ghost"
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setActiveTab(tab.key)}
              className={cn(
                'py-0 gap-0 rounded-none whitespace-normal hover:bg-transparent relative flex h-full items-center px-3.5 text-13 font-medium transition-colors outline-none focus-visible:ring-1 focus-visible:ring-ring shrink-0 cursor-pointer',
                isActive
                  ? 'text-primary'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <span>{tab.label}</span>
              {isActive && (
                <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-primary" />
              )}
            </Button>
          );
        })}
      </nav>

      <div className="w-full min-w-0 p-4 pb-12 sm:p-6 sm:pb-16">

      {displayedTemplates.length === 0 ? (
        <PagesEmptyState
          variant={
            effectiveSearch || selectedCategories.length > 0
              ? 'search'
              : activeTab === 'system'
                ? 'system-templates'
                : 'templates'
          }
          searchQuery={effectiveSearch || (selectedCategories.length > 0 ? selectedCategories.join(', ') : '')}
          isProjectMode={isProjectMode}
        />
      ) : (
        <div className="grid min-w-0 grid-cols-1 gap-5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-5">
          {displayedTemplates.map((tpl) => {
            const isBusy = instantiatingId === tpl.id;
            return (
              <div
                key={tpl.id}
                role="button"
                tabIndex={0}
                aria-label={`Create page from ${tpl.name}`}
                onClick={() => void handleCreateFromTemplate(tpl)}
                onKeyDown={(e) => {
                  if (e.target !== e.currentTarget) return;
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    void handleCreateFromTemplate(tpl);
                  }
                }}
                className="group min-w-0 flex flex-col text-left cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring rounded-lg"
              >
                {/* Paper Preview Stage */}
                <div className="relative aspect-[16/10] w-full rounded-lg border border-border bg-surface/80 overflow-hidden flex items-center justify-center transition-colors group-hover:border-foreground/30 group-hover:bg-muted/40">
                  <TemplatePaperPreview tpl={tpl} />

                  {/* Loading Overlay */}
                  {isBusy && (
                    <div className="absolute inset-0 bg-background/70 flex items-center justify-center">
                      <Loader2 className="size-5 animate-spin text-foreground" />
                    </div>
                  )}

                  {/* Edit & Delete buttons for custom templates */}
                  {tpl.isCustom && (
                    <div className="absolute top-2 right-2 z-10 flex items-center gap-1 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                      <Button variant="ghost" size="icon"
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingTemplate(tpl);
                        }}
                        onKeyDown={(e) => e.stopPropagation()}
                        aria-label={`Edit ${tpl.name}`}
                        className="size-auto p-1.5 rounded-md bg-background/90 border border-border text-muted-foreground hover:text-foreground transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      >
                        <Pencil className="size-3.5" strokeWidth={1.5} />
                      </Button>
                      <Button variant="ghost" size="icon"
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setPendingDeleteTemplate(tpl);
                        }}
                        onKeyDown={(e) => e.stopPropagation()}
                        disabled={deleteMutation.isPending && pendingDeleteTemplate?.id === tpl.id}
                        aria-label={`Delete ${tpl.name}`}
                        className="size-auto p-1.5 rounded-md bg-background/90 border border-border text-muted-foreground hover:text-destructive transition-colors cursor-pointer outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      >
                        <Trash2 className="size-3.5" strokeWidth={1.5} />
                      </Button>
                    </div>
                  )}
                </div>

                {/* Clean Caption Below Paper */}
                <div className="pt-2 px-0.5 space-y-0.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3
                      className="text-13 font-medium text-foreground truncate"
                      title={tpl.name}
                    >
                      {tpl.name}
                    </h3>
                    <span className="text-11 text-muted-foreground shrink-0">
                      {TEMPLATE_CATEGORY_LABELS[tpl.category]}
                    </span>
                  </div>
                  {tpl.description && (
                    <p className="text-12 text-muted-foreground line-clamp-1">
                      {tpl.description}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
      </div>

      <EditTemplateModal
        template={editingTemplate}
        onOpenChange={(open) => {
          if (!open) setEditingTemplate(null);
        }}
      />

      {pendingDeleteTemplate && (
        <AlertDialog
          open={Boolean(pendingDeleteTemplate)}
          onOpenChange={(open) => {
            if (!open) setPendingDeleteTemplate(null);
          }}
        >
          <AlertDialogContent onClick={(e) => e.stopPropagation()} className="w-[95vw] sm:max-w-md">
            <AlertDialogHeader>
              <AlertDialogTitle>Delete template?</AlertDialogTitle>
              <AlertDialogDescription className="text-xs">
                <span className="font-medium text-foreground">&ldquo;{pendingDeleteTemplate.name}&rdquo;</span> will be permanently removed.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel size="sm" className="h-8 text-xs cursor-pointer">
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                size="sm"
                className="h-8 text-xs cursor-pointer"
                onClick={() => {
                  const target = pendingDeleteTemplate;
                  setPendingDeleteTemplate(null);
                  deleteMutation.mutate(target.id);
                }}
              >
                Delete template
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </div>
  );
}
