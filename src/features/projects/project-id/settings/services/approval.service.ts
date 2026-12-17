import { apiDelete, apiGet, apiPost, apiPut } from '@/shared/lib/api';

export interface TransitionApprovalRule {
  id: string;
  fromStateId: string;
  toStateId: string;
  approverRole: 'owner' | 'coordinator' | 'reviewer' | null;
  enabled: boolean;
  fromState: { id: string; name: string; group: string; color: string };
  toState: { id: string; name: string; group: string; color: string };
}

export interface CreateTransitionApprovalRuleInput {
  fromStateId: string;
  toStateId: string;
  approverRole: 'owner' | 'coordinator' | 'reviewer';
  enabled: boolean;
}

export interface WorkItemApprovalRequest {
  id: string;
  status: 'pending' | 'approved' | 'changes_requested' | 'rejected';
  decisionNote?: string | null;
  createdAt: string;
  requestedById: string;
  requestedBy?: { email: string | null; profile: { name: string } | null } | null;
  workItem: { id: string; identifier?: string | null; title: string; stateId: string };
  fromState: { id: string; name: string };
  toState: { id: string; name: string };
  rule: { id: string; approverRole: string | null };
}

export const ApprovalService = {
  listRules: async (spaceId: string): Promise<TransitionApprovalRule[]> => {
    const response = await apiGet<{ rules?: TransitionApprovalRule[] }>(
      `/api/v1/spaces/${spaceId}/approval-rules`,
    );
    return response.rules ?? [];
  },
  createRule: async (spaceId: string, input: CreateTransitionApprovalRuleInput) =>
    apiPost<TransitionApprovalRule>(`/api/v1/spaces/${spaceId}/approval-rules`, input),
  updateRule: async (
    spaceId: string,
    ruleId: string,
    input: Partial<Pick<TransitionApprovalRule, 'approverRole' | 'enabled'>>,
  ) => apiPut<TransitionApprovalRule>(`/api/v1/spaces/${spaceId}/approval-rules/${ruleId}`, input),
  deleteRule: async (spaceId: string, ruleId: string) =>
    apiDelete<{ message?: string }>(`/api/v1/spaces/${spaceId}/approval-rules/${ruleId}`),
  listRequests: async (
    spaceId: string,
    status: WorkItemApprovalRequest['status'] | 'decided' = 'pending',
  ): Promise<WorkItemApprovalRequest[]> => {
    const response = await apiGet<{ requests?: WorkItemApprovalRequest[] }>(
      `/api/v1/spaces/${spaceId}/approval-requests?status=${status}`,
    );
    return response.requests ?? [];
  },
  decideRequest: async (
    spaceId: string,
    requestId: string,
    status: 'approved' | 'changes_requested' | 'rejected',
    decisionNote?: string,
  ) => apiPost<{ request: WorkItemApprovalRequest }>(
    `/api/v1/spaces/${spaceId}/approval-requests/${requestId}/decision`,
    { status, decisionNote },
  ),
};
