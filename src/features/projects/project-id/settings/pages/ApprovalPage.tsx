'use client';

import { ArrowRight, CircleHelp, ShieldCheck, Trash2 } from 'lucide-react';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { PageContent, PageLayout } from '@/shared/components/layout/PageLayout';
import { PageHeader } from '@/shared/components/layout/PageHeader';
import { Button } from '@/shared/components/ui/button';
import { Switch } from '@/shared/components/ui/switch';
import { StateIcon } from '../components/state/StateIcon';
import { useStateSettings } from '../hooks/use-state-settings';
import { ApprovalService } from '../services/approval.service';
import { resolveStateTitle } from '../types/state.types';
import { useProjectDetails } from '@/features/projects/shell/hooks/use-project';
import { hasProjectPermission, PROJECT_PERMISSION } from '@/features/projects/shell/utils/project-permission.util';

/**
 * Project-level transition approval configuration surface.
 *
 * Approval rules are persisted through the project approval-policy API. State
 * definitions remain the canonical Work Item lifecycle.
 */
export default function ApprovalPage() {
  const { spaceId } = useParams<{ spaceId: string }>();
  const projectId = spaceId;
  const { permissions } = useProjectDetails(spaceId);
  const canManageSettings = hasProjectPermission(
    permissions,
    PROJECT_PERMISSION.PROJECT_MANAGE_SETTINGS,
  );
  const { states, isLoading } = useStateSettings(spaceId);
  const queryClient = useQueryClient();
  const [fromStateId, setFromStateId] = useState('');
  const [toStateId, setToStateId] = useState('');
  const [approverRole, setApproverRole] = useState<'owner' | 'coordinator' | 'reviewer'>('reviewer');
  const rulesQuery = useQuery({
    queryKey: ['project-approval-rules', projectId],
    queryFn: () => ApprovalService.listRules(projectId),
    enabled: Boolean(projectId),
  });
  const rules = rulesQuery.data ?? [];
  const createRuleMutation = useMutation({
    mutationFn: () =>
      ApprovalService.createRule(projectId, {
        fromStateId,
        toStateId,
        approverRole,
        enabled: true,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ['project-approval-rules', projectId] });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['projects'] }),
        queryClient.invalidateQueries({ queryKey: ['project', projectId] }),
      ]);
      setFromStateId('');
      setToStateId('');
      toast.success('Approval rule created', { id: 'project-approval-rule' });
    },
    onError: (error: Error) => {
      toast.error(error.message || 'Failed to create approval rule', { id: 'project-approval-rule' });
    },
  });

  const canCreateRule = Boolean(fromStateId && toStateId && fromStateId !== toStateId);
  const updateRuleMutation = useMutation({
    mutationFn: ({ ruleId, enabled }: { ruleId: string; enabled: boolean }) =>
      ApprovalService.updateRule(projectId, ruleId, { enabled }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['project-approval-rules', projectId] }),
    onError: (error: Error) => toast.error(error.message || 'Failed to update approval rule', { id: 'project-approval-rule' }),
  });
  const deleteRuleMutation = useMutation({
    mutationFn: (ruleId: string) => ApprovalService.deleteRule(projectId, ruleId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['project-approval-rules', projectId] });
      toast.success('Approval rule deleted', { id: 'project-approval-rule' });
    },
    onError: (error: Error) => toast.error(error.message || 'Failed to delete approval rule', { id: 'project-approval-rule' }),
  });

  return (
    <PageLayout>
      <PageHeader
        title="Approvals"
        icon={ShieldCheck}
      />

      <PageContent maxWidth="lg">
        <div className="space-y-6">
          <section className="rounded-md border border-border bg-background p-5">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 rounded-md bg-muted p-2">
                <ShieldCheck className="size-4 text-foreground" strokeWidth={1.7} />
              </div>
              <div className="min-w-0">
                <h2 className="text-14 font-semibold text-foreground">
                  Transition approvals
                </h2>
                <p className="mt-1 max-w-2xl text-13 leading-5 text-muted-foreground">
                  Approval is configured per transition. A Work Item can move directly
                  unless a specific move, such as Started to Completed, requires review.
                </p>
              </div>
            </div>
          </section>

          <section className="rounded-md border border-border bg-background">
            <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-4">
              <div>
                <h2 className="text-14 font-semibold text-foreground">Approval rules</h2>
                <p className="mt-1 text-13 text-muted-foreground">
                  {rulesQuery.isLoading
                    ? 'Loading transition approval rules…'
                    : rules.length === 0
                      ? 'No transition approval rules are configured for this project.'
                      : `${rules.length} transition approval rule${rules.length === 1 ? '' : 's'} configured.`}
                </p>
              </div>
              <span className="rounded-full border border-border px-2 py-1 text-11 font-medium text-muted-foreground">
                {rules.length > 0 ? 'Configured' : 'Not configured'}
              </span>
            </div>

            <div className="px-5 py-5">
              <div className="flex items-start gap-2.5 rounded-md bg-muted/50 p-3.5 text-13 text-muted-foreground">
                <CircleHelp className="mt-0.5 size-4 shrink-0" strokeWidth={1.7} />
                <p className="leading-5">
                  State definitions remain the project lifecycle. This page only adds a
                  review gate to selected transitions; it does not create a new board
                  column or a second Work Item status.
                </p>
              </div>
            </div>

            {rules.length > 0 && (
              <div className="divide-y divide-border border-t border-border">
                {rules.map((rule) => (
                  <div key={rule.id} className="flex items-center gap-3 px-5 py-3">
                    <div className="flex min-w-0 flex-1 items-center gap-2 text-13 text-foreground">
                      <span className="truncate">{rule.fromState.name}</span>
                      <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={1.7} />
                      <span className="truncate">{rule.toState.name}</span>
                    </div>
                    <span className="shrink-0 text-12 text-muted-foreground">
                      {rule.approverRole ?? 'reviewer'}
                    </span>
                    <span className="shrink-0 text-12 text-muted-foreground">
                      {rule.enabled ? 'Enabled' : 'Disabled'}
                    </span>
                    <Switch
                      size="sm"
                      checked={rule.enabled}
                      disabled={!canManageSettings || updateRuleMutation.isPending || deleteRuleMutation.isPending}
                      onCheckedChange={(enabled) => updateRuleMutation.mutate({ ruleId: rule.id, enabled })}
                      aria-label={`Toggle approval for ${rule.fromState.name} to ${rule.toState.name}`}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={!canManageSettings || updateRuleMutation.isPending || deleteRuleMutation.isPending}
                      onClick={() => deleteRuleMutation.mutate(rule.id)}
                      aria-label={`Delete approval rule from ${rule.fromState.name} to ${rule.toState.name}`}
                      className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
                    >
                      <Trash2 className="size-3.5" strokeWidth={1.7} />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-md border border-border bg-background p-5">
            <div>
              <h2 className="text-14 font-semibold text-foreground">Add approval rule</h2>
              <p className="mt-1 text-13 text-muted-foreground">
                Select the exact state transition that must be accepted before it is applied.
              </p>
            </div>
            <div className="mt-4 grid gap-3 md:grid-cols-[1fr_auto_1fr_180px_auto] md:items-end">
              <label className="space-y-1.5">
                <span className="block text-12 font-medium text-muted-foreground">From state</span>
                <select
                  aria-label="Approval rule from state"
                  value={fromStateId}
                  onChange={(event) => setFromStateId(event.target.value)}
                  className="h-9 w-full rounded-md border border-border bg-background px-2.5 text-13 text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="">Select state</option>
                  {states.map((state) => <option key={state.id} value={state.id}>{resolveStateTitle(state)}</option>)}
                </select>
              </label>
              <ArrowRight className="hidden size-4 text-muted-foreground md:block md:mb-2" strokeWidth={1.7} />
              <label className="space-y-1.5">
                <span className="block text-12 font-medium text-muted-foreground">To state</span>
                <select
                  aria-label="Approval rule to state"
                  value={toStateId}
                  onChange={(event) => setToStateId(event.target.value)}
                  className="h-9 w-full rounded-md border border-border bg-background px-2.5 text-13 text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="">Select state</option>
                  {states.map((state) => <option key={state.id} value={state.id}>{resolveStateTitle(state)}</option>)}
                </select>
              </label>
              <label className="space-y-1.5">
                <span className="block text-12 font-medium text-muted-foreground">Approver role</span>
                <select
                  aria-label="Approval rule approver role"
                  value={approverRole}
                  onChange={(event) => setApproverRole(event.target.value as typeof approverRole)}
                  className="h-9 w-full rounded-md border border-border bg-background px-2.5 text-13 text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <option value="reviewer">Reviewer</option>
                  <option value="coordinator">Coordinator</option>
                  <option value="owner">Owner</option>
                </select>
              </label>
              <Button
                type="button"
                size="sm"
                disabled={!canManageSettings || !canCreateRule || createRuleMutation.isPending}
                onClick={() => createRuleMutation.mutate()}
                className="h-9 px-3 text-12 font-medium"
              >
                {createRuleMutation.isPending ? 'Saving…' : 'Add rule'}
              </Button>
            </div>
          </section>

          <section className="rounded-md border border-border bg-background">
            <div className="border-b border-border px-5 py-4">
              <h2 className="text-14 font-semibold text-foreground">Available transitions</h2>
              <p className="mt-1 text-13 text-muted-foreground">
                These transitions come from the project’s current state definitions.
              </p>
            </div>

            <div className="divide-y divide-border">
              {isLoading ? (
                <div className="px-5 py-4 text-13 text-muted-foreground">Loading states…</div>
              ) : states.length < 2 ? (
                <div className="px-5 py-4 text-13 text-muted-foreground">
                  Add at least two states before configuring a transition approval rule.
                </div>
              ) : (
                states.slice(0, -1).map((state, index) => {
                  const nextState = states[index + 1];
                  return (
                    <div key={`${state.id}-${nextState.id}`} className="flex items-center gap-3 px-5 py-3">
                      <div className="flex min-w-0 flex-1 items-center gap-2 text-13 text-foreground">
                        <StateIcon
                          icon={state.icon}
                          group={state.group}
                          color={state.color}
                          className="size-4 shrink-0"
                        />
                        <span className="truncate">{resolveStateTitle(state)}</span>
                        <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" strokeWidth={1.7} />
                        <StateIcon
                          icon={nextState.icon}
                          group={nextState.group}
                          color={nextState.color}
                          className="size-4 shrink-0"
                        />
                        <span className="truncate">{resolveStateTitle(nextState)}</span>
                      </div>
                      <span className="shrink-0 text-12 text-muted-foreground">Direct</span>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      </PageContent>
    </PageLayout>
  );
}
