import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { githubSourceClient } from '../clients/github-source.client';

const STATUS_QUERY_KEY = ['experiments', 'github-source', 'status'] as const;
const REPOSITORIES_QUERY_KEY = ['experiments', 'github-source', 'repositories'] as const;

export function useGithubSourceQuery() {
  const queryClient = useQueryClient();
  const statusQuery = useQuery({
    queryKey: STATUS_QUERY_KEY,
    queryFn: () => githubSourceClient.getStatuses(),
    staleTime: 30_000,
  });
  const connectMutation = useMutation({
    mutationFn: () => githubSourceClient.connect(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: STATUS_QUERY_KEY });
      queryClient.invalidateQueries({ queryKey: REPOSITORIES_QUERY_KEY });
    },
  });
  const github = statusQuery.data?.find((item) => item.provider === 'github');
  const connected = github?.status === 'connected' && !github.needsReconnect;

  return {
    connected,
    connect: connectMutation.mutateAsync,
    isConnecting: connectMutation.isPending,
    isLoading: statusQuery.isLoading,
  };
}

export function useGithubRepositoriesQuery(connected: boolean, repository: string) {
  const repositoriesQuery = useQuery({
    queryKey: REPOSITORIES_QUERY_KEY,
    queryFn: () => githubSourceClient.listRepositories(),
    enabled: connected,
    staleTime: 60_000,
  });
  const branchesQuery = useQuery({
    queryKey: ['experiments', 'github-source', 'branches', repository],
    queryFn: () => githubSourceClient.listBranches(repository),
    enabled: connected && Boolean(repository),
    staleTime: 60_000,
  });

  return { repositoriesQuery, branchesQuery };
}
