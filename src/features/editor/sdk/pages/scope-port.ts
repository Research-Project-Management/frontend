export interface SdkPageScopeState {
  spaceId?: string | null;
  projectId?: string | null;
  rootPageId?: string | null;
  parentPageId?: string | null;
  currentPage?: {
    id?: string | null;
    spaceId?: string | null;
    projectId?: string | null;
  } | null;
}

let sdkPageScopeReader: (() => SdkPageScopeState | undefined) | null = null;

export function registerSdkPageScopeReader(
  reader: () => SdkPageScopeState | undefined,
): void {
  sdkPageScopeReader = reader;
}

export function getSdkPageScopeState(): SdkPageScopeState | undefined {
  return sdkPageScopeReader?.();
}
