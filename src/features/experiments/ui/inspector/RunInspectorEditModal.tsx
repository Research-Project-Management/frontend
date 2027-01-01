'use client';

import { useState } from 'react';
import { Plus, X } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/shared/components/ui/dialog';
import { Input } from '@/shared/components/ui/input';
import { Textarea } from '@/shared/components/ui/textarea';
import { KeyValueRowsField, buildRunKeyValueMaps, type KeyValueRowEntry } from '../modals/KeyValueRowsField';
import type { MetricMap, ParamMap, ScalarValue } from '../../types/common.types';

export type EditorKind = 'metrics' | 'params' | 'tags' | 'notes';

interface RunInspectorEditModalProps {
  kind: EditorKind | null;
  metrics: MetricMap;
  params: ParamMap;
  tags: string[];
  notes: string | null;
  onOpenChange: (open: boolean) => void;
  onSaveMetrics: (next: Record<string, number>) => void;
  onSaveParams: (next: Record<string, ScalarValue>) => void;
  onSaveTags: (next: string[]) => void;
  onSaveNotes: (next: string | null) => void;
}

function toRows(values: Record<string, unknown>): KeyValueRowEntry[] {
  return Object.entries(values ?? {}).map(([key, value]) => ({ key, value: String(value ?? '') }));
}

export function RunInspectorEditModal({
  kind,
  metrics,
  params,
  tags,
  notes,
  onOpenChange,
  onSaveMetrics,
  onSaveParams,
  onSaveTags,
  onSaveNotes,
}: RunInspectorEditModalProps) {
  const [metricRows, setMetricRows] = useState<KeyValueRowEntry[]>(() => toRows(metrics));
  const [paramRows, setParamRows] = useState<KeyValueRowEntry[]>(() => toRows(params));
  const [tagRows, setTagRows] = useState<string[]>(() => [...tags]);
  const [notesDraft, setNotesDraft] = useState(notes ?? '');
  const [error, setError] = useState<string | null>(null);

  const isOpen = kind !== null;
  const title = kind === 'metrics'
    ? 'Edit metrics'
    : kind === 'params'
      ? 'Edit hyperparameters'
      : kind === 'notes'
        ? 'Edit notes'
        : 'Edit tags';

  const save = () => {
    if (kind === 'metrics' || kind === 'params') {
      const result = buildRunKeyValueMaps(metricRows, paramRows);
      if (result.error) {
        setError(result.error);
        return;
      }
      if (kind === 'metrics' && 'summaryMetrics' in result) {
        onSaveMetrics(result.summaryMetrics);
      } else if (kind === 'params' && 'hyperparameters' in result) {
        onSaveParams(result.hyperparameters);
      }
    } else if (kind === 'tags') {
      const next = tagRows.map((tag) => tag.trim().toLowerCase()).filter(Boolean);
      if (new Set(next).size !== next.length) {
        setError('Tags must be unique.');
        return;
      }
      onSaveTags(next);
    } else if (kind === 'notes') {
      onSaveNotes(notesDraft.trim() || null);
    }
    onOpenChange(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100%-2rem)] max-w-xl gap-4 rounded-md border border-border bg-background p-5 shadow-raised-200">
        <DialogHeader className="text-left">
          <DialogTitle className="text-14 font-semibold tracking-tight">{title}</DialogTitle>
        </DialogHeader>

        {(kind === 'metrics' || kind === 'params') && (
          <KeyValueRowsField
            label={kind === 'metrics' ? 'Metrics' : 'Hyperparameters'}
            addLabel={kind === 'metrics' ? 'Add metric' : 'Add parameter'}
            keyPlaceholder={kind === 'metrics' ? 'Metric name' : 'Parameter name'}
            valuePlaceholder={kind === 'metrics' ? '0.00' : 'Value'}
            numericValues={kind === 'metrics'}
            showAddText={false}
            rows={kind === 'metrics' ? metricRows : paramRows}
            onChange={kind === 'metrics' ? setMetricRows : setParamRows}
          />
        )}

        {kind === 'tags' && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-12 font-medium text-foreground">Tags</span>
              <Button type="button" variant="ghost" size="xs" onClick={() => setTagRows([...tagRows, ''])}>
                <Plus className="size-3.5" aria-hidden="true" />
                <span className="sr-only">Add tag</span>
              </Button>
            </div>
            <div className="space-y-1.5">
              {tagRows.length === 0 && <p className="text-12 text-muted-foreground">No tags.</p>}
              {tagRows.map((tag, index) => (
                <div key={`${index}-${tag}`} className="flex items-center gap-1.5">
                  <Input
                    value={tag}
                    onChange={(event) => setTagRows(tagRows.map((item, i) => (i === index ? event.target.value : item)))}
                    aria-label={`Tag ${index + 1}`}
                    placeholder="Tag"
                    className="h-8 min-w-0 flex-1 text-12"
                  />
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove tag ${index + 1}`} onClick={() => setTagRows(tagRows.filter((_, i) => i !== index))}>
                    <X className="size-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          </div>
        )}

        {kind === 'notes' && (
          <div className="space-y-1.5">
            <label htmlFor="run-notes" className="text-12 font-medium text-foreground">Notes</label>
            <Textarea
              id="run-notes"
              autoFocus
              rows={6}
              value={notesDraft}
              onChange={(event) => setNotesDraft(event.target.value)}
              placeholder="Add a note about this run"
              className="min-h-32 resize-y text-12 leading-relaxed"
            />
          </div>
        )}

        {error && <p className="text-12 text-destructive" role="alert">{error}</p>}
        <DialogFooter className="flex-row justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
          <Button type="button" onClick={save}>Save changes</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
