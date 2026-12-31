export const LIBRARY_UPLOAD_EXTENSIONS = [
  '.pdf',
  '.bib',
  '.bibtex',
  '.ris',
  '.json',
  '.csl',
  '.csl.json',
  '.xml',
  '.mods',
  '.rdf',
  '.nbib',
  '.medline',
  '.csv',
  '.txt',
] as const;

export interface LibraryUploadFilePartition<TFile extends Pick<File, 'name'>> {
  accepted: TFile[];
  rejected: TFile[];
}

export function isSupportedLibraryUploadFile(file: Pick<File, 'name'>): boolean {
  const filename = file.name.trim().toLowerCase();
  return LIBRARY_UPLOAD_EXTENSIONS.some((extension) => filename.endsWith(extension));
}

export function partitionLibraryUploadFiles<TFile extends Pick<File, 'name'>>(
  files: Iterable<TFile>,
): LibraryUploadFilePartition<TFile> {
  const accepted: TFile[] = [];
  const rejected: TFile[] = [];

  for (const file of files) {
    (isSupportedLibraryUploadFile(file) ? accepted : rejected).push(file);
  }

  return { accepted, rejected };
}
