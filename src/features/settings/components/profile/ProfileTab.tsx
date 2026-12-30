'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, Image as ImageIcon, Loader2 } from 'lucide-react';
import { toast } from 'sonner';

import { useAuth } from '@/features/auth/hooks/use-auth';
import { authKeys } from '@/features/auth/constants/auth.keys';
import { useUpload } from '@/shared/hooks/use-upload';
import { Avatar, AvatarFallback, AvatarImage } from '@/shared/components/ui/avatar';
import { Button } from '@/shared/components/ui/button';
import { CoverModal } from '@/shared/components/ui/cover-modal';
import { Input } from '@/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { cn, getErrorMessage } from '@/shared/lib/utils';
import {
  ACADEMIC_ROLES,
  ARXIV_CS_FIELDS,
  CITATION_STYLES,
  MAX_RESEARCH_FIELDS,
} from '@/features/onboarding/constants/onboarding.constants';
import { saveOnboardingSetup } from '@/features/onboarding/services/onboarding.service';
import type {
  AcademicRoleId,
  ArxivCsFieldCode,
  CitationStyleId,
  OnboardingPreferences,
} from '@/features/onboarding/types/onboarding.types';
import { useUserCover } from '../../hooks/use-user-cover';
import { deactivateAccount, getUserSettings, updateProfile } from '../../services/profile.service';

interface ProfileFormProps {
  initialName: string;
  initialEmail: string;
  initialAvatar: string;
  initialOnboarding?: OnboardingPreferences;
}

function UnifiedProfileForm({
  initialName,
  initialEmail,
  initialAvatar,
  initialOnboarding,
}: ProfileFormProps) {
  const queryClient = useQueryClient();
  const { uploadFile, isUploading } = useUpload();
  const { cover, setCover } = useUserCover();
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (cover && cover.startsWith('blob:')) {
        URL.revokeObjectURL(cover);
      }
    };
  }, [cover]);

  const handleSelectCover = (coverUrl: string) => {
    setCover(coverUrl);
    toast.success('Background updated');
  };

  const handleUploadCustomCover = async (file: File) => {
    let url: string | undefined;
    try {
      url = await uploadFile(file, { prefix: 'user/covers' });
    } catch (_err) {
      // Fallback to local object URL when remote cover upload fails
      setCover(URL.createObjectURL(file));
      return;
    }
    setCover(url);
    toast.success('Background uploaded');
  };

  const [fullName, setFullName] = useState(initialName);
  const [avatar, setAvatar] = useState(initialAvatar);
  const [role, setRole] = useState<AcademicRoleId | undefined>(
    initialOnboarding?.role,
  );
  const [customRole, setCustomRole] = useState(
    initialOnboarding?.customRole ?? '',
  );
  const [institution, setInstitution] = useState('');
  const [researchFields, setResearchFields] = useState<ArxivCsFieldCode[]>(
    initialOnboarding?.researchFields ?? [],
  );
  const [citationStyle, setCitationStyle] = useState<CitationStyleId>(
    initialOnboarding?.citationStyle ?? 'ieee',
  );

  const initials = (fullName || initialEmail || 'U').substring(0, 2).toUpperCase();

  const toggleField = (code: ArxivCsFieldCode) => {
    setResearchFields((prev) => {
      if (prev.includes(code)) return prev.filter((item) => item !== code);
      if (prev.length >= MAX_RESEARCH_FIELDS) return prev;
      return [...prev, code];
    });
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const trimmedName = fullName.trim() || initialName;
      const trimmedInstitution = institution.trim();
      await Promise.all([
        updateProfile({
          name: trimmedName,
          avatar: avatar || null,
          ...(trimmedInstitution ? { institution: trimmedInstitution } : {}),
        }),
        saveOnboardingSetup({
          role,
          customRole,
          researchFields,
          citationStyle,
          startingSubsystem: initialOnboarding?.startingSubsystem ?? 'home',
        }),
      ]);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: authKeys.session() });
      void queryClient.invalidateQueries({ queryKey: ['user-settings'] });
      toast.success('Profile updated');
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err) || 'Failed to update profile');
    },
  });

  const handleAvatarUpload = async (file: File) => {
    let finalUrl: string | undefined;
    try {
      finalUrl = await uploadFile(file, { prefix: 'user/avatars' });
    } catch (err: unknown) {
      toast.error(getErrorMessage(err) || 'Failed to upload avatar');
      return;
    }

    setAvatar(finalUrl);
    try {
      await updateProfile({
        name: fullName.trim() || initialName,
        avatar: finalUrl,
      });
      void queryClient.invalidateQueries({ queryKey: authKeys.session() });
      toast.success('Profile photo updated');
    } catch (err: unknown) {
      toast.error(getErrorMessage(err) || 'Failed to save profile photo');
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      toast.error('Full name is required');
      return;
    }
    saveMutation.mutate();
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* ── 1. Visual Cover Banner & Identity ── */}
      <div className="relative w-full rounded-lg border border-border overflow-hidden bg-muted h-40 sm:h-44 flex flex-col justify-end p-4 sm:p-5">
        {cover ? (
          <img
            src={cover}
            alt="Profile Cover"
            className="absolute inset-0 size-full object-cover"
          />
        ) : (
          <div className="absolute inset-0 bg-muted" />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/25 to-transparent pointer-events-none" />

        <div className="relative z-10 flex items-end justify-between gap-4 flex-wrap sm:flex-nowrap">
          <div className="flex items-center gap-3.5 min-w-0">
            <Button variant="ghost"
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={isUploading || saveMutation.isPending}
              aria-label="Upload profile picture"
              className="h-auto px-0 py-0 gap-0 text-[length:inherit] font-normal whitespace-normal text-inherit hover:bg-transparent has-[>svg]:px-0 group relative rounded-full shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <Avatar className="size-16 rounded-full border-2 border-background bg-muted text-lg font-semibold">
                {avatar ? (
                  <AvatarImage
                    src={avatar}
                    alt={fullName}
                    referrerPolicy="no-referrer"
                  />
                ) : null}
                <AvatarFallback>{initials}</AvatarFallback>
              </Avatar>
              <span className="absolute inset-0 flex items-center justify-center rounded-full bg-black/50 text-white opacity-0 group-hover:opacity-100 transition-opacity">
                <Camera className="size-4" />
              </span>
            </Button>

            <div className="min-w-0 text-white">
              <div className="text-base font-semibold truncate drop-shadow-xs">
                {fullName || initialName}
              </div>
              <div className="text-12 text-white/80 truncate">
                {initialEmail}
              </div>
            </div>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) void handleAvatarUpload(file);
              e.target.value = '';
            }}
          />

          <CoverModal
            currentCover={cover}
            onSelectCover={handleSelectCover}
            onUploadCustomCover={handleUploadCustomCover}
          >
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="h-7 px-2.5 text-12 bg-background/85 hover:bg-background text-foreground backdrop-blur-xs border border-border/60 cursor-pointer shrink-0"
            >
              <ImageIcon className="size-3.5 shrink-0" />
              Change cover
            </Button>
          </CoverModal>
        </div>
      </div>

      {/* ── 2. Account & Research Fields (Unified) ── */}
      <div className="space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="profile-full-name"
              className="text-12 font-medium text-foreground"
            >
              Full name <span className="text-destructive">*</span>
            </label>
            <Input
              id="profile-full-name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Your full name"
              maxLength={100}
              className="h-8 text-13"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="profile-email-address"
              className="text-12 font-medium text-foreground"
            >
              Email
            </label>
            <Input
              id="profile-email-address"
              value={initialEmail}
              disabled
              className="h-8 text-13 bg-muted/60 text-muted-foreground cursor-not-allowed select-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor="profile-institution"
              className="text-12 font-medium text-foreground"
            >
              Institution or Laboratory
            </label>
            <Input
              id="profile-institution"
              value={institution}
              onChange={(e) => setInstitution(e.target.value)}
              placeholder="University, faculty, or lab name"
              maxLength={150}
              className="h-8 text-13"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="profile-academic-role"
              className="text-12 font-medium text-foreground"
            >
              Academic role
            </label>
            <Select
              value={role ?? ''}
              onValueChange={(val) => setRole(val as AcademicRoleId)}
            >
              <SelectTrigger id="profile-academic-role" size="sm" className="h-8 w-fit min-w-44 text-13">
                <SelectValue placeholder="Select role" />
              </SelectTrigger>
              <SelectContent>
                {ACADEMIC_ROLES.map((opt) => (
                  <SelectItem key={opt.id} value={opt.id}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {role === 'other' && (
              <Input
                value={customRole}
                onChange={(e) => setCustomRole(e.target.value)}
                placeholder="Enter your role"
                maxLength={80}
                className="h-8 text-13 mt-1.5"
              />
            )}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-12 font-medium text-foreground">
              Research areas
            </span>
            <span className="text-11 text-muted-foreground tabular-nums">
              {researchFields.length} / {MAX_RESEARCH_FIELDS}
            </span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ARXIV_CS_FIELDS.map((field) => {
              const isSelected = researchFields.includes(field.code);
              const isDisabled =
                !isSelected && researchFields.length >= MAX_RESEARCH_FIELDS;
              return (
                <Button variant="ghost"
                  key={field.code}
                  type="button"
                  disabled={isDisabled}
                  onClick={() => toggleField(field.code)}
                  aria-pressed={isSelected}
                  className={cn(
                    'h-auto gap-0 whitespace-normal',
                    'inline-flex items-center rounded-md border px-2.5 py-1 text-12 font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-45 disabled:cursor-not-allowed',
                    isSelected
                      ? 'border-transparent bg-primary/10 text-primary'
                      : 'border-border bg-card text-foreground hover:bg-muted/60',
                  )}
                >
                  <span>{field.label}</span>
                </Button>
              );
            })}
          </div>
        </div>

        <div className="space-y-2">
          <span className="text-12 font-medium text-foreground">
            Preferred citation style
          </span>
          <div className="flex flex-wrap gap-2">
            {CITATION_STYLES.map((style) => {
              const isSelected = citationStyle === style.id;
              return (
                <Button variant="ghost"
                  key={style.id}
                  type="button"
                  onClick={() => setCitationStyle(style.id)}
                  aria-pressed={isSelected}
                  className={cn(
                    'py-0 gap-0 whitespace-normal',
                    'h-8 rounded-md border px-3 text-12 font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
                    isSelected
                      ? 'border-transparent bg-primary/10 text-primary'
                      : 'border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted/60',
                  )}
                >
                  {style.label}
                </Button>
              );
            })}
          </div>
        </div>
      </div>

      {/* ── 4. Save Action ── */}
      <div className="flex items-center">
        <Button
          type="submit"
          size="sm"
          disabled={saveMutation.isPending}
          className="h-8 px-4 text-13 font-medium cursor-pointer shadow-none"
        >
          {saveMutation.isPending ? (
            <>
              <Loader2 className="size-3.5 animate-spin shrink-0" />
              Saving...
            </>
          ) : (
            'Save changes'
          )}
        </Button>
      </div>
    </form>
  );
}

export function ProfileTab() {
  const hasMounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const { user, isLoading: isAuthLoading, logout } = useAuth();
  const { data: settingsData, isLoading: isSettingsLoading } = useQuery({
    queryKey: ['user-settings'],
    queryFn: getUserSettings,
    staleTime: 60_000,
  });

  if (!hasMounted || isAuthLoading || !user) return null;

  const onboarding = settingsData?.settings?.preferences?.onboarding;

  return (
    <div className="w-full max-w-3xl mx-auto p-4 sm:p-6 md:p-8 space-y-6">
      {isSettingsLoading ? (
        <div className="flex items-center gap-2 py-8 text-12 text-muted-foreground">
          <Loader2 className="size-4 animate-spin shrink-0" />
          Loading profile...
        </div>
      ) : (
        <UnifiedProfileForm
          key={`${user.id}-${onboarding?.completedAt ?? 'initial'}`}
          initialName={user.name || ''}
          initialEmail={user.email}
          initialAvatar={user.avatar || ''}
          initialOnboarding={onboarding}
        />
      )}

      {/* ── Account Deactivation ── */}
      <div className="rounded-lg border border-border bg-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-0.5">
          <h3 className="text-13 font-medium text-foreground">
            Deactivate account
          </h3>
          <p className="text-12 text-muted-foreground">
            Permanently deactivate your account and revoke access to all projects.
          </p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={async () => {
            if (!window.confirm('Are you sure you want to permanently deactivate your account?')) {
              return;
            }
            try {
              await deactivateAccount();
              toast.success('Account deactivated');
              logout?.();
            } catch (err: unknown) {
              toast.error(getErrorMessage(err) || 'Failed to deactivate account');
            }
          }}
          className="h-8 px-3 text-12 font-medium text-destructive border-destructive/30 hover:bg-destructive/10 hover:text-destructive shrink-0 self-start sm:self-center cursor-pointer"
        >
          Deactivate account
        </Button>
      </div>
    </div>
  );
}

export default ProfileTab;
