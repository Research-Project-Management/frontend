import { apiDelete, apiGet, apiPost, apiPut } from '@/shared/lib/api';
import { normalizeSpaceId } from './flux';

export interface McpServerInfo {
  slug: string;
  url: string;
  toolLoading: 'eager' | 'on_demand';
  enabled: boolean;
  toolCount: number;
}

export interface McpServerUpsertInput {
  url: string;
  toolLoading?: 'eager' | 'on_demand';
  enabled?: boolean;
  headers?: Record<string, string>;
}

function spaceQuery(spaceId?: string | null): string {
  const clean = normalizeSpaceId(spaceId);
  return clean ? `?spaceId=${encodeURIComponent(clean)}` : '';
}

function mapServer(raw: {
  slug: string;
  url: string;
  tool_loading: 'eager' | 'on_demand';
  enabled: boolean;
  tool_count: number;
}): McpServerInfo {
  return {
    slug: raw.slug,
    url: raw.url,
    toolLoading: raw.tool_loading,
    enabled: raw.enabled,
    toolCount: raw.tool_count,
  };
}

export async function listMcpServers(
  spaceId?: string | null,
): Promise<McpServerInfo[]> {
  const res = await apiGet<{
    space_id: string;
    servers: Array<{
      slug: string;
      url: string;
      tool_loading: 'eager' | 'on_demand';
      enabled: boolean;
      tool_count: number;
    }>;
  }>(`/api/v1/ai/mcp${spaceQuery(spaceId)}`);
  return (res.servers ?? []).map(mapServer);
}

export async function upsertMcpServer(
  slug: string,
  input: McpServerUpsertInput,
  spaceId?: string | null,
): Promise<McpServerInfo> {
  const res = await apiPut<{
    slug: string;
    url: string;
    tool_loading: 'eager' | 'on_demand';
    enabled: boolean;
    tool_count: number;
  }>(`/api/v1/ai/mcp/${encodeURIComponent(slug)}${spaceQuery(spaceId)}`, input);
  return mapServer(res);
}

export async function deleteMcpServer(
  slug: string,
  spaceId?: string | null,
): Promise<{ deleted: boolean; slug: string }> {
  return apiDelete<{ deleted: boolean; slug: string }>(
    `/api/v1/ai/mcp/${encodeURIComponent(slug)}${spaceQuery(spaceId)}`,
  );
}

export async function refreshMcpServer(
  slug: string,
  spaceId?: string | null,
): Promise<McpServerInfo> {
  const res = await apiPost<{
    slug: string;
    url: string;
    tool_loading: 'eager' | 'on_demand';
    enabled: boolean;
    tool_count: number;
  }>(`/api/v1/ai/mcp/${encodeURIComponent(slug)}/refresh${spaceQuery(spaceId)}`, {});
  return mapServer(res);
}
