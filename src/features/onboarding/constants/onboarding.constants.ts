import type {
  AcademicRoleId,
  ArxivCsFieldCode,
  CitationStyleId,
  StartingSubsystemId,
} from '../types/onboarding.types';

export interface AcademicRoleOption {
  readonly id: AcademicRoleId;
  readonly label: string;
  readonly description: string;
}

export interface ArxivCsFieldOption {
  readonly code: ArxivCsFieldCode;
  readonly label: string;
}

export interface CitationStyleOption {
  readonly id: CitationStyleId;
  readonly label: string;
}

export interface StartingSubsystemOption {
  readonly id: StartingSubsystemId;
  readonly label: string;
  readonly description: string;
  readonly href: string;
  readonly isAi?: boolean;
}

export const ACADEMIC_ROLES: readonly AcademicRoleOption[] = [
  {
    id: 'undergraduate_student',
    label: 'Undergraduate Student',
    description: 'Student research and graduation thesis',
  },
  {
    id: 'masters_student',
    label: "Master's Student",
    description: "Master's thesis and graduate research",
  },
  {
    id: 'phd_candidate',
    label: 'PhD Candidate',
    description: 'Doctoral dissertation and publications',
  },
  {
    id: 'lecturer',
    label: 'Lecturer',
    description: 'Supervising research and leading projects',
  },
  {
    id: 'researcher',
    label: 'Researcher',
    description: 'Full-time laboratory and applied research',
  },
  {
    id: 'other',
    label: 'Other',
    description: 'Independent or external contributor',
  },
] as const;

/**
 * Verbatim arXiv Computer Science category taxonomy (arxiv.org/category_taxonomy).
 */
export const ARXIV_CS_FIELDS: readonly ArxivCsFieldOption[] = [
  { code: 'cs.AI', label: 'Artificial Intelligence' },
  { code: 'cs.LG', label: 'Machine Learning' },
  { code: 'cs.CV', label: 'Computer Vision and Pattern Recognition' },
  { code: 'cs.CL', label: 'Computation and Language' },
  { code: 'cs.DB', label: 'Databases' },
  { code: 'cs.IR', label: 'Information Retrieval' },
  { code: 'cs.SE', label: 'Software Engineering' },
  { code: 'cs.CR', label: 'Cryptography and Security' },
  { code: 'cs.NI', label: 'Networking and Internet Architecture' },
  { code: 'cs.DC', label: 'Distributed, Parallel, and Cluster Computing' },
  { code: 'cs.HC', label: 'Human-Computer Interaction' },
  { code: 'cs.DS', label: 'Data Structures and Algorithms' },
  { code: 'cs.GR', label: 'Graphics' },
  { code: 'cs.RO', label: 'Robotics' },
] as const;

export const CITATION_STYLES: readonly CitationStyleOption[] = [
  { id: 'ieee', label: 'IEEE' },
  { id: 'acm', label: 'ACM' },
  { id: 'springer_lncs', label: 'Springer LNCS' },
  { id: 'apa', label: 'APA' },
] as const;

/**
 * 4 Core subsystems ordered along the research lifecycle + 1 cross-cutting AI subsystem.
 */
export const CORE_SUBSYSTEMS: readonly StartingSubsystemOption[] = [
  {
    id: 'library',
    label: 'Library',
    description: 'Collect papers, read PDFs, and manage citations.',
    href: '/library',
  },
  {
    id: 'projects',
    label: 'Projects',
    description: 'Plan milestones, tasks, and team progress.',
    href: '/projects',
  },
  {
    id: 'experiments',
    label: 'Experiments',
    description: 'Track datasets, runs, and reproducible results.',
    href: '/experiments',
  },
  {
    id: 'pages',
    label: 'Pages',
    description: 'Write research notes and LaTeX manuscripts.',
    href: '/pages',
  },
] as const;

export const AI_SUBSYSTEM: StartingSubsystemOption = {
  id: 'ai',
  label: 'AI Assistant',
  description: 'Synthesize papers, answer questions, and refine drafts.',
  href: '/ai',
  isAi: true,
};

export const ALL_SUBSYSTEMS: readonly StartingSubsystemOption[] = [
  ...CORE_SUBSYSTEMS,
  AI_SUBSYSTEM,
];

export const MAX_RESEARCH_FIELDS = 5;
export const MAX_CUSTOM_TOPICS = 5;

export function getRecommendedSubsystemForRole(
  role?: AcademicRoleId,
): StartingSubsystemId {
  if (role === 'lecturer' || role === 'researcher') {
    return 'projects';
  }
  return 'library';
}

export function getSubsystemHref(id: StartingSubsystemId | 'home'): string {
  if (id === 'home') return '/home';
  return ALL_SUBSYSTEMS.find((item) => item.id === id)?.href ?? '/home';
}
