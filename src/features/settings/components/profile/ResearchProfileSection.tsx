'use client';

import { useState, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, Loader2, Plus, X } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import { cn, getErrorMessage } from '@/shared/lib/utils';
import {
  ACADEMIC_ROLES,
  ARXIV_CS_FIELDS,
  CITATION_STYLES,
  MAX_CUSTOM_TOPICS,
  MAX_RESEARCH_FIELDS,
} from '@/features/onboarding/constants/onboarding.constants';
import { saveOnboardingSetup } from '@/features/onboarding/services/onboarding.service';
import type {
  AcademicRoleId,
  ArxivCsFieldCode,
  CitationStyleId,
  OnboardingPreferences,
} from '@/features/onboarding/types/onboarding.types';
import { getUserSettings } from '../../services/profile.service';

interface ResearchProfileFormProps {
  initialOnboarding?: OnboardingPreferences;
}

function ResearchProfileForm({ initialOnboarding }: ResearchProfileFormProps) {
  const queryClient = useQueryClient();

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
  const [customTopics, setCustomTopics] = useState<string[]>(
    initialOnboarding?.customTopics ?? [],
  );
  const [topicInput, setTopicInput] = useState('');
  const [citationStyle, setCitationStyle] = useState<CitationStyleId>(
    initialOnboarding?.citationStyle ?? 'ieee',
  );

  const toggleField = (code: ArxivCsFieldCode) => {
    setResearchFields((prev) => {
      if (prev.includes(code)) return prev.filter((item) => item !== code);
      if (prev.length >= MAX_RESEARCH_FIELDS) return prev;
      return [...prev, code];
    });
  };

  const handleAddTopic = () => {
    const cleaned = topicInput.trim();
    if (!cleaned || customTopics.length >= MAX_CUSTOM_TOPICS) return;
    if (customTopics.some((t) => t.toLowerCase() === cleaned.toLowerCase())) {
      setTopicInput('');
      return;
    }
    setCustomTopics((prev) => [...prev, cleaned]);
    setTopicInput('');
  };

  const handleTopicKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleAddTopic();
    }
  };

  const saveMutation = useMutation({
    mutationFn: saveOnboardingSetup,
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['user-settings'] });
      toast.success('Research profile updated');
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err) || 'Failed to save research profile');
    },
  });

  const handleSave = () => {
    saveMutation.mutate({
      role,
      customRole,
      institution,
      researchFields,
      customTopics,
      citationStyle,
      startingSubsystem: initialOnboarding?.startingSubsystem ?? 'home',
    });
  };

  return (
    <div className="space-y-5">
      {/* Academic Role */}
      <div className="space-y-2">
        <span className="text-12 font-medium text-foreground">Academic role</span>
        <div className="flex flex-wrap gap-2">
          {ACADEMIC_ROLES.map((option) => {
            const isSelected = role === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setRole(option.id)}
                aria-pressed={isSelected}
                className={cn(
                  'inline-flex items-center gap-1.5 h-8 rounded-md border px-3 text-12 font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
                  isSelected
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border bg-card text-muted-foreground hover:text-foreground hover:bg-muted/60',
                )}
              >
                {isSelected && <Check className="size-3.5 shrink-0" />}
                <span>{option.label}</span>
              </button>
            );
          })}
        </div>
        {role === 'other' && (
          <Input
            value={customRole}
            onChange={(e) => setCustomRole(e.target.value)}
            placeholder="Specify your role (optional)"
            maxLength={80}
            className="h-8 text-13 max-w-sm mt-2"
          />
        )}
      </div>

      {/* Institution */}
      <div className="space-y-1.5 max-w-md">
        <label
          htmlFor="settings-institution"
          className="text-12 font-medium text-foreground"
        >
          Institution or Laboratory
        </label>
        <Input
          id="settings-institution"
          value={institution}
          onChange={(e) => setInstitution(e.target.value)}
          placeholder="e.g., Faculty of Information Technology"
          maxLength={150}
          className="h-8 text-13"
        />
      </div>

      {/* Research areas (arXiv CS) */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-12 font-medium text-foreground">
            Research areas (arXiv Computer Science)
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
              <button
                key={field.code}
                type="button"
                disabled={isDisabled}
                onClick={() => toggleField(field.code)}
                aria-pressed={isSelected}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-12 font-medium transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:opacity-45 disabled:cursor-not-allowed',
                  isSelected
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border bg-card text-foreground hover:bg-muted/60',
                )}
              >
                {isSelected && <Check className="size-3 shrink-0" />}
                <span>{field.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Specific topics */}
      <div className="space-y-2 max-w-md">
        <label
          htmlFor="settings-custom-topic"
          className="text-12 font-medium text-foreground"
        >
          Specific research topics
        </label>
        <div className="flex items-center gap-2">
          <Input
            id="settings-custom-topic"
            value={topicInput}
            onChange={(e) => setTopicInput(e.target.value)}
            onKeyDown={handleTopicKeyDown}
            disabled={customTopics.length >= MAX_CUSTOM_TOPICS}
            placeholder="Add topic and press Enter"
            maxLength={60}
            className="h-8 text-13"
          />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleAddTopic}
            disabled={
              !topicInput.trim() || customTopics.length >= MAX_CUSTOM_TOPICS
            }
            className="h-8 px-2.5 shrink-0 cursor-pointer"
          >
            <Plus className="size-3.5 mr-1" />
            Add
          </Button>
        </div>
        {customTopics.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {customTopics.map((topic) => (
              <span
                key={topic}
                className="inline-flex items-center gap-1 rounded-md border border-border bg-muted/60 px-2 py-0.5 text-12 text-foreground"
              >
                {topic}
                <button
                  type="button"
                  onClick={() =>
                    setCustomTopics((prev) =>
                      prev.filter((item) => item !== topic),
                    )
                  }
                  aria-label={`Remove ${topic}`}
                  className="text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Preferred citation style */}
      <div className="space-y-2">
        <span className="text-12 font-medium text-foreground">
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

      <div className="flex items-center justify-between gap-3 pt-2">
        <Button
          type="button"
          size="sm"
          disabled={saveMutation.isPending}
          onClick={handleSave}
          className="h-8 px-4 text-13 font-medium cursor-pointer shadow-none"
        >
          {saveMutation.isPending ? (
            <>
              <Loader2 className="size-3.5 animate-spin mr-1.5 shrink-0" />
              Saving...
            </>
          ) : (
            'Save research profile'
          )}
        </Button>

        <Link
          href="/onboarding"
          className="text-12 text-muted-foreground hover:text-foreground hover:underline transition-colors"
        >
          Open quick setup
        </Link>
      </div>
    </div>
  );
}

export function ResearchProfileSection() {
  const { data, isLoading } = useQuery({
    queryKey: ['user-settings'],
    queryFn: getUserSettings,
    staleTime: 60_000,
  });

  const onboarding = data?.settings?.preferences?.onboarding;

  return (
    <div className="pt-2 pb-6 border-b border-border space-y-5">
      <div>
        <h2 className="text-sm font-semibold text-foreground tracking-tight">
          Research Profile
        </h2>
        <p className="text-12 text-muted-foreground mt-0.5">
          Your academic role, Computer Science fields, and default citation style.
        </p>
      </div>

      {isLoading ? (
        <div className="flex items-center gap-2 py-4 text-12 text-muted-foreground">
          <Loader2 className="size-4 animate-spin shrink-0" />
          Loading research profile...
        </div>
      ) : (
        <ResearchProfileForm
          key={onboarding?.completedAt ?? 'initial'}
          initialOnboarding={onboarding}
        />
      )}
    </div>
  );
}
