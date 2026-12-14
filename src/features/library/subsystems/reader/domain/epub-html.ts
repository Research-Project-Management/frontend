import JSZip from 'jszip';
import DOMPurify from 'dompurify';
import type { ReaderAnnotation } from '@/features/library/subsystems/reader/types/reader.types';
import {
  DEFAULT_ANNOTATION_COLOR,
  PdfAnnotationEngine,
} from '@/features/library/subsystems/reader/domain/reader';

function toHighlightBackgroundCss(rawColor?: string): string {
  const c = (rawColor || '').trim();
  if (!c) return 'rgba(250, 204, 21, 0.33)';
  if (/^#[0-9a-f]{6}$/i.test(c)) return `${c}55`;
  if (/^#[0-9a-f]{3}$/i.test(c)) {
    return `#${c[1]}${c[1]}${c[2]}${c[2]}${c[3]}${c[3]}55`;
  }
  if (/^#[0-9a-f]{8}$/i.test(c) || /^(?:rgba|hsla)\(/i.test(c)) return c;
  const rgbMatch = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i.exec(c);
  if (rgbMatch) return `rgba(${rgbMatch[1]}, ${rgbMatch[2]}, ${rgbMatch[3]}, 0.33)`;
  return PdfAnnotationEngine.getColorConfig(c).bg;
}

export interface EpubChapter {
  id: string;
  title: string;
  href: string;
  htmlContent: string;
}

export function sanitizeReaderHtml(rawHtml: string): string {
  const clean = DOMPurify.sanitize(rawHtml, {
    WHOLE_DOCUMENT: false,
    SANITIZE_NAMED_PROPS: true,
    ADD_TAGS: ['article', 'section', 'header', 'footer', 'figure', 'figcaption'],
    ADD_ATTR: ['target', 'rel', 'id'],
    FORBID_TAGS: [
      'style',
      'form',
      'input',
      'button',
      'iframe',
      'object',
      'embed',
      'link',
      'meta',
      'base',
    ],
    FORBID_ATTR: ['onerror', 'onload', 'name'],
  });
  if (typeof DOMParser === 'undefined') return clean;
  const parser = new DOMParser();
  const doc = parser.parseFromString(clean, 'text/html');
  doc.querySelectorAll('[style]').forEach((el) => {
    const rawStyle = el.getAttribute('style') || '';
    const sanitizedStyle = rawStyle
      .replace(/position\s*:\s*(?:fixed|sticky)\b[^;]*/gi, '')
      .replace(/z-index\s*:\s*[^;]*/gi, '')
      .trim();
    if (sanitizedStyle) {
      el.setAttribute('style', sanitizedStyle);
    } else {
      el.removeAttribute('style');
    }
  });
  doc.querySelectorAll('a[href]').forEach((a) => {
    const href = (a.getAttribute('href') || '').trim();
    if (/^(https?:|mailto:|tel:|\/\/)/i.test(href)) {
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
    } else if (href.startsWith('#')) {
      a.removeAttribute('target');
      a.removeAttribute('rel');
    } else {
      a.setAttribute('data-epub-href', href);
      a.removeAttribute('href');
      a.removeAttribute('target');
      a.removeAttribute('rel');
    }
  });
  return doc.body.innerHTML;
}

/**
 * Resolves a relative path inside an EPUB archive against a base directory.
 */
function resolveEpubPath(baseDir: string, relativeHref: string): string {
  const cleanHref = relativeHref.split('#')[0];
  if (!baseDir) return cleanHref.replace(/^\/+/, '');
  const parts = `${baseDir}/${cleanHref}`.split('/');
  const resolved: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      resolved.pop();
    } else {
      resolved.push(part);
    }
  }
  return resolved.join('/');
}

function isTextNode(node: Node | null, doc: Document): node is Text {
  if (!node || node.nodeType !== Node.TEXT_NODE) return false;
  const viewText = doc.defaultView?.Text;
  if (viewText) return node instanceof viewText;
  return typeof Text !== 'undefined' ? node instanceof Text : true;
}

function safeDecodePath(rawPath: string): string {
  try {
    return decodeURIComponent(rawPath);
  } catch (_err) {
    // Fallback to raw path when percent-encoding is malformed
    return rawPath;
  }
}

async function readZipEntryBase64(zipFile: JSZip.JSZipObject): Promise<string | null> {
  try {
    return await zipFile.async('base64');
  } catch (_err) {
    // Ignore unreadable image entries in EPUB archive
    return null;
  }
}
export async function unpackEpubArchiveChapters(
  buffer: ArrayBuffer,
  signal?: AbortSignal,
): Promise<EpubChapter[]> {
  const zip = await JSZip.loadAsync(buffer);
  if (signal?.aborted) return [];

  const containerFile = zip.file('META-INF/container.xml');
  let opfPath = '';
  if (containerFile) {
    const containerXml = await containerFile.async('text');
    if (signal?.aborted) return [];
    const match = containerXml.match(/full-path=["']([^"']+)["']/i);
    if (match?.[1]) opfPath = match[1];
  }

  if (!opfPath) {
    const opfFiles = Object.keys(zip.files).filter((k) =>
      k.toLowerCase().endsWith('.opf'),
    );
    opfPath = opfFiles[0] || '';
  }

  if (!opfPath || !zip.file(opfPath)) {
    throw new Error('Invalid EPUB archive: missing package.opf manifest.');
  }

  const opfXml = await zip.file(opfPath)!.async('text');
  if (signal?.aborted) return [];
  const opfDir = opfPath.includes('/')
    ? opfPath.slice(0, opfPath.lastIndexOf('/'))
    : '';

  const parser = new DOMParser();
  const opfDoc = parser.parseFromString(opfXml, 'application/xml');

  const manifestMap = new Map<string, { href: string; mediaType: string }>();
  const itemEls = Array.from(opfDoc.getElementsByTagName('item'));
  for (const el of itemEls) {
    const id = el.getAttribute('id');
    const href = el.getAttribute('href');
    const mediaType = el.getAttribute('media-type') || '';
    if (id && href) {
      manifestMap.set(id, { href, mediaType });
    }
  }

  const itemrefEls = Array.from(opfDoc.getElementsByTagName('itemref'));
  const loadedChapters: EpubChapter[] = [];

  for (let i = 0; i < itemrefEls.length; i++) {
    if (signal?.aborted) return [];
    const idref = itemrefEls[i].getAttribute('idref');
    if (!idref) continue;
    const manifestEntry = manifestMap.get(idref);
    if (!manifestEntry) continue;

    const resolvedPath = resolveEpubPath(opfDir, manifestEntry.href);
    const decodedPath = safeDecodePath(resolvedPath);
    const chapterFile = zip.file(resolvedPath) || zip.file(decodedPath);
    if (!chapterFile) continue;

    const rawChapterHtml = await chapterFile.async('text');
    if (signal?.aborted) return [];
    const chapterDoc = parser.parseFromString(rawChapterHtml, 'text/html');
    const chapterDir = resolvedPath.includes('/')
      ? resolvedPath.slice(0, resolvedPath.lastIndexOf('/'))
      : '';

    // Inline relative EPUB archive images as data: URLs so figures/diagrams render cleanly
    const imgEls = Array.from(chapterDoc.querySelectorAll('img[src], image[href], image[*|href]'));
    for (const imgEl of imgEls) {
      const rawSrc =
        imgEl.getAttribute('src') ||
        imgEl.getAttribute('href') ||
        imgEl.getAttribute('xlink:href');
      if (!rawSrc || /^(data:|blob:|https?:|\/\/)/i.test(rawSrc.trim())) continue;
      const resolvedImgPath = resolveEpubPath(chapterDir, rawSrc.trim());
      const decodedImgPath = safeDecodePath(resolvedImgPath);
      const imgZipFile = zip.file(resolvedImgPath) || zip.file(decodedImgPath);
      if (!imgZipFile) continue;
      const b64 = await readZipEntryBase64(imgZipFile);
      if (b64) {
        const ext = resolvedImgPath.split('.').pop()?.toLowerCase() || '';
        const mime =
          ext === 'png'
            ? 'image/png'
            : ext === 'svg'
              ? 'image/svg+xml'
              : ext === 'gif'
                ? 'image/gif'
                : ext === 'webp'
                  ? 'image/webp'
                  : 'image/jpeg';
        const dataUri = `data:${mime};base64,${b64}`;
        if (imgEl.hasAttribute('src')) {
          imgEl.setAttribute('src', dataUri);
        } else {
          imgEl.setAttribute('href', dataUri);
        }
      }
    }

    const headingText =
      chapterDoc.querySelector('h1, h2, h3, title')?.textContent?.trim() ||
      `Section ${loadedChapters.length + 1}`;
    const bodyHtml = chapterDoc.body ? chapterDoc.body.innerHTML : rawChapterHtml;

    const sanitizedHtml = sanitizeReaderHtml(bodyHtml);
    if (sanitizedHtml.trim()) {
      loadedChapters.push({
        id: idref,
        title: headingText,
        href: resolvedPath,
        htmlContent: sanitizedHtml,
      });
    }
  }

  return loadedChapters;
}

/**
 * Pure helper to inject saved annotation highlights and search query marks into sanitized chapter/snapshot HTML.
 */
export function highlightReaderHtml(
  html: string,
  annotations: ReadonlyArray<ReaderAnnotation>,
  currentPageNum: number,
  isSearchOpen: boolean,
  searchQuery: string,
): string {
  if (!html || typeof DOMParser === 'undefined') return html;
  const pageQuotes = (annotations || [])
    .filter((a) => {
      const p = a.pageIndex !== undefined ? a.pageIndex + 1 : a.pageNumber || 1;
      return p === currentPageNum && Boolean(a.quoteText?.trim());
    })
    .map((a) => ({
      id: a.id,
      quote: a.quoteText!.trim(),
      color: a.color || DEFAULT_ANNOTATION_COLOR,
    }));

  const q = isSearchOpen ? searchQuery.trim().slice(0, 120) : '';
  if (q.length < 2 && pageQuotes.length === 0) return html;

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');

  if (pageQuotes.length > 0) {
    const injectQuoteAcrossTextNodes = (quote: string, id: string, color: string): void => {
      const textNodes: Text[] = [];
      const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
      let current = walker.nextNode();
      while (current) {
        if (isTextNode(current, doc)) {
          textNodes.push(current);
        }
        current = walker.nextNode();
      }
      if (textNodes.length === 0) return;

      for (const node of textNodes) {
        const text = node.nodeValue || '';
        const idx = text.indexOf(quote);
        if (idx !== -1) {
          const frag = doc.createDocumentFragment();
          if (idx > 0) frag.appendChild(doc.createTextNode(text.slice(0, idx)));
          const mark = doc.createElement('mark');
          mark.setAttribute('data-annotation-id', id);
          mark.style.backgroundColor = toHighlightBackgroundCss(color);
          mark.style.borderRadius = '2px';
          mark.style.padding = '0 2px';
          mark.textContent = quote;
          frag.appendChild(mark);
          const after = text.slice(idx + quote.length);
          if (after) frag.appendChild(doc.createTextNode(after));
          node.parentNode?.replaceChild(frag, node);
          return;
        }
      }

      // Multi-node span match (e.g. quote crosses <em>, <a>, or <strong>)
      const offsets: Array<{ node: Text; start: number; end: number }> = [];
      let fullText = '';
      for (const node of textNodes) {
        const val = node.nodeValue || '';
        if (!val) continue;
        const start = fullText.length;
        fullText += val;
        offsets.push({ node, start, end: fullText.length });
      }
      const matchStart = fullText.indexOf(quote);
      if (matchStart === -1) return;
      const matchEnd = matchStart + quote.length;
      for (const entry of offsets) {
        if (entry.end <= matchStart || entry.start >= matchEnd) continue;
        const sliceStart = Math.max(0, matchStart - entry.start);
        const sliceEnd = Math.min(entry.end - entry.start, matchEnd - entry.start);
        const raw = entry.node.nodeValue || '';
        const frag = doc.createDocumentFragment();
        if (sliceStart > 0) frag.appendChild(doc.createTextNode(raw.slice(0, sliceStart)));
        const mark = doc.createElement('mark');
        mark.setAttribute('data-annotation-id', id);
        mark.style.backgroundColor = toHighlightBackgroundCss(color);
        mark.style.borderRadius = '2px';
        mark.style.padding = '0 2px';
        mark.textContent = raw.slice(sliceStart, sliceEnd);
        frag.appendChild(mark);
        if (sliceEnd < raw.length) frag.appendChild(doc.createTextNode(raw.slice(sliceEnd)));
        entry.node.parentNode?.replaceChild(frag, entry.node);
      }
    };

    for (const item of pageQuotes) {
      if (item.quote.length < 2) continue;
      injectQuoteAcrossTextNodes(item.quote, item.id, item.color);
    }
  }

  if (q.length < 2) return doc.body.innerHTML;

  const escaped = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`(${escaped})`, 'gi');
  let matchCount = 0;
  const MAX_MATCHES = 500;

  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
  const textNodes: Text[] = [];
  let currentNode = walker.nextNode();
  while (currentNode) {
    if (isTextNode(currentNode, doc)) {
      textNodes.push(currentNode);
    }
    currentNode = walker.nextNode();
  }

  for (const textNode of textNodes) {
    if (matchCount >= MAX_MATCHES) break;
    const text = textNode.nodeValue;
    if (!text) continue;
    regex.lastIndex = 0;
    if (!regex.test(text)) continue;
    regex.lastIndex = 0;

    const fragment = doc.createDocumentFragment();
    let lastIndex = 0;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
      if (matchCount >= MAX_MATCHES) break;
      if (match.index > lastIndex) {
        fragment.appendChild(doc.createTextNode(text.slice(lastIndex, match.index)));
      }
      const mark = doc.createElement('mark');
      mark.className = 'bg-warning/30 text-foreground rounded px-0.5';
      mark.textContent = match[0];
      fragment.appendChild(mark);
      lastIndex = regex.lastIndex;
      matchCount++;
      if (match[0].length === 0) {
        regex.lastIndex++;
      }
    }
    if (lastIndex < text.length) {
      fragment.appendChild(doc.createTextNode(text.slice(lastIndex)));
    }
    textNode.parentNode?.replaceChild(fragment, textNode);
  }

  return doc.body.innerHTML;
}
