const AUTHOR_DELIMITER_REGEX = /\s+and\s+|;/i;
const COMMA_SPACING_REGEX = /,\s*/g;
const WHITESPACE_SPLIT_REGEX = /\s+/;
const VIETNAMESE_DIACRITIC_REGEX = /[àáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/i;

export function formatShortAuthor(rawAuthorStr?: string): string {
  if (!rawAuthorStr) return '';
  const authors = rawAuthorStr
    .split(AUTHOR_DELIMITER_REGEX)
    .map((a) => a.trim())
    .filter(Boolean);

  if (authors.length === 0) return '';

  const formatSingle = (authorStr: string): string => {
    const trimmed = authorStr.trim();
    if (VIETNAMESE_DIACRITIC_REGEX.test(trimmed)) {
      return trimmed.replace(COMMA_SPACING_REGEX, ' ');
    }
    if (trimmed.includes(',')) {
      return trimmed.split(',')[0].trim();
    }
    const parts = trimmed.split(WHITESPACE_SPLIT_REGEX);
    return parts[parts.length - 1] || trimmed;
  };

  const firstAuthor = formatSingle(authors[0]);
  if (authors.length === 1) return firstAuthor;
  if (authors.length === 2) return `${firstAuthor} & ${formatSingle(authors[1])}`;
  return `${firstAuthor} ${VIETNAMESE_DIACRITIC_REGEX.test(authors[0]) ? 'và c.s.' : 'et al.'}`;
}
