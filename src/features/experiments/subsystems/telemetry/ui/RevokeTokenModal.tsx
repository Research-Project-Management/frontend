'use client';

import React from 'react';
import { Trash2 } from 'lucide-react';
import { ConfirmDeleteDialog } from '@/shared/components/ui/confirm-delete-dialog';
import { useTokensCoordinator } from '../core/token.coordinator';

interface RevokeTokenModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  spaceId: string | null;
  payload: { tokenId: string; tokenName: string } | null;
}

export function RevokeTokenModal({
  open,
  onOpenChange,
  spaceId,
  payload,
}: RevokeTokenModalProps) {
  const { revokeToken, isRevoking } = useTokensCoordinator(spaceId);

  if (!payload) return null;

  return (
    <ConfirmDeleteDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Revoke token"
      description="Scripts using this token will immediately lose ingestion access."
      itemName={payload.tokenName}
      confirmLabel="Revoke token"
      loadingLabel="Processing..."
      isLoading={isRevoking}
      icon={<Trash2 className="size-4 shrink-0" strokeWidth={1.5} />}
      onConfirm={async () => {
        await revokeToken(payload.tokenId);
        onOpenChange(false);
      }}
    />
  );
}
