import type { IngestionTokenItem } from '../types/token.types';

export type SdkSnippetLanguage = 'python' | 'colab' | 'typescript' | 'go' | 'rust' | 'curl';

export const SDK_SNIPPET_LANGUAGES: ReadonlyArray<{
  readonly id: SdkSnippetLanguage;
  readonly label: string;
}> = [
  { id: 'python', label: 'Python' },
  { id: 'colab', label: 'Colab / Kaggle' },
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
    `# Zero-dependency offline-spooled SDK: curl -fsSLO "${base}/api/v1/experiments/ingest/sdk/flux_exp.py"`,
    'import flux_exp',
    '',
    `FLUX_URL = "${base}/api/v1/experiments/ingest"`,
    '',
    'with flux_exp.init(',
    `    experiment_id="${params.experimentId}",`,
    '    name="run-01",',
    `    token="${params.token}",`,
    `    base_url="${base}",`,
    '    hyperparameters={"lr": 2e-5, "batch_size": 16, "seed": 42},',
    '    tags=["baseline", "camera-ready"],',
    ') as run:',
    '    for step in range(1, 51):',
    '        should_prune = run.log({"loss": 1.2 / step, "f1": 0.91}, step=step)',
    '        if should_prune:  # ASHA early stopping when attached to a Sweep',
    '            break',
    '    # Pre-flight SHA-256 CAS check + S3 multipart upload (/artifacts/upload or /artifacts/presign)',
    '    run.log_artifact("checkpoint.pt", kind="checkpoint", version="v1")',
  ].join('\n');
}

export function buildTypeScriptIngestionSnippet(params: SdkSnippetParams): string {
  const base = requireApiBaseUrl(params.apiBaseUrl);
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
  const base = requireApiBaseUrl(params.apiBaseUrl);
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
  const base = requireApiBaseUrl(params.apiBaseUrl);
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
  const base = requireApiBaseUrl(params.apiBaseUrl);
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

export function buildColabKaggleIngestionSnippet(params: SdkSnippetParams): string {
  const base = requireApiBaseUrl(params.apiBaseUrl);
  return [
    `# Run inside Google Colab or Kaggle Notebook cell`,
    `!curl -fsSLO "${base}/api/v1/experiments/ingest/sdk/flux_exp.py"`,
    'import os, flux_exp',
    '',
    'try:',
    '    from google.colab import userdata  # Colab Secrets',
    `    FLUX_TOKEN = userdata.get("FLUX_EXPERIMENT_TOKEN") or "${params.token}"`,
    'except Exception:',
    '    try:',
    '        from kaggle_secrets import UserSecretsClient  # Kaggle Secrets',
    `        FLUX_TOKEN = UserSecretsClient().get_secret("FLUX_EXPERIMENT_TOKEN") or "${params.token}"`,
    '    except Exception:',
    `        FLUX_TOKEN = os.environ.get("FLUX_EXPERIMENT_TOKEN", "${params.token}")`,
    '',
    '# Auto-detects Colab / Kaggle GPU runtime & streams telemetry to Flux',
    'with flux_exp.init(',
    `    experiment_id="${params.experimentId}",`,
    '    name="notebook-training-run",',
    '    token=FLUX_TOKEN,',
    `    base_url="${base}",`,
    '    benchmark_name="LCBench-OpenML",',
    '    hyperparameters={"lr": 3e-4, "epochs": 20, "seed": 42},',
    ') as run:',
    '    for epoch in range(1, 21):',
    '        run.log({"val_acc": 0.72 + 0.01 * epoch, "val_loss": 0.9 / epoch}, step=epoch)',
  ].join('\n');
}

export function buildSdkIngestionSnippet(
  lang: SdkSnippetLanguage,
  params: SdkSnippetParams,
): string {
  switch (lang) {
    case 'colab':
      return buildColabKaggleIngestionSnippet(params);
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
