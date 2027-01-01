export type StateGroup =
  | 'backlog'
  | 'unstarted'
  | 'started'
  | 'completed'
  | 'cancelled';

export type WorkItemPriorityValue =
  | 'urgent'
  | 'high'
  | 'medium'
  | 'low'
  | 'none';

export type MilestoneHealthStatus =
  | 'on_track'
  | 'at_risk'
  | 'overdue'
  | 'completed';

export type ThroughputRange = '14d' | '30d' | '90d';
export type ThroughputGranularity = 'day' | 'week';

export interface ProjectHealthMetrics {
  totalItems: number;
  completedItems: number;
  inProgressItems: number;
  unassignedItems: number;
  overdueItems: number;
  blockedItems: number;
  stalledItems: number;
  completionRate: number;
}

export interface ResearchAssetsMetrics {
  pagesCount: number;
  openReviewComments: number;
  libraryItemsCount: number;
  annotationsCount: number;
  experimentRunsCount?: number;
  verifiedCapsulesCount?: number;
}

export interface AttentionWorkItem {
  id: string;
  identifier: string | null;
  title: string;
  reason: 'overdue' | 'blocked';
  dueDate: string | null;
  daysOverdue: number | null;
  assigneeName: string | null;
}

export interface MilestoneReadinessItem {
  id: string;
  title: string;
  targetDate: string | null;
  daysRemaining: number | null;
  totalItems: number;
  completedItems: number;
  overdueItems: number;
  completionRate: number;
  healthStatus: MilestoneHealthStatus;
}

export interface ProjectAnalyticsSummary {
  projectId: string;
  projectName: string;
  memberCount: number;
  generatedAt: string;
  health: ProjectHealthMetrics;
  assets: ResearchAssetsMetrics;
  milestones: MilestoneReadinessItem[];
  attentionItems: AttentionWorkItem[];
}

export interface ThroughputPoint {
  bucket: string;
  created: number;
  completed: number;
}

export interface ProjectThroughputSeries {
  projectId: string;
  range: ThroughputRange;
  granularity: ThroughputGranularity;
  from: string;
  to: string;
  totals: {
    created: number;
    completed: number;
    netDelta: number;
  };
  points: ThroughputPoint[];
}

export interface MemberWorkloadItem {
  userId: string;
  name: string;
  avatarUrl: string | null;
  total: number;
  backlog?: number;
  unstarted?: number;
  inProgress: number;
  completed: number;
  cancelled?: number;
  overdue: number;
  pagesCount: number;
  libraryNotesCount: number;
  experimentRunsCount?: number;
  fractionalCompleted: number;
  highPriorityCompleted: number;
  libraryItemsCount: number;
  peerReviewCommentsCount: number;
}

export interface StateGroupCountItem {
  group: StateGroup;
  count: number;
  percentage: number;
}

export interface PriorityCountItem {
  priority: WorkItemPriorityValue;
  count: number;
}

export interface LabelBreakdownItem {
  labelId: string;
  name: string;
  color: string;
  total: number;
  completed: number;
}

export interface ProjectAnalyticsBreakdown {
  projectId: string;
  milestoneId: string | null;
  byMember: MemberWorkloadItem[];
  byStateGroup: StateGroupCountItem[];
  byPriority: PriorityCountItem[];
  byLabel: LabelBreakdownItem[];
  byMilestoneMember: MilestoneMemberCrossTabRow[];
}

export interface MilestoneMemberStats {
  userId: string;
  name: string;
  total: number;
  completed: number;
  fractionalCompleted: number;
  inProgress: number;
  overdue: number;
}

export interface MilestoneMemberCrossTabRow {
  milestoneId: string;
  milestoneName: string;
  total: number;
  completed: number;
  completionRate: number;
  members: MilestoneMemberStats[];
}

export interface WeeklyProgressReport {
  projectId: string;
  projectName: string;
  rangeDays: number;
  from: string;
  to: string;
  generatedAt: string;
  markdown: string;
}
