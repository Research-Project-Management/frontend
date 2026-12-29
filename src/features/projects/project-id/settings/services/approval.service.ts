import { contractDeletePath, contractGetPath, contractPostPath, contractPutPath } from '@/shared/lib/contract-api';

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
    const response = await contractGetPath<'/api/v1/spaces/{spaceId}/approval-rules', { rules?: TransitionApprovalRule[] }>(
      '/api/v1/spaces/{spaceId}/approval-rules', { spaceId },
    );
    return response.rules ?? [];
  },
  createRule: async (spaceId: string, input: CreateTransitionApprovalRuleInput) =>
    contractPostPath<'/api/v1/spaces/{spaceId}/approval-rules', TransitionApprovalRule>(
      '/api/v1/spaces/{spaceId}/approval-rules', { spaceId }, input as never,
    ),
  updateRule: async (
    spaceId: string,
    ruleId: string,
    input: Partial<Pick<TransitionApprovalRule, 'approverRole' | 'enabled'>>,
  ) => contractPutPath<'/api/v1/spaces/{spaceId}/approval-rules/{ruleId}', TransitionApprovalRule>(
    '/api/v1/spaces/{spaceId}/approval-rules/{ruleId}', { spaceId, ruleId }, input as never,
  ),
  deleteRule: async (spaceId: string, ruleId: string) =>
    contractDeletePath<'/api/v1/spaces/{spaceId}/approval-rules/{ruleId}', { message?: string }>(
      '/api/v1/spaces/{spaceId}/approval-rules/{ruleId}', { spaceId, ruleId },
    ),
  listRequests: async (
    spaceId: string,
    status: WorkItemApprovalRequest['status'] | 'decided' = 'pending',
  ): Promise<WorkItemApprovalRequest[]> => {
    const response = await contractGetPath<'/api/v1/spaces/{spaceId}/approval-requests', { requests?: WorkItemApprovalRequest[] }>(
      '/api/v1/spaces/{spaceId}/approval-requests', { spaceId }, { params: { status } },
    );
    return response.requests ?? [];
  },
  decideRequest: async (
    spaceId: string,
    requestId: string,
    status: 'approved' | 'changes_requested' | 'rejected',
    decisionNote?: string,
  ) => contractPostPath<'/api/v1/spaces/{spaceId}/approval-requests/{requestId}/decision', { request: WorkItemApprovalRequest }>(
    '/api/v1/spaces/{spaceId}/approval-requests/{requestId}/decision', { spaceId, requestId },
    { status, decisionNote } as never,
  ),
};
