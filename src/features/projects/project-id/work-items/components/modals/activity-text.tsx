import React from "react";
import { sanitizeExternalHref } from "@/shared/utils/format";

const URL_REGEX = /(https?:\/\/[^\s]+)/g;
const TOKEN_REGEX = /(@\[[^\]]+\]\([^)]+\)|`[^`]+`)/g;
const MENTION_MATCH = /^@\[([^\]]+)\]\(([^)]+)\)$/;

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function renderFormattedText(text: string, prefix: string) {
  if (!text) return null;
  const parts = text.split(TOKEN_REGEX);
  return parts.map((part, idx) => {
    if (!part) return null;
    const mentionMatch = part.match(MENTION_MATCH);
    if (mentionMatch) {
      const name = mentionMatch[1];
      return (
        <span
          key={`${prefix}-mention-${idx}`}
          className="inline-flex items-center px-1.5 py-0.5 rounded bg-primary/10 text-primary font-medium text-11 align-baseline mx-0.5"
        >
          @{name}
        </span>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={`${prefix}-code-${idx}`}
          className="px-1 py-0.5 rounded bg-muted font-mono text-11 text-foreground border border-border/50 mx-0.5"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <span key={`${prefix}-txt-${idx}`}>{part}</span>;
  });
}

/**
 * Renders work item comment text with sanitized URLs, attachment links, inline code, and mentions.
 */
export function renderCommentContent(
  content: string,
  attachmentLinks: Array<{ name: string; url: string }> = [],
) {
  const nameToUrl = new Map(
    attachmentLinks
      .filter((item) => item?.name && item?.url)
      .map((item) => [item.name, item.url]),
  );

  const attachmentNames = Array.from(nameToUrl.keys()).sort((a, b) => b.length - a.length);
  const attachmentRegex =
    attachmentNames.length > 0
      ? new RegExp(`(${attachmentNames.map(escapeRegExp).join("|")})`, "g")
      : null;
  const lines = content.split("\n");

  return lines.map((line, lineIndex) => {
    const segments = attachmentRegex ? line.split(attachmentRegex) : [line];

    return (
      <span key={`line-${lineIndex}`}>
        {segments.map((segment, segmentIndex) => {
          const matchedAttachmentUrl = nameToUrl.get(segment);
          if (matchedAttachmentUrl) {
            const safeAttachmentHref = sanitizeExternalHref(matchedAttachmentUrl);
            if (!safeAttachmentHref) {
              return (
                <span key={`file-${lineIndex}-${segmentIndex}`} className="font-medium text-foreground">
                  {segment}
                </span>
              );
            }
            return (
              <a
                key={`file-${lineIndex}-${segmentIndex}`}
                href={safeAttachmentHref}
                target="_blank"
                rel="noopener noreferrer"
                className="text-foreground underline decoration-foreground decoration-1 underline-offset-2 hover:text-foreground font-medium"
              >
                {segment}
              </a>
            );
          }

          return segment.split(URL_REGEX).map((part, urlIndex) => {
            if (/^https?:\/\/\S+$/.test(part)) {
              const safePartHref = sanitizeExternalHref(part);
              if (!safePartHref) return <span key={`url-${lineIndex}-${segmentIndex}-${urlIndex}`}>{part}</span>;
              return (
                <a
                  key={`url-${lineIndex}-${segmentIndex}-${urlIndex}`}
                  href={safePartHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-primary underline decoration-primary decoration-1 underline-offset-2 hover:underline"
                >
                  {part}
                </a>
              );
            }

            return (
              <React.Fragment key={`fmt-${lineIndex}-${segmentIndex}-${urlIndex}`}>
                {renderFormattedText(part, `p-${lineIndex}-${segmentIndex}-${urlIndex}`)}
              </React.Fragment>
            );
          });
        })}
        {lineIndex < lines.length - 1 ? <br /> : null}
      </span>
    );
  });
}
