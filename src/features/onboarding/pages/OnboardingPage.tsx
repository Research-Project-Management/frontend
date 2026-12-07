'use client';

import { useEffect, useState, type ComponentType } from 'react';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  BookMarked,
  BookOpen,
  Check,
  FileText,
  FlaskConical,
  FolderKanban,
  GraduationCap,
  Library,
  Loader2,
  Microscope,
  UserRound,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';

import { useAuth } from '@/features/auth/hooks/use-auth';
import { authKeys } from '@/features/auth/constants/auth.keys';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { cn, getErrorMessage } from '@/shared/lib/utils';

import {
  ACADEMIC_ROLES,
  ARXIV_CS_FIELDS,
  CITATION_STYLES,
  CORE_SUBSYSTEMS,
  MAX_RESEARCH_FIELDS,
  getRecommendedSubsystemForRole,
  getSubsystemHref,
} from '../constants/onboarding.constants';
import {
  saveOnboardingSetup,
  skipOnboardingSetup,
} from '../services/onboarding.service';
import {
  USER_SETTINGS_QUERY_KEY,
  useOnboardingPreferences,
} from '../hooks/use-onboarding-preferences';
import { markProductTourPending } from '../tour/use-product-tour';
import type {
  AcademicRoleId,
  ArxivCsFieldCode,
  CitationStyleId,
  StartingSubsystemId,
} from '../types/onboarding.types';

const ROLE_ICON_MAP: Record<AcademicRoleId, ComponentType<{ className?: string }>> = {
  undergraduate_student: GraduationCap,
  masters_student: BookOpen,
  phd_candidate: BookMarked,
  lecturer: Users,
  researcher: Microscope,
  other: UserRound,
};

const SUBSYSTEM_ICON_MAP: Record<
  StartingSubsystemId,
  ComponentType<{ className?: string }>
> = {
  library: Library,
  projects: FolderKanban,
  experiments: FlaskConical,
  pages: FileText,
};

type StepNumber = 1 | 2 | 3;

const ONBOARDING_DRAFT_KEY = 'flux_onboarding_draft';

interface OnboardingDraft {
  step: StepNumber;
  role?: AcademicRoleId;
  customRole: string;
  institution: string;
  researchFields: ArxivCsFieldCode[];
  citationStyle: CitationStyleId;
  selectedSubsystem: StartingSubsystemId;
  hasPickedSubsystem: boolean;
}

function isPlainRecord(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

function loadOnboardingDraft(): Partial<OnboardingDraft> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = sessionStorage.getItem(ONBOARDING_DRAFT_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainRecord(parsed)) return {};
    const step = parsed.step === 1 || parsed.step === 2 || parsed.step === 3 ? parsed.step : undefined;
    const role = ACADEMIC_ROLES.find((r) => r.id === parsed.role)?.id;
    const citationStyle = CITATION_STYLES.find((c) => c.id === parsed.citationStyle)?.id;
    const selectedSubsystem = CORE_SUBSYSTEMS.find((s) => s.id === parsed.selectedSubsystem)?.id;
    const researchFields = Array.isArray(parsed.researchFields)
      ? parsed.researchFields.filter((f): f is ArxivCsFieldCode => ARXIV_CS_FIELDS.some((opt) => opt.code === f))
      : undefined;
    return {
      ...(step ? { step } : {}), ...(role ? { role } : {}),
      ...(typeof parsed.customRole === 'string' ? { customRole: parsed.customRole } : {}),
      ...(typeof parsed.institution === 'string' ? { institution: parsed.institution } : {}),
      ...(researchFields ? { researchFields } : {}), ...(citationStyle ? { citationStyle } : {}),
      ...(selectedSubsystem ? { selectedSubsystem } : {}),
      ...(typeof parsed.hasPickedSubsystem === 'boolean' ? { hasPickedSubsystem: parsed.hasPickedSubsystem } : {}),
    };
  } catch (_err) {
    // Ignore malformed or unavailable sessionStorage draft
    return {};
  }
}

function clearOnboardingDraft() {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(ONBOARDING_DRAFT_KEY);
  } catch (_err) {
    // Ignore storage cleanup errors
  }
}

export default function OnboardingPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { user, isLoading: isAuthLoading } = useAuth();
  const { isLoading: isSettingsLoading, isOnboardingCompleted } =
    useOnboardingPreferences(Boolean(user));

  const [initialDraft] = useState<Partial<OnboardingDraft>>(() => loadOnboardingDraft());
  const [step, setStep] = useState<StepNumber>(initialDraft.step ?? 1);
  const [role, setRole] = useState<AcademicRoleId | undefined>(initialDraft.role);
  const [customRole, setCustomRole] = useState(initialDraft.customRole ?? '');
  const [institution, setInstitution] = useState(initialDraft.institution ?? '');
  const [researchFields, setResearchFields] = useState<ArxivCsFieldCode[]>(initialDraft.researchFields ?? []);
  const [citationStyle, setCitationStyle] = useState<CitationStyleId>(initialDraft.citationStyle ?? 'ieee');
  const [selectedSubsystem, setSelectedSubsystem] = useState<StartingSubsystemId>(initialDraft.selectedSubsystem ?? 'projects');
  const [hasPickedSubsystem, setHasPickedSubsystem] = useState(initialDraft.hasPickedSubsystem ?? false);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const draft: OnboardingDraft = {
      step,
      role,
      customRole,
      institution,
      researchFields,
      citationStyle,
      selectedSubsystem,
      hasPickedSubsystem,
    };
    try {
      sessionStorage.setItem(ONBOARDING_DRAFT_KEY, JSON.stringify(draft));
    } catch (_err) {
      // Ignore storage quota / private mode errors
    }
  }, [step, role, customRole, institution, researchFields, citationStyle, selectedSubsystem, hasPickedSubsystem]);

  const handleSelectRole = (nextRole: AcademicRoleId) => {
    setRole(nextRole);
    if (!hasPickedSubsystem) {
      setSelectedSubsystem(getRecommendedSubsystemForRole(nextRole));
    }
  };

  const toggleResearchField = (code: ArxivCsFieldCode) => {
    setResearchFields((prev) => {
      if (prev.includes(code)) return prev.filter((item) => item !== code);
      return prev.length >= MAX_RESEARCH_FIELDS ? prev : [...prev, code];
    });
  };

  const completeMutation = useMutation({
    mutationFn: saveOnboardingSetup,
    onSuccess: (data, variables) => {
      clearOnboardingDraft();
      markProductTourPending(user?.id);
      if (data?.settings) {
        queryClient.setQueryData(USER_SETTINGS_QUERY_KEY, { settings: data.settings });
      }
      void queryClient.invalidateQueries({ queryKey: authKeys.session() });
      void queryClient.invalidateQueries({ queryKey: USER_SETTINGS_QUERY_KEY });
      router.replace(getSubsystemHref(variables.startingSubsystem));
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err) || 'Failed to save setup preferences');
    },
  });

  const skipMutation = useMutation({
    mutationFn: skipOnboardingSetup,
    onSuccess: (data) => {
      clearOnboardingDraft();
      markProductTourPending(user?.id);
      if (data?.settings) {
        queryClient.setQueryData(USER_SETTINGS_QUERY_KEY, { settings: data.settings });
      }
      void queryClient.invalidateQueries({ queryKey: USER_SETTINGS_QUERY_KEY });
      router.replace('/home');
    },
    onError: () => {
      clearOnboardingDraft();
      markProductTourPending(user?.id);
      router.replace('/home');
    },
  });

  const isSubmitting = completeMutation.isPending || skipMutation.isPending;

  useEffect(() => {
    if (!isAuthLoading && !user) {
      router.replace('/login');
      return;
    }
    if (!isAuthLoading && user && !isSettingsLoading && isOnboardingCompleted && !isSubmitting) {
      const isRetake =
        typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).get('retake') === '1';
      if (!isRetake) {
        router.replace('/home');
      }
    }
  }, [isAuthLoading, user, isSettingsLoading, isOnboardingCompleted, isSubmitting, router]);

  const handleFinish = (target: StartingSubsystemId | 'home') => {
    completeMutation.mutate({
      role,
      customRole,
      institution,
      researchFields,
      citationStyle,
      startingSubsystem: target,
      triggerTour: true,
    });
  };

  if (isAuthLoading || !user) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-background">
        <Loader2 className="size-6 animate-spin text-primary shrink-0" />
        <span className="sr-only">Loading quick setup...</span>
      </main>
    );
  }

  return (
    <div className="min-h-dvh bg-background text-foreground flex flex-col">
      {/* Top minimal bar */}
      <header className="w-full border-b border-border/60 bg-background/80 backdrop-blur-sm px-6">
        <div className="mx-auto w-full max-w-2xl h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 shrink-0">
            <Image
              src="/Flux.svg"
              alt="Flux"
              width={24}
              height={24}
              className="size-6"
            />
            <span className="text-sm font-semibold tracking-tight">Flux</span>
          </div>

          {/* 3-step indicator */}
          <div
            className="flex items-center gap-2"
            aria-label={`Step ${step} of 3`}
          >
            {[1, 2, 3].map((idx) => (
              <div
                key={idx}
                className={cn(
                  'h-1.5 rounded-full transition-all duration-150',
                  idx === step
                    ? 'w-8 bg-primary'
                    : idx < step
                      ? 'w-5 bg-primary/50'
                      : 'w-5 bg-border',
                )}
              />
            ))}
            <span className="ml-1.5 text-12 text-muted-foreground tabular-nums">
              {step} / 3
            </span>
          </div>
        </div>
      </header>

      {/* Main centered setup content */}
      <main className="flex-1 flex items-center justify-center px-6 py-10">
        <div className="w-full max-w-2xl flex flex-col gap-6">
          {/* ── Step 1: Role & Institution ── */}
          {step === 1 && (
            <section className="flex flex-col gap-5">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                What best describes your role?
              </h1>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {ACADEMIC_ROLES.map((option) => {
                  const Icon = ROLE_ICON_MAP[option.id];
                  const isSelected = role === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => handleSelectRole(option.id)}
                      aria-pressed={isSelected}
                      className={cn(
                        'group relative flex items-start gap-3 rounded-lg border p-3.5 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
                        isSelected
                          ? 'border-primary bg-primary/5'
                          : 'border-border bg-card hover:bg-muted/50',
                      )}
                    >
                      <div
                        className={cn(
                          'mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-md border transition-colors',
                          isSelected
                            ? 'border-primary/30 bg-primary/10 text-primary'
                            : 'border-border bg-background text-muted-foreground group-hover:text-foreground',
                        )}
                      >
                        <Icon className="size-4" />
                      </div>
                      <div className="min-w-0 flex-1 pr-5">
                        <div className="text-13 font-medium text-foreground">
                          {option.label}
                        </div>
                        <div className="mt-0.5 text-12 text-muted-foreground leading-snug">
                          {option.description}
                        </div>
                      </div>
                      {isSelected && (
                        <Check className="absolute right-3 top-3.5 size-4 text-primary shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>

              {role === 'other' && (
                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="custom-role"
                    className="text-12 font-medium text-foreground"
                  >
                    Your role <span className="text-muted-foreground font-normal">(optional)</span>
                  </label>
                  <Input
                    id="custom-role"
                    value={customRole}
                    onChange={(e) => setCustomRole(e.target.value)}
                    placeholder="Enter your role"
                    maxLength={80}
                    className="h-9 rounded-md"
                  />
                </div>
              )}

              <div className="flex flex-col gap-1.5 pt-1">
                <label
                  htmlFor="institution"
                  className="text-12 font-medium text-foreground"
                >
                  Institution or Laboratory{' '}
                  <span className="text-muted-foreground font-normal">(optional)</span>
                </label>
                <Input
                  id="institution"
                  value={institution}
                  onChange={(e) => setInstitution(e.target.value)}
                  placeholder="University, faculty, or lab name"
                  maxLength={150}
                  className="h-9 rounded-md"
                />
              </div>
            </section>
          )}

          {/* ── Step 2: Research Areas & Citation Style ── */}
          {step === 2 && (
            <section className="flex flex-col gap-5">
              <div className="flex items-baseline justify-between gap-4">
                <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                  Select your research areas
                </h1>
                <span className="text-12 text-muted-foreground tabular-nums shrink-0">
                  {researchFields.length} / {MAX_RESEARCH_FIELDS}
                </span>
              </div>

              <div className="flex flex-wrap gap-2">
                {ARXIV_CS_FIELDS.map((field) => {
                  const isSelected = researchFields.includes(field.code);
                  const isDisabled =
                    !isSelected && researchFields.length >= MAX_RESEARCH_FIELDS;
                  return (
                    <button
                      key={field.code}
                      type="button"
                      disabled={isDisabled}
                      onClick={() => toggleResearchField(field.code)}
                      aria-pressed={isSelected}
                      className={cn(
                        'inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-12 font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-45 disabled:cursor-not-allowed',
                        isSelected
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border bg-card text-foreground hover:bg-muted/60',
                      )}
                    >
                      {isSelected && <Check className="size-3.5 shrink-0" />}
                      <span>{field.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Preferred citation style */}
              <div className="flex flex-col gap-2 pt-1 border-t border-border/60">
                <span className="text-12 font-medium text-foreground pt-2">
                  Preferred citation style
                </span>
                <div className="flex flex-wrap gap-2">
                  {CITATION_STYLES.map((style) => {
                    const isSelected = citationStyle === style.id;
                    return (
                      <button
                        key={style.id}
                        type="button"
                        onClick={() => setCitationStyle(style.id)}
                        aria-pressed={isSelected}
                        className={cn(
                          'h-8 rounded-md border px-3 text-12 font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
                          isSelected
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted/60',
                        )}
                      >
                        {style.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          )}

          {/* ── Step 3: Choose starting subsystem (4 Core + 1 AI) ── */}
          {step === 3 && (
            <section className="flex flex-col gap-5">
              <h1 className="text-2xl font-semibold tracking-tight text-foreground">
                Where would you like to start?
              </h1>

              {/* 4 Core Subsystems in research lifecycle order */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {CORE_SUBSYSTEMS.map((item) => {
                  const Icon = SUBSYSTEM_ICON_MAP[item.id];
                  const isSelected = selectedSubsystem === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setSelectedSubsystem(item.id);
                        setHasPickedSubsystem(true);
                      }}
                      aria-pressed={isSelected}
                      className={cn(
                        'group relative flex items-start gap-3 rounded-lg border p-4 text-left transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
                        isSelected
                          ? 'border-primary bg-primary/5'
                          : 'border-border bg-card hover:bg-muted/50',
                      )}
                    >
                      <div
                        className={cn(
                          'mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-md border transition-colors',
                          isSelected
                            ? 'border-primary/30 bg-primary/10 text-primary'
                            : 'border-border bg-background text-muted-foreground group-hover:text-foreground',
                        )}
                      >
                        <Icon className="size-4" />
                      </div>
                      <div className="min-w-0 flex-1 pr-5">
                        <div className="text-13 font-semibold text-foreground">
                          {item.label}
                        </div>
                        <div className="mt-1 text-12 text-muted-foreground leading-relaxed">
                          {item.description}
                        </div>
                      </div>
                      {isSelected && (
                        <Check className="absolute right-3.5 top-4 size-4 text-primary shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Footer navigation */}
          <div className="flex items-center justify-between gap-3 pt-4 border-t border-border/60">
            <div>
              {step > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={isSubmitting}
                  onClick={() => setStep((prev) => (prev === 3 ? 2 : 1))}
                  className="h-9 px-3 text-13 cursor-pointer"
                >
                  <ArrowLeft className="size-4" />
                  Back
                </Button>
              )}
            </div>

            <div className="flex items-center gap-2">
              {step < 3 ? (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isSubmitting}
                    onClick={() => skipMutation.mutate()}
                    className="h-9 px-3 text-13 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    Skip for now
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => setStep((prev) => (prev === 1 ? 2 : 3))}
                    className="h-9 px-4 text-13 cursor-pointer"
                  >
                    Continue
                    <ArrowRight className="size-4" />
                  </Button>
                </>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    disabled={isSubmitting}
                    onClick={() => handleFinish('home')}
                    className="h-9 px-3 text-13 text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    Skip for now
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={isSubmitting}
                    onClick={() => handleFinish(selectedSubsystem)}
                    className="h-9 px-4 text-13 cursor-pointer"
                  >
                    {completeMutation.isPending && (
                      <Loader2 className="size-4 animate-spin shrink-0" />
                    )}
                    Get started
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
