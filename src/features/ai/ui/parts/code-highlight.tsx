'use client';

import React from 'react';

export function extractReactText(node: React.ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractReactText).join('');
  }
  if (React.isValidElement(node)) {
    const props = node.props as { children?: React.ReactNode };
    return extractReactText(props.children);
  }
  return '';
}

const LATEX_TOKEN_RE = /(\\[a-zA-Z@]+|\\[%$&#_{}]|(?<!\\)%[^\n]*|\$[^$\n]+\$)/g;
const GENERIC_CODE_TOKEN_RE = /(\/\/[^\n]*|#[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')/g;
const LATEX_LANGS = new Set(['latex', 'tex', 'bibtex', 'bib']);
const CODE_HIGHLIGHT_LANGS = new Set([
  'python',
  'py',
  'ts',
  'tsx',
  'typescript',
  'js',
  'jsx',
  'javascript',
  'json',
  'bash',
  'sh',
  'shell',
  'sql',
]);

export function renderHighlightedCode(code: string, lang: string): React.ReactNode {
  if (LATEX_LANGS.has(lang)) {
    return code.split(LATEX_TOKEN_RE).map((part, idx) => {
      if (!part) return null;
      if (part.startsWith('%')) {
        return (
          <span key={idx} className="text-muted-foreground italic">
            {part}
          </span>
        );
      }
      if (part.startsWith('\\')) {
        return (
          <span key={idx} className="text-ai font-medium">
            {part}
          </span>
        );
      }
      if (part.startsWith('$') && part.endsWith('$')) {
        return (
          <span key={idx} className="text-primary">
            {part}
          </span>
        );
      }
      return part;
    });
  }

  if (CODE_HIGHLIGHT_LANGS.has(lang)) {
    return code.split(GENERIC_CODE_TOKEN_RE).map((part, idx) => {
      if (!part) return null;
      if (part.startsWith('//') || part.startsWith('#')) {
        return (
          <span key={idx} className="text-muted-foreground italic">
            {part}
          </span>
        );
      }
      if (
        (part.startsWith('"') && part.endsWith('"')) ||
        (part.startsWith("'") && part.endsWith("'"))
      ) {
        return (
          <span key={idx} className="text-success">
            {part}
          </span>
        );
      }
      return part;
    });
  }

  return code;
}
