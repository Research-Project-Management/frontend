import { apiFetch } from '@/shared/lib/api';
import type { RequestOptions } from '@/shared/types/api.types';
import { resolveCanonicalSpaceId } from '@/shared/lib/space-scope';

/** Centralized adapter for dynamic URL construction; prefer *Path helpers when possible. */
export const contractGetDynamic = <Result>(path: string, options?: RequestOptions) =>
  apiFetch<Result>(path, 'GET', undefined, options);
export const contractPostDynamic = <Result>(path: string, body?: unknown, options?: RequestOptions) =>
  apiFetch<Result>(path, 'POST', body, options);
export const contractPutDynamic = <Result>(path: string, body?: unknown, options?: RequestOptions) =>
  apiFetch<Result>(path, 'PUT', body, options);
export const contractPatchDynamic = <Result>(path: string, body?: unknown, options?: RequestOptions) =>
  apiFetch<Result>(path, 'PATCH', body, options);
export const contractDeleteDynamic = <Result>(path: string, options?: RequestOptions) =>
  apiFetch<Result>(path, 'DELETE', undefined, options);
import type {
  ApiHttpMethod,
  JsonDataOf,
  JsonRequestBodyOf,
  OperationAt,
  PathParameters,
  PathsWithMethod,
} from '@/shared/lib/typed-api';

/**
 * Single seam for `{spaceId}` canonicalization: route aliases ('personal', 'user', 'me')
 * always resolve to the authenticated user's canonical Personal Space UUID.
 */
function canonicalizePathParam(key: string, value: unknown): string {
  const raw = String(value);
  return key === 'spaceId' ? resolveCanonicalSpaceId(raw) : raw;
}

function interpolatePath<Path extends string>(path: Path, params: PathParameters<Path>): string {
  return Object.entries(params).reduce(
    (resolvedPath: string, [key, value]) =>
      resolvedPath.replace(`{${key}}`, encodeURIComponent(canonicalizePathParam(key, value))),
    path as string,
  );
}

/**
 * OpenAPI-backed request seam.
 *
 * Callers provide only a path/method that exists in the generated backend
 * contract, and the request body/returned data are inferred from that path.
 * The transport implementation (auth, retries, envelopes, errors, timeout)
 * remains centralized in api.ts.
 */
export function contractRequest<
  M extends ApiHttpMethod,
  P extends PathsWithMethod<M>,
  Result = JsonDataOf<OperationAt<P, M>>,
>(
  method: M,
  path: P,
  body: JsonRequestBodyOf<OperationAt<P, M>> | undefined,
  options?: RequestOptions,
): Promise<Result> {
  return apiFetch<Result>(
    path,
    method.toUpperCase(),
    body,
    options,
  );
}

export const contractGet = <
  P extends PathsWithMethod<'get'>,
  Result = JsonDataOf<OperationAt<P, 'get'>>,
>(
  path: P,
  options?: RequestOptions,
) => apiFetch<Result>(path, 'GET', undefined, options);

export const contractPost = <
  P extends PathsWithMethod<'post'>,
  Result = JsonDataOf<OperationAt<P, 'post'>>,
>(
  path: P,
  body: JsonRequestBodyOf<OperationAt<P, 'post'>>,
  options?: RequestOptions,
) => contractRequest<'post', P, Result>('post', path, body, options);

export const contractPut = <
  P extends PathsWithMethod<'put'>,
  Result = JsonDataOf<OperationAt<P, 'put'>>,
>(
  path: P,
  body: JsonRequestBodyOf<OperationAt<P, 'put'>>,
  options?: RequestOptions,
) => contractRequest<'put', P, Result>('put', path, body, options);

export const contractPatch = <
  P extends PathsWithMethod<'patch'>,
  Result = JsonDataOf<OperationAt<P, 'patch'>>,
>(
  path: P,
  body: JsonRequestBodyOf<OperationAt<P, 'patch'>>,
  options?: RequestOptions,
) => contractRequest<'patch', P, Result>('patch', path, body, options);

export const contractDelete = <
  P extends PathsWithMethod<'delete'>,
  Result = JsonDataOf<OperationAt<P, 'delete'>>,
>(
  path: P,
  options?: RequestOptions,
) => apiFetch<Result>(path, 'DELETE', undefined, options);

export const contractGetPath = <
  P extends PathsWithMethod<'get'>,
  Result = JsonDataOf<OperationAt<P, 'get'>>,
>(
  path: P,
  params: PathParameters<P>,
  options?: RequestOptions,
): Promise<Result> => contractGet<P>(interpolatePath(path, params) as P, options) as Promise<Result>;

export const contractPostPath = <
  P extends PathsWithMethod<'post'>,
  Result = JsonDataOf<OperationAt<P, 'post'>>,
>(
  path: P,
  params: PathParameters<P>,
  body: JsonRequestBodyOf<OperationAt<P, 'post'>>,
  options?: RequestOptions,
): Promise<Result> => contractPost<P>(interpolatePath(path, params) as P, body, options) as Promise<Result>;

export const contractPutPath = <
  P extends PathsWithMethod<'put'>,
  Result = JsonDataOf<OperationAt<P, 'put'>>,
>(
  path: P,
  params: PathParameters<P>,
  body: JsonRequestBodyOf<OperationAt<P, 'put'>>,
  options?: RequestOptions,
): Promise<Result> => contractPut<P>(interpolatePath(path, params) as P, body, options) as Promise<Result>;

export const contractPatchPath = <
  P extends PathsWithMethod<'patch'>,
  Result = JsonDataOf<OperationAt<P, 'patch'>>,
>(
  path: P,
  params: PathParameters<P>,
  body: JsonRequestBodyOf<OperationAt<P, 'patch'>>,
  options?: RequestOptions,
): Promise<Result> => contractPatch<P>(interpolatePath(path, params) as P, body, options) as Promise<Result>;

export const contractDeletePath = <
  P extends PathsWithMethod<'delete'>,
  Result = JsonDataOf<OperationAt<P, 'delete'>>,
>(
  path: P,
  params: PathParameters<P>,
  body?: JsonRequestBodyOf<OperationAt<P, 'delete'>>,
  options?: RequestOptions,
): Promise<Result> =>
  contractRequest<'delete', P, Result>(
    'delete',
    interpolatePath(path, params) as P,
    body,
    options,
  );
