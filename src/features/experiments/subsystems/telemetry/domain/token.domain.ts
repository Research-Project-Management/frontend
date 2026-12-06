import type { IngestionTokenItem } from '../types/token.types';

export type SdkSnippetLanguage = 'python' | 'typescript' | 'go' | 'rust' | 'curl';

export const SDK_SNIPPET_LANGUAGES: ReadonlyArray<{
  readonly id: SdkSnippetLanguage;
  readonly label: string;
}> = [
  { id: 'python', label: 'Python' },
  { id: 'typescript', label: 'TypeScript' },
  { id: 'go', label: 'Go' },
  { id: 'rust', label: 'Rust' },
  { id: 'curl', label: 'cURL' },
] as const;

export interface SdkSnippetParams {
  apiBaseUrl: string;
  token: string;
  experimentId: string;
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
  const base = params.apiBaseUrl.replace(/\/$/, '') || 'http://localhost:3001';
  return [
    'import requests',
    '',
    `FLUX_URL = "${base}/api/v1/experiments/ingest"`,
    `HEADERS = {"x-experiment-token": "${params.token}"}`,
    '',
    '# 1. Start an experiment run',
    'run = requests.post(f"{FLUX_URL}/runs", headers=HEADERS, json={',
    `    "experimentId": "${params.experimentId}",`,
    '    "name": "run-01",',
    '    "device": "RTX 4090",',
    '    "hyperparameters": {"lr": 2e-5, "batch_size": 16},',
    '}).json()["data"]',
    'run_id = run["id"]',
    '',
    '# 2. Stream step metrics & logs in a single batch',
    'requests.post(f"{FLUX_URL}/runs/{run_id}/batch", headers=HEADERS, json={',
    '    "metrics": [{"key": "loss", "step": 1, "value": 0.42}, {"key": "f1", "step": 1, "value": 0.88}],',
    '    "logs": [{"level": "info", "message": "Epoch 1 completed"}]',
    '})',
    '',
    '# 3. Upload binary checkpoint directly to CAS & link lineage',
    'with open("checkpoint.pt", "rb") as f:',
    '    requests.post(f"{FLUX_URL}/artifacts/upload", headers=HEADERS,',
    '        files={"file": ("checkpoint.pt", f)},',
    '        data={"kind": "checkpoint", "version": "v1", "runId": run_id, "role": "output"})',
    '',
    '# 4. Finalize run with summary metrics',
    'requests.patch(f"{FLUX_URL}/runs/{run_id}/finish", headers=HEADERS, json={',
    '    "status": "completed",',
    '    "summaryMetrics": {"f1": 0.88, "loss": 0.42}',
    '})',
  ].join('\n');
}

export function buildTypeScriptIngestionSnippet(params: SdkSnippetParams): string {
  const base = params.apiBaseUrl.replace(/\/$/, '') || 'http://localhost:3001';
  return [
    `const FLUX_URL = "${base}/api/v1/experiments/ingest";`,
    `const HEADERS = { "Content-Type": "application/json", "x-experiment-token": "${params.token}" };`,
    '',
    '// 1. Start run',
    'const res = await fetch(`${FLUX_URL}/runs`, {',
    '  method: "POST",',
    '  headers: HEADERS,',
    `  body: JSON.stringify({ experimentId: "${params.experimentId}", name: "ts-bench-01" }),`,
    '});',
    'const { data: run } = await res.json();',
    '',
    '// 2. Log batch telemetry & finish',
    'await fetch(`${FLUX_URL}/runs/${run.id}/batch`, {',
    '  method: "POST",',
    '  headers: HEADERS,',
    '  body: JSON.stringify({ metrics: [{ key: "throughput_rps", step: 1, value: 8450 }] }),',
    '});',
    'await fetch(`${FLUX_URL}/runs/${run.id}/finish`, {',
    '  method: "PATCH",',
    '  headers: HEADERS,',
    '  body: JSON.stringify({ status: "completed", summaryMetrics: { throughput_rps: 8450 } }),',
    '});',
  ].join('\n');
}

export function buildGoIngestionSnippet(params: SdkSnippetParams): string {
  const base = params.apiBaseUrl.replace(/\/$/, '') || 'http://localhost:3001';
  return [
    'package main',
    '',
    'import ("bytes"; "net/http")',
    '',
    'func logBatch(runID string) error {',
    `  url := "${base}/api/v1/experiments/ingest/runs/" + runID + "/batch"`,
    '  body := []byte(`{"metrics":[{"key":"p95_latency_ms","step":1,"value":12.4}]}`)',
    '  req, _ := http.NewRequest("POST", url, bytes.NewBuffer(body))',
    '  req.Header.Set("Content-Type", "application/json")',
    `  req.Header.Set("x-experiment-token", "${params.token}")`,
    '  resp, err := http.DefaultClient.Do(req)',
    '  if resp != nil { defer resp.Body.Close() }',
    '  return err',
    '}',
  ].join('\n');
}

export function buildRustIngestionSnippet(params: SdkSnippetParams): string {
  const base = params.apiBaseUrl.replace(/\/$/, '') || 'http://localhost:3001';
  return [
    'use reqwest::Client;',
    'use serde_json::json;',
    '',
    'pub async fn log_flux_run(client: &Client) -> reqwest::Result<()> {',
    `    let base = "${base}/api/v1/experiments/ingest";`,
    '    client.post(format!("{base}/runs"))',
    `        .header("x-experiment-token", "${params.token}")`,
    `        .json(&json!({ "experimentId": "${params.experimentId}", "name": "rust-sys-01" }))`,
    '        .send().await?;',
    '    Ok(())',
    '}',
  ].join('\n');
}

export function buildCurlIngestionSnippet(params: SdkSnippetParams): string {
  const base = params.apiBaseUrl.replace(/\/$/, '') || 'http://localhost:3001';
  return [
    `FLUX_URL="${base}/api/v1/experiments/ingest"`,
    `TOKEN="${params.token}"`,
    '',
    '# 1. Start a benchmark/experiment run',
    'curl -s -X POST "$FLUX_URL/runs" \\',
    '  -H "Content-Type: application/json" \\',
    '  -H "x-experiment-token: $TOKEN" \\',
    `  -d '{"experimentId":"${params.experimentId}","name":"bench-run-01","hyperparameters":{"concurrency":128}}'`,
    '',
    '# 2. Push metric batch (replace <RUN_ID>)',
    'curl -s -X POST "$FLUX_URL/runs/<RUN_ID>/batch" \\',
    '  -H "Content-Type: application/json" \\',
    '  -H "x-experiment-token: $TOKEN" \\',
    '  -d \'{"metrics":[{"key":"p95_latency_ms","step":1,"value":14.2}]}\'',
    '',
    '# 3. Upload binary artifact to CAS',
    'curl -s -X POST "$FLUX_URL/artifacts/upload" \\',
    '  -H "x-experiment-token: $TOKEN" \\',
    '  -F "file=@results.parquet" -F "kind=output" -F "runId=<RUN_ID>"',
  ].join('\n');
}

export function buildSdkIngestionSnippet(
  lang: SdkSnippetLanguage,
  params: SdkSnippetParams,
): string {
  switch (lang) {
    case 'typescript':
      return buildTypeScriptIngestionSnippet(params);
    case 'go':
      return buildGoIngestionSnippet(params);
    case 'rust':
      return buildRustIngestionSnippet(params);
    case 'curl':
      return buildCurlIngestionSnippet(params);
    case 'python':
    default:
      return buildPythonIngestionSnippet(params);
  }
}
