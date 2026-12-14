export type ProjectUpdateStatus =
  | 'on_track'
  | 'at_risk'
  | 'off_track'
  | 'paused'
  | 'completed';

export interface OverviewProjectInfo {
  id: string;
  name: string;
  identifier: string;
  description: string;
  institution: string | null;
  startDate: string | null;
  targetDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OverviewStatusUpdate {
  id: string;
  status: ProjectUpdateStatus;
  message: string;
  createdAt: string;
  author: {
    id: string;
    name: string;
    avatarUrl?: string | null;
    avatar?: string | null;
  };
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

export interface ProjectOverview {
  project: OverviewProjectInfo;
  latestUpdate: OverviewStatusUpdate | null;
  members: OverviewMember[];
  recentPages: OverviewPageItem[];
  recentLibraryItems: OverviewLibraryItem[];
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
