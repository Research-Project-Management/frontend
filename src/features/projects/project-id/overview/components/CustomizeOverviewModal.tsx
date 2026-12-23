'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Diamond,
  GripVertical,
  Search,
  SquareActivity,
  X,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { Switch } from '@/shared/components/ui/switch';
import { cn } from '@/shared/lib/utils';

export type OverviewWidgetId =
  | 'status'
  | 'needs_attention'
  | 'milestones'
  | 'activity';

interface WidgetDef {
  id: OverviewWidgetId;
  title: string;
  description: string;
  group: string;
  icon: React.ComponentType<{ className?: string }>;
}

const OVERVIEW_WIDGETS: readonly WidgetDef[] = [
  {
    id: 'status',
    title: 'Status',
    description: 'Work items, milestones, and experiment runs summary.',
    group: 'Where it stands',
    icon: SquareActivity,
  },
  {
    id: 'needs_attention',
    title: 'Needs attention',
    description: 'Failed experiment runs and items requiring review.',
    group: 'What to act on',
    icon: AlertTriangle,
  },
  {
    id: 'milestones',
    title: 'Milestones',
    description: 'Active milestones and completion progress.',
    group: 'What is moving',
    icon: Diamond,
  },
  {
    id: 'activity',
    title: 'Activity',
    description: 'Recent project updates, runs, and team changes.',
    group: 'What is moving',
    icon: Activity,
  },
];

interface CustomizeOverviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  layout: readonly string[];
  onSave: (nextLayout: string[]) => void;
  isSaving?: boolean;
}

export function CustomizeOverviewModal({
  open,
  onOpenChange,
  layout,
  onSave,
  isSaving = false,
}: CustomizeOverviewModalProps) {
  const [draft, setDraft] = useState<string[]>([...layout]);
  const [search, setSearch] = useState('');
  const [draggedId, setDraggedId] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setDraft([...layout]);
      setSearch('');
    }
  }, [open, layout]);

  const filteredWidgets = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return OVERVIEW_WIDGETS;
    return OVERVIEW_WIDGETS.filter(
      (w) =>
        w.title.toLowerCase().includes(q) ||
        w.description.toLowerCase().includes(q),
    );
  }, [search]);

  const toggleWidget = (id: string, checked: boolean) => {
    setDraft((prev) => {
      if (checked) {
        return prev.includes(id) ? prev : [...prev, id];
      }
      return prev.filter((item) => item !== id);
    });
  };

  const handleDrop = (targetId: string) => {
    if (!draggedId || draggedId === targetId) return;
    setDraft((prev) => {
      const fromIndex = prev.indexOf(draggedId);
      const toIndex = prev.indexOf(targetId);
      if (fromIndex === -1 || toIndex === -1) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return next;
    });
    setDraggedId(null);
  };

  const widgetMap = useMemo(
    () => new Map(OVERVIEW_WIDGETS.map((w) => [w.id, w])),
    [],
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-3xl p-0 gap-0 overflow-hidden">
        <DialogHeader className="px-5 py-4 border-b border-border">
          <DialogTitle className="text-15 font-semibold text-foreground">
            Customize overview
          </DialogTitle>
          <p className="text-12 text-muted-foreground mt-0.5">
            Pick widgets on the left, arrange them on the right. Nothing changes until you save.
          </p>
        </DialogHeader>

        <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-border max-h-[65vh] overflow-hidden">
          {/* Left: Widgets */}
          <div className="p-4 flex flex-col gap-3 overflow-y-auto">
            <span className="text-12 font-medium text-foreground">Widgets</span>

            <div className="relative">
              <Search
                className="size-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Find a widget..."
                className="w-full h-8 pl-8 pr-2.5 rounded-md border border-border bg-background text-12 text-foreground placeholder:text-muted-foreground outline-none focus:border-primary"
              />
            </div>

            <div className="space-y-2">
              {filteredWidgets.map((widget) => {
                const Icon = widget.icon;
                const enabled = draft.includes(widget.id);
                return (
                  <div
                    key={widget.id}
                    className="flex items-start justify-between gap-3 py-1.5"
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="size-7 rounded-md border border-border bg-muted/40 flex items-center justify-center shrink-0 mt-0.5">
                        <Icon className="size-3.5 text-muted-foreground" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-13 font-medium text-foreground">
                          {widget.title}
                        </p>
                        <p className="text-11 text-muted-foreground leading-snug">
                          {widget.description}
                        </p>
                      </div>
                    </div>
                    <Switch
                      checked={enabled}
                      onCheckedChange={(checked) =>
                        toggleWidget(widget.id, checked)
                      }
                      aria-label={`Toggle ${widget.title}`}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Your layout (drag and drop) */}
          <div className="p-4 flex flex-col gap-3 overflow-y-auto bg-muted/15">
            <span className="text-12 font-medium text-foreground">
              Your layout
            </span>

            {draft.length === 0 ? (
              <p className="text-12 text-muted-foreground py-8 text-center">
                Toggle widgets on the left to add them to your layout.
              </p>
            ) : (
              <div className="space-y-2">
                {draft.map((id) => {
                  const widget = widgetMap.get(id as OverviewWidgetId);
                  if (!widget) return null;
                  return (
                    <div
                      key={id}
                      draggable
                      onDragStart={() => setDraggedId(id)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => handleDrop(id)}
                      onDragEnd={() => setDraggedId(null)}
                      className={cn(
                        'flex items-center justify-between gap-2 px-3 py-2.5 rounded-md border border-border bg-background text-13 font-medium text-foreground cursor-grab active:cursor-grabbing transition-colors',
                        draggedId === id && 'opacity-50 border-primary',
                      )}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <GripVertical
                          className="size-3.5 text-muted-foreground shrink-0"
                          aria-hidden="true"
                        />
                        <span className="truncate">{widget.title}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => toggleWidget(id, false)}
                        aria-label={`Remove ${widget.title}`}
                        className="p-0.5 rounded text-muted-foreground hover:text-foreground hover:bg-muted cursor-pointer"
                      >
                        <X className="size-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="px-5 py-3 border-t border-border flex items-center justify-between gap-3 bg-background">
          <span className="text-11 text-muted-foreground">
            Drag items to reorder your project overview.
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onOpenChange(false)}
              className="h-8 px-3 rounded-md border border-border bg-background text-12 font-medium text-foreground hover:bg-muted cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => onSave(draft)}
              className="h-8 px-3 rounded-md bg-primary text-primary-foreground text-12 font-medium hover:bg-primary/90 cursor-pointer disabled:opacity-50"
            >
              {isSaving ? 'Saving...' : 'Save layout'}
            </button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
