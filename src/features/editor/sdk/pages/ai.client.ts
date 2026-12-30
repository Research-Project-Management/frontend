/**
 * ai.client.ts
 *
 * Client-side LaTeX error remediation and AI authoring helpers.
 */

import { contractPostPath } from '@/shared/lib/contract-api';
import { getSdkPageScopeState, resolveSdkSpaceId } from './scope-port';
import {
  fixLatexError,
  type AiErrorFixParams,
  type AiErrorFixResult,
} from '@/features/editor/domain/ai/ai-error-assist';

export type { AiErrorFixParams, AiErrorFixResult };

export interface AiLatexGenerationOptions {
  spaceId?: string;
  pageId?: string;
  image?: File | Blob | null;
}

interface SyncChatResponseDto {
  response?: {
    summary?: string;
    blocks?: Array<{ content?: string }>;
  };
  data?: {
    response?: {
      summary?: string;
      blocks?: Array<{ content?: string }>;
    };
  };
}

function extractSyncChatText(res: SyncChatResponseDto | null | undefined): string {
  const envelope = res?.response ?? res?.data?.response;
  if (!envelope) return '';
  const blockText = envelope.blocks
    ?.map((block) => (typeof block?.content === 'string' ? block.content : ''))
    .filter(Boolean)
    .join('\n\n')
    .trim();
  if (blockText) return blockText;
  return typeof envelope.summary === 'string' ? envelope.summary.trim() : '';
}

export function stripLatexCodeFences(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';

  const fencedMatch = trimmed.match(/```(?:latex|tex|math)?\s*\r?\n?([\s\S]*?)```/i);
  if (fencedMatch && fencedMatch[1] !== undefined) {
    return fencedMatch[1].trim();
  }

  return trimmed
    .replace(/^```(?:latex|tex|math)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
}

async function blobToDataUrl(blob: File | Blob): Promise<{
  dataUrl: string;
  mimeType: string;
  name: string;
}> {
  const mimeType = blob.type || 'image/png';
  const name = blob instanceof File && blob.name ? blob.name : 'attachment.png';

  if (typeof FileReader !== 'undefined') {
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
      reader.onerror = () => reject(reader.error || new Error('Failed to read image file'));
      reader.readAsDataURL(blob);
    });
    return { dataUrl, mimeType, name };
  }

  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 = typeof btoa === 'function' ? btoa(binary) : Buffer.from(bytes).toString('base64');
  return { dataUrl: `data:${mimeType};base64,${base64}`, mimeType, name };
}

function resolveAiContextIds(options?: AiLatexGenerationOptions): {
  spaceId: string;
  pageId?: string;
} {
  const pageState =
    getSdkPageScopeState();
  const requestedSpaceId =
    options?.spaceId?.trim() ||
    pageState?.spaceId?.trim() ||
    'personal';
  const spaceId = resolveSdkSpaceId(requestedSpaceId);
  const pageId =
    options?.pageId?.trim() ||
    pageState?.rootPageId?.trim() ||
    pageState?.parentPageId?.trim() ||
    pageState?.currentPage?.id ||
    undefined;
  return { spaceId, pageId };
}

async function executeSyncLatexPrompt(params: {
  systemInstruction: string;
  userPrompt: string;
  options?: AiLatexGenerationOptions;
}): Promise<string> {
  const { spaceId, pageId } = resolveAiContextIds(params.options);
  const imagePayload = params.options?.image
    ? await blobToDataUrl(params.options.image)
    : null;

  const userContent = [
    params.userPrompt.trim(),
    imagePayload ? `[Attached image: ${imagePayload.name}]` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  if (!userContent) {
    throw new Error('A prompt or reference image is required.');
  }

  const attachments = imagePayload
    ? [
        {
          type: 'image_url',
          name: imagePayload.name,
          mimeType: imagePayload.mimeType,
          url: imagePayload.dataUrl,
          dataUrl: imagePayload.dataUrl,
        },
      ]
    : undefined;

  const res = await contractPostPath('/api/v1/ai/chat/sync', {}, {
    spaceId,
    ...(pageId ? { pageId } : {}),
    ephemeral: true,
    intentHint: 'direct',
    messages: [
      {
        role: 'system',
        content: params.systemInstruction,
      },
      {
        role: 'user',
        content: userContent,
        ...(attachments ? { attachments } : {}),
      },
    ],
    ...(imagePayload
      ? {
          context: {
            images: [imagePayload],
          },
        }
      : {}),
  } as never) as SyncChatResponseDto;

  const rawContent = extractSyncChatText(res);

  return stripLatexCodeFences(rawContent);
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseJsonRecordFromAiResponse(raw: string): Record<string, unknown> | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const fencedJson = trimmed.match(/```(?:json)?\s*\r?\n?([\s\S]*?)```/i);
  const candidate = fencedJson && fencedJson[1] !== undefined ? fencedJson[1].trim() : trimmed;

  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  const jsonSlice =
    firstBrace !== -1 && lastBrace > firstBrace
      ? candidate.slice(firstBrace, lastBrace + 1)
      : candidate;

  try {
    const parsed: unknown = JSON.parse(jsonSlice);
    return isPlainRecord(parsed) ? parsed : null;
  } catch (_parseErr) {
    // Non-JSON LLM reply; caller falls back to deterministic local fix
    return null;
  }
}

/**
 * Suggest a fix for a LaTeX compilation error via `/api/v1/ai/chat/sync`,
 * falling back to `fixLatexError(params)` only when offline or when the AI request fails/returns empty.
 */
export async function suggestLatexFix(
  params: AiErrorFixParams,
): Promise<AiErrorFixResult> {
  const fallback: AiErrorFixResult = {
    ...fixLatexError(params),
    isOfflineFallback: true,
  };

  if (typeof navigator !== 'undefined' && ! navigator.onLine) {
    return fallback;
  }

  const lineNum = params.errorLine && params.errorLine > 0 ? params.errorLine : 1;
  const { spaceId, pageId } = resolveAiContextIds({
    spaceId: params.spaceId,
    pageId: params.pageId,
  });

  const codeSnippet = (
    params.surroundingCode ||
    (params.fullCode ? params.fullCode.slice(0, 3000) : '')
  ).trim();

  const promptLines = [
    `Error message: ${params.errorMessage}`,
    params.errorFile ? `File: ${params.errorFile}` : '',
    `Error line: ${lineNum}`,
    params.detail ? `Compiler detail: ${params.detail}` : '',
    fallback.originalSnippet ? `Target line (${lineNum}): ${fallback.originalSnippet}` : '',
    codeSnippet ? `Surrounding LaTeX context:\n${codeSnippet}` : '',
  ].filter(Boolean);

  try {
    const res = await contractPostPath('/api/v1/ai/chat/sync', {}, {
        spaceId,
        ...(pageId ? { pageId } : {}),
        ephemeral: true,
        intentHint: 'direct',
        messages: [
          {
            role: 'system',
            content:
              'You are an expert LaTeX compiler diagnostics assistant. Return ONLY a concise valid JSON object with keys {"explanation":"one-sentence root cause and fix","originalSnippet":"exact broken line text","fixedSnippet":"compilable replacement for the error line"} and no surrounding markdown prose.',
          },
          {
            role: 'user',
            content: promptLines.join('\n'),
          },
        ],
      } as never, {
        timeout: 15_000,
        silent: true,
      }) as SyncChatResponseDto;

    const parsed = parseJsonRecordFromAiResponse(extractSyncChatText(res));
    if (!parsed) {
      return fallback;
    }

    const explanation =
      typeof parsed.explanation === 'string' && parsed.explanation.trim()
        ? parsed.explanation.trim()
        : '';
    const originalSnippet =
      typeof parsed.originalSnippet === 'string'
        ? parsed.originalSnippet
        : fallback.originalSnippet;
    const fixedSnippet =
      typeof parsed.fixedSnippet === 'string'
        ? stripLatexCodeFences(parsed.fixedSnippet)
        : '';

    if (!explanation && !fixedSnippet) {
      return fallback;
    }

    const startLine =
      typeof parsed.startLine === 'number' &&
      Number.isInteger(parsed.startLine) &&
      parsed.startLine > 0
        ? parsed.startLine
        : lineNum;
    const endLine =
      typeof parsed.endLine === 'number' &&
      Number.isInteger(parsed.endLine) &&
      parsed.endLine >= startLine
        ? parsed.endLine
        : startLine;
    const confidence: AiErrorFixResult['confidence'] =
      parsed.confidence === 'high' ||
      parsed.confidence === 'medium' ||
      parsed.confidence === 'low'
        ? parsed.confidence
        : fixedSnippet
          ? 'medium'
          : 'low';

    return {
      explanation: explanation || fallback.explanation,
      originalSnippet,
      fixedSnippet,
      startLine,
      endLine,
      confidence,
      isOfflineFallback: false,
    };
  } catch (_err) {
    // Offline, timeout, or upstream error — fall back cleanly to local deterministic check
    return fallback;
  }
}

/**
 * Generate a publication-grade LaTeX table via `/api/ai/editor-chat/sync`.
 */
export async function generateLatexTable(
  prompt: string,
  options?: AiLatexGenerationOptions,
): Promise<string> {
  return executeSyncLatexPrompt({
    systemInstruction:
      'You are an expert academic LaTeX typesetter. Return ONLY valid, compilable LaTeX table code (such as \\begin{table}...\\begin{tabular}...\\end{tabular}...\\end{table}) with no surrounding commentary or markdown prose.',
    userPrompt:
      prompt.trim() ||
      'Transcribe the attached image into a clean, compilable LaTeX table.',
    options,
  });
}

/**
 * Generate a publication-grade LaTeX equation via `/api/ai/editor-chat/sync`.
 */
export async function generateLatexEquation(
  prompt: string,
  options?: AiLatexGenerationOptions,
): Promise<string> {
  return executeSyncLatexPrompt({
    systemInstruction:
      'You are an expert mathematical LaTeX typesetter. Return ONLY valid, compilable LaTeX equation code (e.g. \\begin{equation}...\\end{equation} or raw math expression) with no surrounding commentary or markdown prose.',
    userPrompt:
      prompt.trim() ||
      'Transcribe the attached formula image into clean, compilable LaTeX equation code.',
    options,
  });
}

export const ai = {
  suggestLatexFix,
  generateLatexTable,
  generateLatexEquation,
  stripLatexCodeFences,
};
