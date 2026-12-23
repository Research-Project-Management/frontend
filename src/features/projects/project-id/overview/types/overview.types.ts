export interface OverviewProjectInfo {
  id: string;
  name: string;
  identifier: string;
  description: string;
  institution: string | null;
  state: {
    name: string;
    group: string;
    color: string;
  } | null;
  startDate: string | null;
  targetDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OverviewMember {
  userId: string;
  name: string;
  avatarUrl: string | null;
  role: string;
}

export interface OverviewPageItem {
  id: string;
  title: string;
  status: string;
  updatedAt: string;
}

export interface OverviewLibraryItem {
  id: string;
  title: string;
  year: number | null;
  firstAuthor: string | null;
  createdAt: string;
}

export interface OverviewWorkSummary {
  total: number;
  completed: number;
  overdue: number;
}

export interface OverviewMilestoneSummary {
  total: number;
  active: number;
  completed: number;
  overdue: number;
}

export interface OverviewMilestoneFocus {
  id: string;
  name: string;
  targetDate: string | null;
  status: string;
  totalWorkItems: number;
  completedWorkItems: number;
}

export interface OverviewProjectUpdate {
  id: string;
  message: string;
  createdAt: string;
  author: {
    name: string;
    avatarUrl: string | null;
  };
}

export interface OverviewExperimentSummary {
  total: number;
  runs: number;
  completedRuns: number;
  failedRuns: number;
}

export interface ProjectOverview {
  project: OverviewProjectInfo;
  members: OverviewMember[];
  recentPages: OverviewPageItem[];
  recentLibraryItems: OverviewLibraryItem[];
  workItems: OverviewWorkSummary;
  milestones: OverviewMilestoneSummary;
  milestoneFocus: OverviewMilestoneFocus[];
  latestProjectUpdate: OverviewProjectUpdate | null;
  experiments: OverviewExperimentSummary;
  library?: { total: number };
  pages?: { total: number };
}

export type ProjectOverviewData = ProjectOverview;

export interface ProjectActivityEvent {
  id: string;
  entityType: string;
  entityId: string;
  verb: string;
  field: string | null;
  oldValue: string | null;
  newValue: string | null;
  createdAt: string;
  actor: {
    id: string;
    name?: string | null;
    avatar?: string | null;
    profile?: { name?: string | null; avatar?: string | null } | null;
  };
}

export interface ProjectActivityFeedResponse {
  items: ProjectActivityEvent[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}
