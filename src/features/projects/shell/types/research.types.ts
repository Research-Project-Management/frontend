export const RESEARCH_DOMAIN_IDS = [
  'ai-ml',
  'systems',
  'networks',
  'databases',
  'security',
  'software-eng',
] as const;

export type ResearchDomainId = (typeof RESEARCH_DOMAIN_IDS)[number];

export interface ResearchDomainOption {
  id: ResearchDomainId;
  label: string;
  acmCategory: string;
  subfields: ResearchDomainSubfield[];
}

export interface ResearchDomainSubfield {
  code: string;
  label: string;
}

export interface ResearchSubfield extends ResearchDomainSubfield {
  scheme: 'acm' | 'arxiv' | 'custom';
  domainId?: ResearchDomainId;
}

export interface ProjectResearchProfile {
  domains: ResearchDomainId[];
  subfields: ResearchSubfield[];
}
