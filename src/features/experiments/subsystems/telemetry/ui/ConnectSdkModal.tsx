'use client';

import { useMemo, useState } from 'react';
import { Check, Copy, KeyRound, Loader2 } from 'lucide-react';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import { Input } from '@/shared/components/ui/input';
import { Label } from '@/shared/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { useExperimentsUIStore } from '../../../core/store/ui.store';
import type { ExperimentItem } from '../../../types/group.types';
import { useTokensCoordinator } from '../core/token.coordinator';

interface ConnectSdkModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaceId: string | null;
  groups: ExperimentItem[];
  defaultGroupId?: string;
}

export function ConnectSdkModal({
  open,
  onOpenChange,
  spaceId,
  groups,
  defaultGroupId,
}: ConnectSdkModalProps) {
  const setActiveView = useExperimentsUIStore((s) => s.setActiveView);
  const setSelectedGroupId = useExperimentsUIStore((s) => s.setSelectedGroupId);
  const setSdkGuideOpen = useExperimentsUIStore((s) => s.setSdkGuideOpen);
  const {
    visibleTokens,
    isLoading,
    isIssuing,
    issueToken,
    copyWithToast,
  } = useTokensCoordinator(spaceId);
  const [groupId, setGroupId] = useState(defaultGroupId ?? '');
  const [tokenId, setTokenId] = useState('');
  const [tokenLabel, setTokenLabel] = useState('');
  const [secret, setSecret] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedGroup = useMemo(
    () => groups.find((group) => group.id === groupId),
    [groupId, groups],
  );

  const canContinue = Boolean(groupId && tokenId && (!secret || copied));

  const handleIssueToken = async () => {
    const label = tokenLabel.trim();
    if (!label) {
      setError('Enter a label for the SDK token.');
      return;
    }
    setError(null);
    try {
      const issued = await issueToken(label);
      setSecret(issued.token);
      setTokenId(issued.id);
    } catch {
      setError('Unable to issue the SDK token.');
    }
  };

  const handleContinue = () => {
    if (!selectedGroup || !canContinue) {
      setError('Choose an Experiment group and an SDK token first.');
      return;
    }
    setSelectedGroupId(selectedGroup.id);
    setActiveView('tokens');
    setSdkGuideOpen(true);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px] gap-0 overflow-hidden rounded-md border border-border bg-background p-0 shadow-raised-200">
        <DialogHeader className="px-5 pb-3 pt-4 text-left">
          <DialogTitle className="text-14 font-semibold tracking-tight">Connect SDK</DialogTitle>
          <DialogDescription className="text-12 text-muted-foreground">
            Choose where SDK-created runs will appear and which token will authenticate them.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 px-5 py-3">
          <div className="space-y-1.5">
            <Label className="text-12 font-medium text-foreground">Experiment group</Label>
            <Select value={groupId} onValueChange={(value) => { setGroupId(value); setError(null); }}>
              <SelectTrigger className="h-8 w-full text-12">
                <SelectValue placeholder="Select an Experiment group" />
              </SelectTrigger>
              <SelectContent className="w-[var(--radix-select-trigger-width)]">
                {groups.map((group) => (
                  <SelectItem key={group.id} value={group.id} className="text-12">
                    {group.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-11 text-muted-foreground">
              Runs created by this SDK setup will be recorded in the selected group.
            </p>
          </div>

          <div className="space-y-1.5">
            <Label className="text-12 font-medium text-foreground">SDK token</Label>
            <Select value={tokenId} onValueChange={(value) => { setTokenId(value); setSecret(null); setError(null); }} disabled={isLoading}>
              <SelectTrigger className="h-8 w-full text-12">
                <KeyRound className="size-3.5 shrink-0 text-muted-foreground" />
                <SelectValue placeholder={isLoading ? 'Loading tokens...' : 'Select an SDK token'} />
              </SelectTrigger>
              <SelectContent className="w-[var(--radix-select-trigger-width)]">
                {visibleTokens.map((token) => (
                  <SelectItem key={token.id} value={token.id} className="text-12">
                    {token.name} · {token.prefix}…
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="rounded-md border border-border bg-muted/30 p-3">
            <Label htmlFor="connect-sdk-token-label" className="text-12 font-medium text-foreground">
              Or issue a new token
            </Label>
            <div className="mt-2 flex items-center gap-2">
              <Input
                id="connect-sdk-token-label"
                value={tokenLabel}
                onChange={(event) => setTokenLabel(event.target.value)}
                placeholder="Token label"
                className="h-8 text-12"
                disabled={Boolean(secret) || isIssuing}
              />
              <Button type="button" size="sm" variant="outline" onClick={() => void handleIssueToken()} disabled={Boolean(secret) || isIssuing} className="h-8 shrink-0 text-12">
                {isIssuing && <Loader2 className="size-3.5 animate-spin" />}
                {isIssuing ? 'Issuing...' : 'Issue token'}
              </Button>
            </div>
          </div>

          {secret && (
            <div className="space-y-1.5">
              <Label className="text-12 font-medium text-foreground">New token</Label>
              <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-1.5 font-mono text-11">
                <span className="min-w-0 flex-1 truncate select-all">{secret}</span>
                <Button type="button" size="xs" variant="outline" onClick={() => void copyWithToast(secret, 'Copied SDK token').then((ok) => setCopied(ok))} className="shrink-0 text-11">
                  {copied ? <Check className="size-3" /> : <Copy className="size-3" />}
                  {copied ? 'Copied' : 'Copy'}
                </Button>
              </div>
              <p className="text-11 text-warning">Copy this token now. It will not be shown again.</p>
            </div>
          )}

          {error && <p role="alert" className="text-12 text-destructive">{error}</p>}
        </div>

        <DialogFooter className="flex-row items-center justify-end gap-2 px-5 pb-4 pt-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} className="h-8 text-12">Cancel</Button>
          <Button type="button" onClick={handleContinue} disabled={!canContinue} className="h-8 text-12">Continue to SDK Guide</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
