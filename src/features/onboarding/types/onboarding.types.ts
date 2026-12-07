export type AcademicRoleId =
  | 'undergraduate_student'
  | 'masters_student'
  | 'phd_candidate'
  | 'lecturer'
  | 'researcher'
  | 'other';

export type ArxivCsFieldCode =
  | 'cs.AI'
  | 'cs.LG'
  | 'cs.CV'
  | 'cs.CL'
  | 'cs.DB'
  | 'cs.IR'
  | 'cs.SE'
  | 'cs.CR'
  | 'cs.NI'
  | 'cs.DC'
  | 'cs.HC'
  | 'cs.DS'
  | 'cs.GR'
  | 'cs.RO';

export type CitationStyleId = 'ieee' | 'acm' | 'springer_lncs' | 'apa' | 'tcvn';

export type StartingSubsystemId = 'library' | 'projects' | 'experiments' | 'pages';

export interface OnboardingPreferences {
  completed: boolean;
  completedAt?: string;
  skipped?: boolean;
  tourPending?: boolean;
  tourCompleted?: boolean;
  tourCompletedAt?: string;
  role?: AcademicRoleId;
  customRole?: string;
  researchFields?: ArxivCsFieldCode[];
  citationStyle?: CitationStyleId;
  startingSubsystem?: StartingSubsystemId | 'home';
}

export interface SaveOnboardingPayload {
  role?: AcademicRoleId;
  customRole?: string;
  institution?: string;
  researchFields: ArxivCsFieldCode[];
  citationStyle: CitationStyleId;
  startingSubsystem: StartingSubsystemId | 'home';
  triggerTour?: boolean;
}
