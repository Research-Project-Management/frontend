import type { IngestionTokenItem } from '../types/token.types';

export type SdkSnippetLanguage = 'python' | 'typescript' | 'curl';

export const SDK_SNIPPET_LANGUAGES: ReadonlyArray<{
  readonly id: SdkSnippetLanguage;
  readonly label: string;
}> = [
  { id: 'python', label: 'Python' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'curl', label: 'REST / cURL' },
] as const;

export type SdkBundleFilename =
  | 'flux-exp-sdk-python.zip'
  | 'flux-exp-sdk-python.py'
  | 'flux-exp-sdk-typescript.ts';

export const SDK_BUNDLES: ReadonlyArray<{
  readonly filename: SdkBundleFilename;
  readonly label: string;
}> = [
  { filename: 'flux-exp-sdk-python.zip', label: 'Python package (.zip)' },
  { filename: 'flux-exp-sdk-python.py', label: 'Python SDK (.py)' },
  { filename: 'flux-exp-sdk-typescript.ts', label: 'TypeScript SDK (.ts)' },
] as const;

export interface SdkSnippetParams {
  apiBaseUrl: string;
  token: string;
  experimentId: string;
}

function requireApiBaseUrl(value: string): string {
  const base = value.trim().replace(/\/$/, '');
  if (!base) throw new Error('API base URL is required to build an SDK snippet');
  return base;
}

export function filterTokens(
  tokens: readonly IngestionTokenItem[],
  query: string,
): IngestionTokenItem[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...tokens];
  return tokens.filter(
    (t) => t.name.toLowerCase().includes(q) || t.prefix.toLowerCase().includes(q),
  );
}

export function buildPythonIngestionSnippet(params: SdkSnippetParams): string {
  const base = requireApiBaseUrl(params.apiBaseUrl);
  return [
    `# Download the client once: curl -fsSL "${base}/api/v1/experiments/ingest/sdk/flux-exp-sdk-python.py" -o flux_exp.py`,
    'import os',
    'import flux_exp',
    '',
    'with flux_exp.init(',
    `    experiment_id="${params.experimentId}",`,
    '    name="run-name",',
    `    token=os.environ["FLUX_EXPERIMENT_TOKEN"],`,
    `    base_url="${base}",`,
    '    hyperparameters={"learning_rate": 0.0003, "epochs": 10},',
    ') as run:',
    '    run.log({"train/loss": 0.42, "val/accuracy": 0.87}, step=1)',
  ].join('\n');
}

export function buildTypeScriptIngestionSnippet(params: SdkSnippetParams): string {
  const base = requireApiBaseUrl(params.apiBaseUrl);
  return [
    `// Download the client once: curl -fsSL "${base}/api/v1/experiments/ingest/sdk/flux-exp-sdk-typescript.ts" -o flux-exp-sdk-typescript.ts`,
    'import { FluxExperimentClient } from "./flux-exp-sdk-typescript";',
    '',
    'const token = process.env.FLUX_EXPERIMENT_TOKEN;',
    'if (!token) throw new Error("Set FLUX_EXPERIMENT_TOKEN before running.");',
    '',
    'const client = new FluxExperimentClient({',
    '  token,',
    `  baseUrl: "${base}",`,
    '});',
    '',
    'const run = await client.startRun({',
    `  experimentId: "${params.experimentId}",`,
    '  name: "run-name",',
    '  hyperparameters: { learningRate: 0.0003, epochs: 10 },',
    '});',
    '',
    'try {',
    '  await client.logBatch(run.id, {',
    '    metrics: [{ key: "val_accuracy", step: 1, value: 0.87 }],',
    '  });',
    '',
    '  await client.finishRun(run.id, {',
    '    status: "completed",',
    '    summaryMetrics: { val_accuracy: 0.87 },',
    '  });',
    '} catch (error) {',
    '  await client.finishRun(run.id, {',
    '    status: "failed",',
    '    exitReason: error instanceof Error ? error.message.slice(0, 64) : "unknown_error",',
    '  });',
    '  throw error;',
    '}',
  ].join('\n');
}

export function buildCurlIngestionSnippet(params: SdkSnippetParams): string {
  const base = requireApiBaseUrl(params.apiBaseUrl);
  return [
    '# Requires a POSIX shell (bash/zsh) and an issued token.',
    '# Requires jq for reading the run id from the API response.',
    'set -euo pipefail',
    'command -v jq >/dev/null || { echo "Install jq before running this example." >&2; exit 1; }',
    '',
    `FLUX_URL="${base}/api/v1/experiments/ingest"`,
    `TOKEN="${params.token}"`,
    '',
    '# 1. Start a run',
    'RUN_RESPONSE=$(curl -fsS -X POST "$FLUX_URL/runs" \\',
    '  -H "Content-Type: application/json" \\',
    '  -H "x-experiment-token: $TOKEN" \\',
    `  -d '{"experimentId":"${params.experimentId}","name":"run-name","hyperparameters":{"learning_rate":0.0003,"epochs":10}}')`,
    'RUN_ID=$(printf "%s" "$RUN_RESPONSE" | jq -r ".data.id // .id // empty")',
    'test -n "$RUN_ID" || { echo "Flux did not return a run id." >&2; exit 1; }',
    '',
    '# 2. Push metrics',
    'curl -fsS -X POST "$FLUX_URL/runs/$RUN_ID/batch" \\',
    '  -H "Content-Type: application/json" \\',
    '  -H "x-experiment-token: $TOKEN" \\',
    '  -d \'{"metrics":[{"key":"p95_latency_ms","step":1,"value":14.2}]}\'',
    '',
    '# 3. Finish the run',
    'curl -fsS -X PATCH "$FLUX_URL/runs/$RUN_ID/finish" \\',
    '  -H "Content-Type: application/json" \\',
    '  -H "x-experiment-token: $TOKEN" \\',
    '  -d \'{"status":"completed","summaryMetrics":{"val_accuracy":0.87}}\'',
  ].join('\n');
}

type SdkSnippetBuilder = (params: SdkSnippetParams) => string;

const SDK_SNIPPET_BUILDERS: Readonly<Record<SdkSnippetLanguage, SdkSnippetBuilder>> = {
  python: buildPythonIngestionSnippet,
  typescript: buildTypeScriptIngestionSnippet,
  curl: buildCurlIngestionSnippet,
};

export function buildSdkIngestionSnippet(
  lang: SdkSnippetLanguage,
  params: SdkSnippetParams,
): string {
  return SDK_SNIPPET_BUILDERS[lang](params);
}
