/**
 * Type-safe OpenAPI contract helpers derived from backend `openapi.json`.
 * Regenerate `src/shared/types/openapi.generated.d.ts` via `pnpm run api:sync`.
 */

import type { components, paths } from '@/shared/types/openapi.generated';
import type { RequestOptions } from '@/shared/types/api.types';

export type ApiPaths = paths;
export type ApiSchemas = components['schemas'];
export type ApiSchema<Name extends keyof ApiSchemas> = ApiSchemas[Name];

export type ApiHttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

export type PathsWithMethod<M extends ApiHttpMethod> = {
  [P in keyof paths]: NonNullable<paths[P][M]> extends never ? never : P;
}[keyof paths];

export type OperationOf<
  P extends keyof paths,
  M extends keyof paths[P],
> = NonNullable<paths[P][M]>;

export type OperationAt<
  P extends keyof paths,
  M extends ApiHttpMethod,
> = M extends keyof paths[P] ? NonNullable<paths[P][M]> : never;

type JsonContentOf<T> = T extends { content: { 'application/json': infer R } }
  ? R
  : never;

export type JsonResponseOf<Op> = Op extends { responses: infer R }
  ? 200 extends keyof R
    ? [JsonContentOf<R[200]>] extends [never]
      ? 201 extends keyof R
        ? [JsonContentOf<R[201]>] extends [never]
          ? 202 extends keyof R
            ? JsonContentOf<R[202]>
            : unknown
          : JsonContentOf<R[201]>
        : 202 extends keyof R
          ? JsonContentOf<R[202]>
          : unknown
      : JsonContentOf<R[200]>
    : 201 extends keyof R
      ? [JsonContentOf<R[201]>] extends [never]
        ? 202 extends keyof R
          ? JsonContentOf<R[202]>
          : unknown
        : JsonContentOf<R[201]>
      : 202 extends keyof R
        ? JsonContentOf<R[202]>
        : unknown
  : unknown;

export type JsonRequestBodyOf<Op> = Op extends { requestBody?: infer B }
  ? [JsonContentOf<NonNullable<B>>] extends [never]
    ? undefined
    : JsonContentOf<NonNullable<B>>
  : undefined;

export type JsonDataOf<Op> = JsonResponseOf<Op> extends { data: infer Data }
  ? Data
  : JsonResponseOf<Op>;

export type ContractRequestOptions = RequestOptions;

export type PathParameters<Path extends string> = string extends Path
  ? Record<string, string | number>
  : Path extends `${string}{${infer Parameter}}${infer Rest}`
    ? { [Key in Parameter | keyof PathParameters<Rest>]: string | number }
    : Record<never, never>;
