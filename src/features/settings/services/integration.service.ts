import {
  contractDeletePath,
  contractGet,
  contractGetPath,
  contractPostPath,
} from '@/shared/lib/contract-api';
import type {
  GitHubPageStatus,
  IntegrationProvider,
  IntegrationStatusItem,
  PullPageGithubPayload,
  PullPageGithubResult,
  PushPageGithubPayload,
  PushPageGithubResult,
  RemoteCollection,
  SyncCollectionPayload,
  SyncCollectionResult,
} from '../types/integration.types';

export const integrationService = {
  /**
   * Retrieves connection statuses for all supported third-party providers.
   */
  async getStatuses(): Promise<IntegrationStatusItem[]> {
    return contractGet<'/api/v1/integrations/status', IntegrationStatusItem[]>(
      '/api/v1/integrations/status',
    );
  },

  /**
   * Generates authorization URL for opening OAuth popup.
   */
  async getAuthUrl(provider: IntegrationProvider): Promise<{ authUrl: string; state: string }> {
    return contractGetPath<
      '/api/v1/integrations/{provider}/auth-url',
      { authUrl: string; state: string }
    >('/api/v1/integrations/{provider}/auth-url', { provider });
  },

  /**
   * Disconnects an active integration.
   */
  async disconnect(provider: IntegrationProvider): Promise<void> {
    await contractDeletePath('/api/v1/integrations/{provider}', { provider });
  },

  /**
   * Lists remote collections for a connected provider.
   */
  async getCollections(provider: IntegrationProvider): Promise<RemoteCollection[]> {
    return contractGetPath<
      '/api/v1/integrations/{provider}/collections',
      RemoteCollection[]
    >('/api/v1/integrations/{provider}/collections', { provider });
  },

  /**
   * Synchronizes a remote collection into the project's references.bib file.
   */
  async syncCollection(
    provider: IntegrationProvider,
    payload: SyncCollectionPayload,
  ): Promise<SyncCollectionResult> {
    return contractPostPath<'/api/v1/integrations/{provider}/sync', SyncCollectionResult>(
      '/api/v1/integrations/{provider}/sync', { provider }, payload as never,
    );
  },

  /**
   * Fetches BibTeX content of a remote Zotero/Mendeley collection for direct Library ingestion.
   */
  async getCollectionBibtex(
    provider: IntegrationProvider,
    collectionId: string,
  ): Promise<{ provider: string; collectionId: string; bibtex: string; syncedAt: string }> {
    return contractGetPath<
      '/api/v1/integrations/{provider}/collections/{collectionId}/bibtex',
      { provider: string; collectionId: string; bibtex: string; syncedAt: string }
    >('/api/v1/integrations/{provider}/collections/{collectionId}/bibtex', {
      provider,
      collectionId,
    });
  },

  // ============================================================================
  // GitHub Repository & Git Sync APIs
  // ============================================================================

  /**
   * Lists user's repositories from connected GitHub account.
   */
  async listGithubRepos(): Promise<RemoteCollection[]> {
    return contractGet<'/api/v1/integrations/github/repos', RemoteCollection[]>(
      '/api/v1/integrations/github/repos',
    );
  },

  /**
   * Lists branches for a specific GitHub repository.
   */
  async listGithubBranches(repoFullName: string): Promise<string[]> {
    return contractGet<'/api/v1/integrations/github/branches', string[]>(
      '/api/v1/integrations/github/branches',
      { params: { repoFullName } },
    );
  },

  /**
   * Creates a new repository on GitHub.
   */
  async createGithubRepo(data: {
    name: string;
    private?: boolean;
    description?: string;
  }): Promise<{ fullName: string; htmlUrl: string; defaultBranch: string }> {
    return contractPostPath<'/api/v1/integrations/github/repos', {
      fullName: string;
      htmlUrl: string;
      defaultBranch: string;
    }>('/api/v1/integrations/github/repos', {}, data as never);
  },

  async getPageGithubLink(pageId: string): Promise<GitHubPageStatus> {
    return contractGetPath<'/api/v1/integrations/github/pages/{pageId}', GitHubPageStatus>(
      '/api/v1/integrations/github/pages/{pageId}',
      { pageId },
    );
  },

  async linkPageGithub(data: {
    pageId: string;
    repoFullName: string;
    branch?: string;
  }): Promise<{ linkId: string; pageId: string; repoFullName: string; branch: string }> {
    return contractPostPath('/api/v1/integrations/github/pages/link', {}, {
      ...data,
      branch: data.branch ?? 'main',
    });
  },

  async pushPageGithub(payload: PushPageGithubPayload): Promise<PushPageGithubResult> {
    return contractPostPath<'/api/v1/integrations/github/pages/push', PushPageGithubResult>(
      '/api/v1/integrations/github/pages/push',
      {}, { ...payload, branch: payload.branch ?? 'main' } as never,
    );
  },

  async pullPageGithub(payload: PullPageGithubPayload): Promise<PullPageGithubResult> {
    return contractPostPath<'/api/v1/integrations/github/pages/pull', PullPageGithubResult>(
      '/api/v1/integrations/github/pages/pull',
      {}, { ...payload, branch: payload.branch ?? 'main' } as never,
    );
  },
};
