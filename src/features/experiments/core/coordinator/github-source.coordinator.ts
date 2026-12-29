import {
  useGithubRepositoriesQuery,
  useGithubSourceQuery,
} from '../../sdk/queries/github-source.queries';

export function useGithubSourceCoordinator() {
  return useGithubSourceQuery();
}

export function useGithubRepositoriesCoordinator(connected: boolean, repository: string) {
  return useGithubRepositoriesQuery(connected, repository);
}
