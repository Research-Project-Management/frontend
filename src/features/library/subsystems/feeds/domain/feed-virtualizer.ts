import type {
  FeedCreatorApiItem,
  FeedEntryApiItem,
} from '@/features/library/types/ingestion.types';

export type FeedVirtualizationStrategy =
  | {
      kind: 'openalex';
      endpointUrl: string;
      feedTitle: string;
      primaryCategory?: string;
    }
  | {
      kind: 'crossref';
      endpointUrl: string;
      feedTitle: string;
      primaryCategory?: string;
    }
  | {
      kind: 'europepmc';
      endpointUrl: string;
      feedTitle: string;
      primaryCategory?: string;
    }
  | {
      kind: 'server-fallback';
      endpointUrl: string;
      feedTitle?: string;
    };

const JOURNAL_DOMAIN_ISSN_MAP: Array<{
  pattern: RegExp;
  issn?: string;
  doiPrefix?: string;
  title: string;
}> = [
  { pattern: /nature\.com\/nature(?:\.rss|\/|$)/i, issn: '0028-0836', doiPrefix: '10.1038', title: 'Nature' },
  { pattern: /nature\.com\/nmeth/i, issn: '1548-7091', doiPrefix: '10.1038', title: 'Nature Methods' },
  { pattern: /nature\.com\/nbt/i, issn: '1087-0156', doiPrefix: '10.1038', title: 'Nature Biotechnology' },
  { pattern: /nature\.com\/nm(?:\.rss|\/|$)/i, issn: '1078-8956', doiPrefix: '10.1038', title: 'Nature Medicine' },
  { pattern: /nature\.com\/nphys/i, issn: '1745-2473', doiPrefix: '10.1038', title: 'Nature Physics' },
  { pattern: /nature\.com\/ncomms/i, issn: '2041-1723', doiPrefix: '10.1038', title: 'Nature Communications' },
  { pattern: /nature\.com\/srep/i, issn: '2045-2322', doiPrefix: '10.1038', title: 'Scientific Reports' },
  { pattern: /nature\.com/i, doiPrefix: '10.1038', title: 'Nature Portfolio' },
  { pattern: /science\.org.*jc=science|sciencemag\.org/i, issn: '0036-8075', doiPrefix: '10.1126', title: 'Science' },
  { pattern: /science\.org/i, doiPrefix: '10.1126', title: 'Science (AAAS)' },
  { pattern: /cell\.com/i, issn: '0092-8674', doiPrefix: '10.1016', title: 'Cell Press' },
  { pattern: /pnas\.org/i, issn: '0027-8424', doiPrefix: '10.1073', title: 'PNAS' },
  { pattern: /nejm\.org/i, issn: '0028-4793', doiPrefix: '10.1056', title: 'New England Journal of Medicine' },
  { pattern: /thelancet\.com/i, issn: '0140-6736', doiPrefix: '10.1016', title: 'The Lancet' },
  { pattern: /jamanetwork\.com/i, issn: '0098-7484', doiPrefix: '10.1001', title: 'JAMA Network' },
  { pattern: /bmj\.com/i, issn: '0959-8138', doiPrefix: '10.1136', title: 'The BMJ' },
  { pattern: /plos\.org|plosone\.org/i, issn: '1932-6203', doiPrefix: '10.1371', title: 'PLOS ONE' },
  { pattern: /mdpi\.com/i, doiPrefix: '10.3390', title: 'MDPI Open Access' },
  { pattern: /frontiersin\.org/i, doiPrefix: '10.3389', title: 'Frontiers' },
  { pattern: /ieeexplore\.ieee\.org|ieee\.org/i, doiPrefix: '10.1109', title: 'IEEE Xplore' },
  { pattern: /dl\.acm\.org|acm\.org/i, doiPrefix: '10.1145', title: 'ACM Digital Library' },
  { pattern: /springer\.com|link\.springer\.com/i, doiPrefix: '10.1007', title: 'SpringerLink' },
  { pattern: /oup\.com|academic\.oup\.com/i, doiPrefix: '10.1093', title: 'Oxford Academic' },
  { pattern: /aps\.org|journals\.aps\.org/i, doiPrefix: '10.1103', title: 'American Physical Society (APS)' },
  { pattern: /pubs\.acs\.org|acs\.org/i, doiPrefix: '10.1021', title: 'ACS Publications' },
  { pattern: /rsc\.org|pubs\.rsc\.org/i, doiPrefix: '10.1039', title: 'Royal Society of Chemistry' },
  { pattern: /wiley\.com|onlinelibrary\.wiley\.com/i, doiPrefix: '10.1002', title: 'Wiley Online Library' },
  { pattern: /tandfonline\.com/i, doiPrefix: '10.1080', title: 'Taylor & Francis' },
  { pattern: /elifesciences\.org/i, issn: '2050-084X', doiPrefix: '10.7554', title: 'eLife' },
];

function safeParseUrl(rawUrl: string): URL | null {
  try {
    return new URL(rawUrl);
  } catch (_err) {
    // Ignore malformed feed URL when extracting search params
    return null;
  }
}

export function resolveFeedVirtualizationPlan(
  rawUrl: string,
  rows = 30,
): FeedVirtualizationStrategy {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) {
    return { kind: 'server-fallback', endpointUrl: trimmed };
  }

  const arxivRssMatch = trimmed.match(
    /(?:rss\.arxiv\.org\/(?:rss|atom)|export\.arxiv\.org\/rss|arxiv\.org\/rss)\/([A-Za-z0-9.-]+(?:\+[A-Za-z0-9.-]+)*)/i,
  );
  if (arxivRssMatch?.[1]) {
    const rawCat = arxivRssMatch[1].split('+')[0]!;
    const queryTerm = encodeURIComponent(rawCat);
    return {
      kind: 'openalex',
      endpointUrl: `https://api.openalex.org/works?filter=indexed_in:arxiv&search=${queryTerm}&sort=publication_date:desc&per-page=${rows}`,
      feedTitle: `arXiv: ${rawCat}`,
      primaryCategory: rawCat,
    };
  }

  if (/biorxiv\.org|medrxiv\.org/i.test(trimmed)) {
    const isMedrxiv = /medrxiv\.org/i.test(trimmed);
    const repoTitle = isMedrxiv ? 'medRxiv Preprints' : 'bioRxiv Preprints';
    const parsed = safeParseUrl(trimmed);
    const subject = (parsed?.searchParams.get('subject') || '').replace(/[_-]+/g, ' ').trim();
    const queryPart = subject && subject.toLowerCase() !== 'all'
      ? `&query.bibliographic=${encodeURIComponent(subject)}`
      : '';
    const displaySubject = subject && subject.toLowerCase() !== 'all'
      ? `${repoTitle}: ${subject.charAt(0).toUpperCase() + subject.slice(1)}`
      : repoTitle;
    return {
      kind: 'crossref',
      endpointUrl: `https://api.crossref.org/works?filter=prefix:10.1101,type:posted-content${queryPart}&sort=published&order=desc&rows=${rows}`,
      feedTitle: displaySubject,
      primaryCategory: subject || (isMedrxiv ? 'medRxiv' : 'bioRxiv'),
    };
  }

  if (/pubmed\.ncbi\.nlm\.nih\.gov|ncbi\.nlm\.nih\.gov\/rss|ebi\.ac\.uk\/europepmc/i.test(trimmed)) {
    let term = 'OPEN_ACCESS:Y';
    const parsed = safeParseUrl(trimmed);
    const q =
      parsed?.searchParams.get('term') ||
      parsed?.searchParams.get('query') ||
      parsed?.searchParams.get('q');
    if (q && q.trim()) term = q.trim();
    return {
      kind: 'europepmc',
      endpointUrl: `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${encodeURIComponent(term)}&resultType=core&sort=P_PDATE_D+desc&pageSize=${rows}&format=json`,
      feedTitle: term === 'OPEN_ACCESS:Y' ? 'PubMed / EuropePMC Recent Papers' : `PubMed: ${term}`,
    };
  }

  const issnMatch = trimmed.match(/\b(\d{4}-\d{3}[\dXx])\b/);
  if (issnMatch?.[1]) {
    const issn = issnMatch[1].toUpperCase();
    return {
      kind: 'crossref',
      endpointUrl: `https://api.crossref.org/journals/${encodeURIComponent(issn)}/works?sort=published&order=desc&rows=${rows}`,
      feedTitle: `Journal Feed (ISSN ${issn})`,
    };
  }

  for (const entry of JOURNAL_DOMAIN_ISSN_MAP) {
    if (entry.pattern.test(trimmed)) {
      if (entry.issn) {
        return {
          kind: 'crossref',
          endpointUrl: `https://api.crossref.org/journals/${encodeURIComponent(entry.issn)}/works?sort=published&order=desc&rows=${rows}`,
          feedTitle: entry.title,
        };
      }
      if (entry.doiPrefix) {
        let extraQuery = '';
        if (/mdpi\.com\/rss\/journal\/([a-z0-9_-]+)/i.test(trimmed)) {
          const jMatch = trimmed.match(/mdpi\.com\/rss\/journal\/([a-z0-9_-]+)/i);
          if (jMatch?.[1]) {
            extraQuery = `&query.container-title=${encodeURIComponent(jMatch[1])}`;
          }
        }
        return {
          kind: 'crossref',
          endpointUrl: `https://api.crossref.org/works?filter=prefix:${encodeURIComponent(entry.doiPrefix)}${extraQuery}&sort=published&order=desc&rows=${rows}`,
          feedTitle: entry.title,
        };
      }
    }
  }

  if (/^https?:\/\/api\.openalex\.org\/works/i.test(trimmed)) {
    return { kind: 'openalex', endpointUrl: trimmed, feedTitle: 'OpenAlex Feed' };
  }
  if (/^https?:\/\/api\.crossref\.org\/(?:works|journals)/i.test(trimmed)) {
    return { kind: 'crossref', endpointUrl: trimmed, feedTitle: 'CrossRef Feed' };
  }

  return { kind: 'server-fallback', endpointUrl: trimmed };
}

function reconstructOpenAlexAbstract(
  invertedIndex?: Record<string, number[]> | null,
): string | undefined {
  if (!invertedIndex || typeof invertedIndex !== 'object') return undefined;
  const wordsByPosition: string[] = [];
  for (const [word, positions] of Object.entries(invertedIndex)) {
    if (!Array.isArray(positions)) continue;
    for (const pos of positions) {
      if (typeof pos === 'number' && pos >= 0 && pos < 10000) {
        wordsByPosition[pos] = word;
      }
    }
  }
  const text = wordsByPosition.filter(Boolean).join(' ').trim();
  return text || undefined;
}

export function mapOpenAlexWorksToFeedEntries(
  payload: unknown,
  defaultCategory?: string,
): FeedEntryApiItem[] {
  const results = Array.isArray((payload as { results?: unknown[] })?.results)
    ? ((payload as { results: Array<Record<string, unknown>> }).results)
    : [];
  return results.map((work, idx) => {
    const rawDoi = typeof work.doi === 'string' ? work.doi.replace(/^https?:\/\/doi\.org\//i, '') : undefined;
    const ids = (work.ids && typeof work.ids === 'object' ? work.ids : {}) as Record<string, unknown>;
    const rawArxiv = typeof ids.arxiv === 'string'
      ? ids.arxiv.replace(/^https?:\/\/arxiv\.org\/abs\//i, '')
      : rawDoi && /10\.48550\/arxiv\./i.test(rawDoi)
        ? rawDoi.replace(/^.*10\.48550\/arxiv\./i, '')
        : undefined;
    const authorships = Array.isArray(work.authorships)
      ? (work.authorships as Array<{ author?: { display_name?: string } }>)
      : [];
    const authors = authorships
      .map((a) => a?.author?.display_name?.trim() || '')
      .filter(Boolean);
    const primaryLoc = (work.primary_location && typeof work.primary_location === 'object'
      ? work.primary_location
      : {}) as {
      landing_page_url?: string;
      pdf_url?: string;
      source?: { display_name?: string };
    };
    const oa = (work.open_access && typeof work.open_access === 'object' ? work.open_access : {}) as {
      oa_url?: string;
    };
    const biblio = (work.biblio && typeof work.biblio === 'object' ? work.biblio : {}) as {
      volume?: string;
      issue?: string;
      first_page?: string;
      last_page?: string;
    };
    const pages = [biblio.first_page, biblio.last_page].filter(Boolean).join('-');
    const pubDate = typeof work.publication_date === 'string' ? work.publication_date : undefined;
    const pubYear = typeof work.publication_year === 'number' ? work.publication_year : null;
    const abstractText = reconstructOpenAlexAbstract(
      work.abstract_inverted_index as Record<string, number[]> | null | undefined,
    );
    const pdfUrl =
      primaryLoc.pdf_url ||
      oa.oa_url ||
      (rawArxiv ? `https://arxiv.org/pdf/${rawArxiv}.pdf` : undefined);
    const landingUrl =
      primaryLoc.landing_page_url ||
      (rawArxiv ? `https://arxiv.org/abs/${rawArxiv}` : undefined) ||
      (rawDoi ? `https://doi.org/${rawDoi}` : undefined);

    return {
      id: rawDoi ? `doi:${rawDoi}` : rawArxiv ? `arxiv:${rawArxiv}` : String(work.id || `oa-${idx}`),
      title: String(work.title || work.display_name || 'Untitled Article'),
      authors,
      doi: rawDoi,
      arxivId: rawArxiv,
      primaryCategory: defaultCategory,
      url: landingUrl,
      link: landingUrl,
      pdfUrl,
      publicationDate: pubDate,
      published: pubDate,
      year: pubYear,
      publicationTitle: primaryLoc.source?.display_name || (rawArxiv ? 'arXiv' : undefined),
      volume: biblio.volume || undefined,
      issue: biblio.issue || undefined,
      pages: pages || undefined,
      abstract: abstractText,
      summary: abstractText,
    };
  });
}

export function mapCrossRefWorksToFeedEntries(
  payload: unknown,
  defaultTitle?: string,
  defaultCategory?: string,
): FeedEntryApiItem[] {
  const msg = (payload && typeof payload === 'object' && 'message' in payload
    ? (payload as { message?: { items?: Array<Record<string, unknown>> } }).message
    : undefined);
  const items = Array.isArray(msg?.items) ? msg.items : [];
  return items.map((item, idx) => {
    const rawTitle = Array.isArray(item.title) ? String(item.title[0] || '') : String(item.title || 'Untitled Article');
    const doi = typeof item.DOI === 'string' ? item.DOI : undefined;
    const containerArr = item['container-title'];
    const journal = Array.isArray(containerArr) && containerArr[0]
      ? String(containerArr[0])
      : typeof containerArr === 'string' && containerArr
        ? containerArr
        : defaultTitle;
    const rawAuthors = Array.isArray(item.author)
      ? (item.author as Array<{ given?: string; family?: string; name?: string }>)
      : [];
    const authors = rawAuthors
      .map((a) => [a.given, a.family].filter(Boolean).join(' ') || a.name || '')
      .filter(Boolean);
    const creators: FeedCreatorApiItem[] = rawAuthors.map((a) => ({
      firstName: a.given || '',
      lastName: a.family || a.name || '',
      creatorType: 'author',
    }));
    const dateParts =
      (item.published as { 'date-parts'?: number[][] } | undefined)?.['date-parts']?.[0] ||
      (item['published-online'] as { 'date-parts'?: number[][] } | undefined)?.['date-parts']?.[0] ||
      (item.issued as { 'date-parts'?: number[][] } | undefined)?.['date-parts']?.[0] ||
      (item.created as { 'date-parts'?: number[][] } | undefined)?.['date-parts']?.[0];
    const pubDate = dateParts && dateParts[0]
      ? `${dateParts[0]}-${String(dateParts[1] || 1).padStart(2, '0')}-${String(dateParts[2] || 1).padStart(2, '0')}`
      : undefined;
    const links = Array.isArray(item.link)
      ? (item.link as Array<{ 'content-type'?: string; URL?: string }>)
      : [];
    const pdfUrl =
      links.find((l) => l['content-type'] === 'application/pdf')?.URL ||
      (doi && /^10\.1101\//.test(doi) ? `https://www.biorxiv.org/content/${doi}.full.pdf` : undefined);
    const rawAbstract = typeof item.abstract === 'string'
      ? item.abstract.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
      : undefined;

    return {
      id: doi ? `doi:${doi}` : `cr-${idx}`,
      title: rawTitle || 'Untitled Article',
      authors,
      creators,
      doi,
      primaryCategory: defaultCategory,
      url: (typeof item.URL === 'string' ? item.URL : undefined) || (doi ? `https://doi.org/${doi}` : undefined),
      link: (typeof item.URL === 'string' ? item.URL : undefined) || (doi ? `https://doi.org/${doi}` : undefined),
      pdfUrl,
      publicationDate: pubDate,
      published: pubDate,
      year: dateParts?.[0] ?? null,
      publicationTitle: journal,
      volume: typeof item.volume === 'string' ? item.volume : undefined,
      issue: typeof item.issue === 'string' ? item.issue : undefined,
      pages: typeof item.page === 'string' ? item.page : undefined,
      abstract: rawAbstract,
      summary: rawAbstract,
    };
  });
}

export function mapEuropePmcWorksToFeedEntries(payload: unknown): FeedEntryApiItem[] {
  const resultList = (payload as { resultList?: { result?: Array<Record<string, unknown>> } })?.resultList;
  const items = Array.isArray(resultList?.result) ? resultList.result : [];
  return items.map((item, idx) => {
    const doi = typeof item.doi === 'string' ? item.doi : undefined;
    const pmid = typeof item.pmid === 'string' ? item.pmid : undefined;
    const pmcid = typeof item.pmcid === 'string' ? item.pmcid : undefined;
    const authorStr = typeof item.authorString === 'string' ? item.authorString : '';
    const authors = authorStr
      .split(',')
      .map((s) => s.replace(/\.$/, '').trim())
      .filter(Boolean);
    const pubDate = typeof item.firstPublicationDate === 'string' ? item.firstPublicationDate : undefined;
    const pubYear = typeof item.pubYear === 'string' ? Number.parseInt(item.pubYear, 10) : null;
    const landingUrl = doi
      ? `https://doi.org/${doi}`
      : pmid
        ? `https://pubmed.ncbi.nlm.nih.gov/${pmid}/`
        : undefined;
    const pdfUrl = pmcid
      ? `https://europepmc.org/backend/ptpmcrender.fcgi?accid=${pmcid}&blobtype=pdf`
      : undefined;
    const abstractText = typeof item.abstractText === 'string'
      ? item.abstractText.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
      : undefined;

    return {
      id: doi ? `doi:${doi}` : pmid ? `pmid:${pmid}` : `epmc-${idx}`,
      title: String(item.title || 'Untitled Article').replace(/\.$/, ''),
      authors,
      doi,
      url: landingUrl,
      link: landingUrl,
      pdfUrl,
      publicationDate: pubDate,
      published: pubDate,
      year: Number.isFinite(pubYear) ? pubYear : null,
      publicationTitle: typeof item.journalTitle === 'string' ? item.journalTitle : undefined,
      volume: typeof item.journalVolume === 'string' ? item.journalVolume : undefined,
      issue: typeof item.issue === 'string' ? item.issue : undefined,
      pages: typeof item.pageInfo === 'string' ? item.pageInfo : undefined,
      abstract: abstractText,
      summary: abstractText,
    };
  });
}
