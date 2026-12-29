import { PageService } from '@/features/pages/services/page.service';
import { buildPageEditorHref } from '@/features/pages/utils/page-url';
import { ItemsService } from '@/features/library/sdk/clients/items.client';
import { groupClient } from '@/features/experiments/sdk/clients/group.client';
import { runClient } from '@/features/experiments/sdk/clients/run.client';
import { workItemApi } from '@/features/projects/project-id/work-items/services/item.service';
import { fetchUserProjects } from '@/features/projects/shell/services/project.service';
import { buildExperimentsHref } from '@/shared/lib/experiments-routes';
import { getCanonicalPersonalSpaceId } from '@/shared/lib/space-scope';
import { BoundedSnapshotCache } from './search.cache';
import {
  computeMatchScore,
  dedupeAndLimitResults,
  type SearchCategory,
  type SearchProviderStrategy,
  type SearchQueryContext,
  type SearchResultItem,
  type SearchSpace,
  type SearchTabDefinition,
} from './search.types';

/**
 * Pre-normalized snapshot entries so repeated keystrokes scan pre-lowercased
 * strings in O(N) without re-allocating lowercase strings or re-fetching lists.
 */
interface IndexedPageEntry {
  readonly id: string;
  readonly title: string;
  readonly titleLower: string;
  readonly href: string;
}

interface IndexedProjectEntry {
  readonly id: string;
  readonly spaceId: string;
  readonly name: string;
  readonly nameLower: string;
  readonly identifier?: string;
  readonly idLower: string;
  readonly avatar?: string;
}

interface IndexedWorkItemEntry {
  readonly id: string;
  readonly title: string;
  readonly titleLower: string;
  readonly identifier?: string;
  readonly idLower: string;
  readonly projectId?: string;
}

const pageSnapshotCache = new BoundedSnapshotCache<readonly IndexedPageEntry[]>({
  maxEntries: 12,
  ttlMs: 30_000,
});

const projectSnapshotCache = new BoundedSnapshotCache<readonly IndexedProjectEntry[]>({
  maxEntries: 2,
  ttlMs: 45_000,
});

const personalWorkItemSnapshotCache = new BoundedSnapshotCache<readonly IndexedWorkItemEntry[]>({
  maxEntries: 2,
  ttlMs: 25_000,
});

const WorkItemSearchStrategy: SearchProviderStrategy = {
  category: 'work-items',
  label: 'Work items',
  supportsSpace: () => true,
  async search(ctx: SearchQueryContext): Promise<SearchResultItem[]> {
    if (ctx.space.kind === 'project') {
      const response = await workItemApi.items.getProjectItems(ctx.space.spaceId, {
        search: ctx.query,
        limit: ctx.limit,
      });
      const matched: SearchResultItem[] = [];
      for (const item of response.items ?? []) {
        const title = item.title?.trim() || 'Untitled item';
        const identifier = item.identifier || undefined;
        const targetSpaceId = item.spaceId || ctx.space.spaceId;
        matched.push({
          id: item.id,
          category: 'work-items',
          title,
          badge: identifier,
          href: `/spaces/${targetSpaceId}/work-items?itemId=${encodeURIComponent(identifier || item.id)}`,
          score: computeMatchScore(ctx.queryLower, title, identifier),
        });
      }
      return dedupeAndLimitResults(matched, ctx.limit);
    }

    const indexed = await personalWorkItemSnapshotCache.getOrFetch('personal', async () => {
      const rawItems = await workItemApi.items.getItems();
      return rawItems.map((item) => {
        const title = item.title?.trim() || 'Untitled item';
        const identifier = item.identifier || undefined;
        return {
          id: item.id,
          title,
          titleLower: title.toLowerCase(),
          identifier,
          idLower: (identifier || '').toLowerCase(),
          projectId: item.spaceId,
        };
      });
    });

    const matched: SearchResultItem[] = [];
    for (const item of indexed) {
      if (!item.titleLower.includes(ctx.queryLower) && !item.idLower.includes(ctx.queryLower)) {
        continue;
      }
      const href = item.projectId
        ? `/spaces/${item.projectId}/work-items?itemId=${encodeURIComponent(item.identifier || item.id)}`
        : '/your-work';
      matched.push({
        id: item.id,
        category: 'work-items',
        title: item.title,
        badge: item.identifier,
        href,
        score: computeMatchScore(ctx.queryLower, item.title, item.identifier),
      });
    }
    return dedupeAndLimitResults(matched, ctx.limit);
  },
};

const PageSearchStrategy: SearchProviderStrategy = {
  category: 'pages',
  label: 'Writing',
  supportsSpace: () => true,
  async search(ctx: SearchQueryContext): Promise<SearchResultItem[]> {
    const spaceId = ctx.space.kind === 'project' ? ctx.space.spaceId : 'me';
    const indexed = await pageSnapshotCache.getOrFetch(spaceId, async () => {
      const pages = await PageService.list(spaceId);
      return pages.map((page) => {
        const title = page.title?.trim() || 'Untitled page';
        return {
          id: page.id,
          title,
          titleLower: title.toLowerCase(),
          href: buildPageEditorHref(page, ctx.space.spaceId),
        };
      });
    });

    const matched: SearchResultItem[] = [];
    for (const page of indexed) {
      if (!page.titleLower.includes(ctx.queryLower)) continue;
      matched.push({
        id: page.id,
        category: 'pages',
        title: page.title,
        href: page.href,
        score: computeMatchScore(ctx.queryLower, page.title),
      });
    }
    return dedupeAndLimitResults(matched, ctx.limit);
  },
};

const LibrarySearchStrategy: SearchProviderStrategy = {
  category: 'library',
  label: 'Library',
  supportsSpace: () => true,
  async search(ctx: SearchQueryContext): Promise<SearchResultItem[]> {
    const scope = ctx.space.kind === 'project' ? ctx.space.spaceId : 'user';
    const res = await ItemsService.getAll(
      scope,
      { search: ctx.query, limit: ctx.limit },
      { signal: ctx.signal },
    );
    const papers = res?.items ?? [];
    const matched: SearchResultItem[] = [];
    for (const paper of papers) {
      const title = paper.title?.trim() || 'Untitled reference';
      const year = paper.year ? String(paper.year) : undefined;
      const href = `/library?item=${encodeURIComponent(paper.id)}`;
      matched.push({
        id: paper.id,
        category: 'library',
        title,
        badge: year,
        href,
        score: computeMatchScore(ctx.queryLower, title, paper.doi),
      });
    }
    return dedupeAndLimitResults(matched, ctx.limit);
  },
};

const ProjectSearchStrategy: SearchProviderStrategy = {
  category: 'projects',
  label: 'Projects',
  supportsSpace: (space: SearchSpace) => space.kind === 'personal',
  async search(ctx: SearchQueryContext): Promise<SearchResultItem[]> {
    const indexed = await projectSnapshotCache.getOrFetch('user-projects', async () => {
      const rawProjects = await fetchUserProjects();
      const projects = Array.isArray(rawProjects) ? rawProjects : rawProjects?.projects ?? [];
      const entries: IndexedProjectEntry[] = [];
      for (const proj of projects) {
        if (proj.isArchived) continue;
        const name = proj.name?.trim() || 'Untitled project';
        const identifier = proj.identifier || undefined;
        entries.push({
          id: proj.id,
          // Project.id is the CRUD identity. A search result must never turn
          // it into an AI/workspace scope when the canonical Space is absent.
          // ProjectSchema makes spaceId required, so malformed responses are
          // rejected by the contract parser before this strategy runs.
          spaceId: proj.spaceId,
          name,
          nameLower: name.toLowerCase(),
          identifier,
          idLower: (identifier || '').toLowerCase(),
          avatar: proj.avatar,
        });
      }
      return entries;
    });

    const matched: SearchResultItem[] = [];
    for (const proj of indexed) {
      if (!proj.nameLower.includes(ctx.queryLower) && !proj.idLower.includes(ctx.queryLower)) {
        continue;
      }
      matched.push({
        id: proj.id,
        category: 'projects',
        title: proj.name,
        badge: proj.identifier,
        href: `/spaces/${proj.id}/overview`,
        score: computeMatchScore(ctx.queryLower, proj.name, proj.identifier),
        spaceSwitch: {
          spaceId: proj.spaceId,
          name: proj.name,
          avatar: proj.avatar,
        },
      });
    }
    return dedupeAndLimitResults(matched, ctx.limit);
  },
};

/**
 * GoF Strategy Registry with O(1) Map lookup by SearchCategory.
 */
export class SearchProviderRegistry {
  private readonly strategies: ReadonlyMap<SearchCategory, SearchProviderStrategy>;
  private readonly ordered: readonly SearchProviderStrategy[];

  constructor(strategies: readonly SearchProviderStrategy[]) {
    this.ordered = strategies;
    this.strategies = new Map(strategies.map((s) => [s.category, s]));
  }

  getByCategory(category: SearchCategory): SearchProviderStrategy | undefined {
    return this.strategies.get(category);
  }

  getForSpace(space: SearchSpace): SearchProviderStrategy[] {
    return this.ordered.filter((s) => s.supportsSpace(space));
  }

  getTabsForSpace(space: SearchSpace): SearchTabDefinition[] {
    return [
      { id: 'all', label: 'All' },
      ...this.getForSpace(space).map((s) => ({ id: s.category, label: s.label })),
    ];
  }
}

const ExperimentsSearchStrategy: SearchProviderStrategy = {
  category: 'experiments',
  label: 'Experiments',
  supportsSpace: () => true,
  async search(ctx: SearchQueryContext): Promise<SearchResultItem[]> {
    const projectSpaceId = ctx.space.kind === 'project' ? ctx.space.spaceId : null;
    const spaceId = projectSpaceId ?? getCanonicalPersonalSpaceId();
    if (!spaceId) return [];

    const [groups, runsRes] = await Promise.all([
      groupClient.list(spaceId).catch(() => []),
      runClient.list(spaceId, { search: ctx.query, limit: ctx.limit }).catch(() => ({
        items: [],
        total: 0,
      })),
    ]);

    const matched: SearchResultItem[] = [];
    for (const grp of groups) {
      const nameLower = grp.name.toLowerCase();
      const codeLower = grp.code.toLowerCase();
      if (!nameLower.includes(ctx.queryLower) && !codeLower.includes(ctx.queryLower)) {
        continue;
      }
      matched.push({
        id: `grp-${grp.id}`,
        category: 'experiments',
        title: grp.name,
        badge: grp.code,
        href: buildExperimentsHref({ spaceId: projectSpaceId, groupId: grp.id }),
        score: computeMatchScore(ctx.queryLower, grp.name, grp.code),
      });
    }

    for (const run of runsRes.items ?? []) {
      matched.push({
        id: `run-${run.id}`,
        category: 'experiments',
        title: run.name,
        badge: run.experiment?.code ?? run.status,
        href: buildExperimentsHref({ spaceId: projectSpaceId, runId: run.id }),
        score: computeMatchScore(ctx.queryLower, run.name, run.experiment?.code),
      });
    }

    return dedupeAndLimitResults(matched, ctx.limit);
  },
};

export const defaultSearchRegistry = new SearchProviderRegistry([
  WorkItemSearchStrategy,
  PageSearchStrategy,
  LibrarySearchStrategy,
  ExperimentsSearchStrategy,
  ProjectSearchStrategy,
]);
