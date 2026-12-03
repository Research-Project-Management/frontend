/**
 * ai-prompts.ts
 *
 * Core Domain prompts and quick actions for Academic AI Assistant.
 * Location: `features/editor/domain/ai/ai-prompts.ts`
 */

export interface QuickAction {
  id: string;
  label: string;
  prompt: string;
}

export interface EditorSuggestion {
  id: string;
  text: string;
  prompt: string;
}

/**
 * Four document-level suggestions ordered by the LaTeX authoring lifecycle:
 * 1. Structure & Outline -> 2. Citations -> 3. Compile & Diagnostics -> 4. Review & Polish.
 * Length-calibrated (61-64 chars) to match Global AI suggestions without truncation.
 */
export const EDITOR_SUGGESTIONS: readonly EditorSuggestion[] = [
  {
    id: 'structure_audit',
    text: "Audit this document's outline, section balance, and cross-refs",
    prompt:
      'Audit the document structure, outline balance, cross-references (\\ref/\\label), \\input links, and missing LaTeX packages.',
  },
  {
    id: 'citation_review',
    text: 'Scan this document for unsupported claims and missing citations',
    prompt:
      'Scan this document for unsupported claims, undefined citation keys, and bibliography gaps.',
  },
  {
    id: 'compile_fix',
    text: 'Compile this document and fix LaTeX syntax errors or warnings',
    prompt:
      'Compile this document, lint for LaTeX syntax issues, and propose fixes for any errors or warnings.',
  },
  {
    id: 'review_polish',
    text: 'Review this document for clarity, academic tone, and key edits',
    prompt:
      'Review this document for clarity, academic tone, and conciseness, and suggest concrete edits.',
  },
] as const;

export const QUICK_ACTIONS: readonly QuickAction[] = [
  {
    id: 'polish',
    label: 'Academic Polish',
    prompt:
      'Rewrite this text in a rigorous, concise, and formal academic style using standard LaTeX.',
  },
  {
    id: 'explain',
    label: 'Explain Content',
    prompt:
      'Provide a detailed explanation of the mathematical derivation, algorithm, or theoretical concept in this LaTeX snippet.',
  },
  {
    id: 'abstract',
    label: 'Draft Abstract',
    prompt:
      'Based on the current document context, compose a concise, publication-ready academic abstract between 150-250 words.',
  },
  {
    id: 'bibtex',
    label: 'BibTeX Suggestions',
    prompt:
      'Suggest classic references and properly formatted BibTeX citation entries appropriate for this topic.',
  },
  {
    id: 'citation_review',
    label: 'Review Citations',
    prompt:
      'Scan this document for unsupported claims, undefined citation keys, and bibliography gaps.',
  },
  {
    id: 'structure_audit',
    label: 'Audit Structure',
    prompt:
      'Audit the multi-file document structure, outline balance, cross-references (\\ref/\\label), \\input links, and missing LaTeX packages.',
  },
] as const;
