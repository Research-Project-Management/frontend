import {
  contractGet,
  contractGetPath,
} from '@/shared/lib/contract-api';

export interface GithubIntegrationStatus {
  provider: string;
  status: string;
  needsReconnect?: boolean;
}

export interface GithubRepository {
  id: string;
  name: string;
}

export interface OAuthPopupResult {
  success: boolean;
  cancelled?: boolean;
}

const GITHUB_PROVIDER = 'github';

async function openOAuthPopup(authUrl: string): Promise<OAuthPopupResult> {
  const width = 600;
  const height = 700;
  const left = window.screenX + (window.outerWidth - width) / 2;
  const top = window.screenY + (window.outerHeight - height) / 2;
  const popup = window.open(
    authUrl,
    `oauth_${GITHUB_PROVIDER}`,
    `width=${width},height=${height},left=${left},top=${top},scrollbars=yes,status=no,toolbar=no`,
  );

  if (!popup || popup.closed || typeof popup.closed === 'undefined') {
    window.location.href = authUrl;
    return { success: false };
  }

  return new Promise((resolve) => {
    let checkInterval: ReturnType<typeof setInterval> | null = null;
    const cleanup = () => {
      if (checkInterval) clearInterval(checkInterval);
      window.removeEventListener('message', handleMessage);
    };
    const handleMessage = (event: MessageEvent) => {
      if (event.data?.type !== 'OAUTH_SUCCESS' || event.data?.provider !== GITHUB_PROVIDER) return;
      cleanup();
      try {
        popup.close();
      } catch (_error) {
        // Cross-window close can fail after the provider changes the opener.
      }
      resolve({ success: true });
    };

    window.addEventListener('message', handleMessage);
    checkInterval = setInterval(() => {
      if (!popup.closed) return;
      cleanup();
      resolve({ success: false, cancelled: true });
    }, 600);
  });
}

export const githubSourceClient = {
  getStatuses(): Promise<GithubIntegrationStatus[]> {
    return contractGet<'/api/v1/integrations/status', GithubIntegrationStatus[]>(
      '/api/v1/integrations/status',
    );
  },

  async connect(): Promise<OAuthPopupResult> {
    const { authUrl } = await contractGetPath<
      '/api/v1/integrations/{provider}/auth-url',
      { authUrl: string }
    >('/api/v1/integrations/{provider}/auth-url', { provider: GITHUB_PROVIDER });
    return openOAuthPopup(authUrl);
  },

  listRepositories(): Promise<GithubRepository[]> {
    return contractGet<'/api/v1/integrations/github/repos', GithubRepository[]>(
      '/api/v1/integrations/github/repos',
    );
  },

  listBranches(repoFullName: string): Promise<string[]> {
    return contractGet<'/api/v1/integrations/github/branches', string[]>(
      '/api/v1/integrations/github/branches',
      { params: { repoFullName } },
    );
  },
};
