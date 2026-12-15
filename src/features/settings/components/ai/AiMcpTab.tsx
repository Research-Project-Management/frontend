'use client';

import React, { useState } from 'react';
import { Pencil, Plus, RefreshCw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  useActiveAiSpace,
  useAiMcpServersQuery,
  useDeleteAiMcpServer,
  useRefreshAiMcpServer,
  useUpsertAiMcpServer,
  type McpServerInfo,
} from '@/features/ai';
import { Badge } from '@/shared/components/ui/badge';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { Input } from '@/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { Switch } from '@/shared/components/ui/switch';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';

interface HeaderDraftRow {
  key: string;
  value: string;
}

export function AiMcpTab() {
  const { spaceId, projectName, isProject } = useActiveAiSpace();
  const { data: servers = [], isLoading } = useAiMcpServersQuery(spaceId);
  const upsertServer = useUpsertAiMcpServer(spaceId);
  const refreshServer = useRefreshAiMcpServer(spaceId);
  const deleteServer = useDeleteAiMcpServer(spaceId);

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [editingSlug, setEditingSlug] = useState<string | null>(null);
  const [draftSlug, setDraftSlug] = useState('');
  const [draftUrl, setDraftUrl] = useState('');
  const [draftToolLoading, setDraftToolLoading] = useState<'eager' | 'on_demand'>(
    'on_demand',
  );
  const [draftEnabled, setDraftEnabled] = useState(true);
  const [headerRows, setHeaderRows] = useState<HeaderDraftRow[]>([]);

  const scopeLabel = isProject
    ? `Project: ${projectName || 'Active project'}`
    : 'Personal space';

  const openCreate = () => {
    setEditingSlug(null);
    setDraftSlug('');
    setDraftUrl('');
    setDraftToolLoading('on_demand');
    setDraftEnabled(true);
    setHeaderRows([]);
    setIsDialogOpen(true);
  };

  const openEdit = (server: McpServerInfo) => {
    setEditingSlug(server.slug);
    setDraftSlug(server.slug);
    setDraftUrl(server.url);
    setDraftToolLoading(server.toolLoading);
    setDraftEnabled(server.enabled);
    setHeaderRows([]);
    setIsDialogOpen(true);
  };

  const handleSave = async () => {
    const cleanSlug = (editingSlug ?? draftSlug)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '-');
    const cleanUrl = draftUrl.trim();
    if (!cleanSlug) {
      toast.error('Server slug is required');
      return;
    }
    if (!cleanUrl.startsWith('http://') && !cleanUrl.startsWith('https://')) {
      toast.error('Server URL must start with http:// or https://');
      return;
    }

    const headers: Record<string, string> = {};
    for (const row of headerRows) {
      const k = row.key.trim();
      const v = row.value.trim();
      if (k && v) {
        headers[k] = v;
      }
    }

    const res = await upsertServer.mutateAsync({
      slug: cleanSlug,
      input: {
        url: cleanUrl,
        toolLoading: draftToolLoading,
        enabled: draftEnabled,
        ...(Object.keys(headers).length > 0 ? { headers } : {}),
      },
    });
    if (res.refreshError) {
      toast.warning(
        `Saved MCP server "${res.server.slug}", but tool discovery failed: ${res.refreshError}`,
        { id: 'ai-mcp-save' },
      );
    } else {
      toast.success(
        `Saved MCP server "${res.server.slug}" (${res.server.toolCount} tools)`,
        { id: 'ai-mcp-save' },
      );
    }
    setIsDialogOpen(false);
  };

  const handleRefresh = async (slug: string) => {
    const res = await refreshServer.mutateAsync(slug);
    toast.success(`Refreshed "${slug}": ${res.toolCount} tools available`, {
      id: 'ai-mcp-refresh',
    });
  };

  const handleDelete = async (slug: string) => {
    await deleteServer.mutateAsync(slug);
    toast.success(`Removed MCP server "${slug}"`, { id: 'ai-mcp-delete' });
  };

  const isBusy =
    upsertServer.isPending || refreshServer.isPending || deleteServer.isPending;

  return (
    <div className="w-full max-w-3xl mx-auto p-4 sm:p-6 md:p-8 space-y-4">
      <div className="pb-1 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex items-center gap-2">
            <h3 className="text-14 font-semibold text-foreground tracking-tight">
              MCP Servers
            </h3>
            <Badge variant="outline" className="text-11 font-normal">
              {scopeLabel}
            </Badge>
          </div>
          <p className="text-12 text-muted-foreground">
            Connect external Streamable HTTP Model Context Protocol tool servers to this space.
          </p>
        </div>

        <Button
          type="button"
          size="sm"
          disabled={isBusy}
          onClick={openCreate}
          className="h-8 text-12 rounded-md shrink-0"
        >
          <Plus className="size-3.5 mr-1" />
          Add server
        </Button>
      </div>

      {isLoading ? (
        <div className="py-8 text-center text-12 text-muted-foreground">
          Loading MCP servers…
        </div>
      ) : servers.length === 0 ? (
        <WorkspaceEmptyState
          variant="ai"
          title="No MCP servers connected"
          description="Register a Streamable HTTP MCP server to expose external tools inside Flux AI runs."
          isCompact
          className="py-10"
        />
      ) : (
        <div className="divide-y divide-border rounded-md border border-border bg-card shadow-none">
          {servers.map((server) => (
            <div
              key={server.slug}
              className="flex flex-wrap items-center justify-between gap-4 px-4 py-3"
            >
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-13 font-medium text-foreground font-mono">
                    {server.slug}
                  </span>
                  <Badge
                    variant={server.enabled ? 'outline' : 'secondary'}
                    className="text-10 font-normal"
                  >
                    {server.enabled ? 'Enabled' : 'Disabled'}
                  </Badge>
                  <Badge variant="secondary" className="text-10 font-normal">
                    {server.toolLoading === 'eager' ? 'Eager' : 'On-demand'}
                  </Badge>
                  <span className="text-11 text-muted-foreground tabular-nums">
                    {server.toolCount} tool{server.toolCount === 1 ? '' : 's'}
                  </span>
                </div>
                <p className="text-12 text-muted-foreground font-mono truncate">
                  {server.url}
                </p>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isBusy}
                  onClick={() => void handleRefresh(server.slug)}
                  className="h-7 px-2 text-11 rounded-md"
                >
                  <RefreshCw className="size-3 mr-1" />
                  Refresh tools
                </Button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => openEdit(server)}
                  aria-label={`Edit ${server.slug}`}
                  className="size-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer disabled:opacity-40"
                >
                  <Pencil className="size-3.5" />
                </button>
                <button
                  type="button"
                  disabled={isBusy}
                  onClick={() => void handleDelete(server.slug)}
                  aria-label={`Delete ${server.slug}`}
                  className="size-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors cursor-pointer disabled:opacity-40"
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog
        open={isDialogOpen}
        onOpenChange={(open) => {
          if (!open && !upsertServer.isPending) setIsDialogOpen(false);
        }}
      >
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="text-15 font-semibold">
              {editingSlug ? `Edit MCP server "${editingSlug}"` : 'Add MCP server'}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-1">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label
                  htmlFor="mcp-slug"
                  className="block text-12 font-medium text-foreground"
                >
                  Slug
                </label>
                <Input
                  id="mcp-slug"
                  value={draftSlug}
                  disabled={Boolean(editingSlug)}
                  onChange={(e) => setDraftSlug(e.target.value)}
                  placeholder="zotero"
                  className="h-8 text-12 font-mono bg-background"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="mcp-loading"
                  className="block text-12 font-medium text-foreground"
                >
                  Tool loading
                </label>
                <Select
                  value={draftToolLoading}
                  onValueChange={(v) =>
                    setDraftToolLoading(v === 'eager' ? 'eager' : 'on_demand')
                  }
                >
                  <SelectTrigger
                    id="mcp-loading"
                    size="sm"
                    className="w-full text-12 bg-background border border-border rounded-md"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="on_demand">On-demand (recommended)</SelectItem>
                    <SelectItem value="eager">Eager</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="mcp-url"
                className="block text-12 font-medium text-foreground"
              >
                Endpoint URL (Streamable HTTP)
              </label>
              <Input
                id="mcp-url"
                value={draftUrl}
                onChange={(e) => setDraftUrl(e.target.value)}
                placeholder="https://mcp.example.com/mcp"
                className="h-8 text-12 font-mono bg-background"
              />
            </div>

            <div className="flex items-center justify-between pt-1">
              <span className="text-12 font-medium text-foreground">Enabled</span>
              <Switch
                checked={draftEnabled}
                onCheckedChange={setDraftEnabled}
                aria-label="Enable MCP server"
              />
            </div>

            <div className="space-y-2 border-t border-border pt-2.5">
              <div className="flex items-center justify-between">
                <span className="text-12 font-medium text-foreground">
                  Custom auth headers (optional)
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setHeaderRows((prev) => [...prev, { key: '', value: '' }])
                  }
                  className="h-7 px-2 text-11 rounded-md"
                >
                  Add header
                </Button>
              </div>
              {headerRows.map((row, idx) => (
                <div key={idx} className="grid grid-cols-2 gap-2">
                  <Input
                    value={row.key}
                    onChange={(e) =>
                      setHeaderRows((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, key: e.target.value } : r,
                        ),
                      )
                    }
                    placeholder="Authorization"
                    aria-label={`Header name ${idx + 1}`}
                    className="h-8 text-12 font-mono bg-background"
                  />
                  <Input
                    type="password"
                    value={row.value}
                    onChange={(e) =>
                      setHeaderRows((prev) =>
                        prev.map((r, i) =>
                          i === idx ? { ...r, value: e.target.value } : r,
                        ),
                      )
                    }
                    placeholder="Bearer ..."
                    aria-label={`Header value ${idx + 1}`}
                    className="h-8 text-12 font-mono bg-background"
                  />
                </div>
              ))}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={upsertServer.isPending}
              onClick={() => setIsDialogOpen(false)}
              className="h-8 text-12 rounded-md"
            >
              Cancel
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={upsertServer.isPending}
              onClick={() => void handleSave()}
              className="h-8 text-12 rounded-md"
            >
              {upsertServer.isPending ? 'Saving…' : 'Save & discover tools'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
