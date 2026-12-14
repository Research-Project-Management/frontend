import { STORAGE_KEYS } from '@/config/storage-keys';
import { getSafeRedirectUrl } from '@/shared/utils/auth-token.util';
import {
  ACADEMIC_ROLES,
  ARXIV_CS_FIELDS,
  CITATION_STYLES,
  CORE_SUBSYSTEMS,
} from '../constants/onboarding.constants';
import type {
  AcademicRoleId,
  ArxivCsFieldCode,
  CitationStyleId,
  StartingSubsystemId,
} from '../types/onboarding.types';

export type StepNumber = 1 | 2 | 3;

export interface OnboardingDraft {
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

export function loadOnboardingDraft(): Partial<OnboardingDraft> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = sessionStorage.getItem(STORAGE_KEYS.ONBOARDING_DRAFT);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainRecord(parsed)) return {};
    const step = parsed.step === 1 || parsed.step === 2 || parsed.step === 3 ? parsed.step : undefined;
    const role = ACADEMIC_ROLES.find((r) => r.id === parsed.role)?.id;
    const citationStyle = CITATION_STYLES.find((c) => c.id === parsed.citationStyle)?.id;
    const selectedSubsystem = CORE_SUBSYSTEMS.find((s) => s.id === parsed.selectedSubsystem)?.id;
    const researchFields = Array.isArray(parsed.researchFields)
      ? parsed.researchFields.filter((f): f is ArxivCsFieldCode =>
          ARXIV_CS_FIELDS.some((opt) => opt.code === f),
        )
      : undefined;
    return {
      ...(step ? { step } : {}),
      ...(role ? { role } : {}),
      ...(typeof parsed.customRole === 'string' ? { customRole: parsed.customRole } : {}),
      ...(typeof parsed.institution === 'string' ? { institution: parsed.institution } : {}),
      ...(researchFields ? { researchFields } : {}),
      ...(citationStyle ? { citationStyle } : {}),
      ...(selectedSubsystem ? { selectedSubsystem } : {}),
      ...(typeof parsed.hasPickedSubsystem === 'boolean'
        ? { hasPickedSubsystem: parsed.hasPickedSubsystem }
        : {}),
    };
  } catch (_err) {
    // Ignore malformed or unavailable sessionStorage draft
    return {};
  }
}

export function saveOnboardingDraft(draft: OnboardingDraft): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(STORAGE_KEYS.ONBOARDING_DRAFT, JSON.stringify(draft));
  } catch (_err) {
    // Ignore storage quota / private mode errors
  }
}

export function clearOnboardingDraft(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(STORAGE_KEYS.ONBOARDING_DRAFT);
  } catch (_err) {
    // Ignore storage cleanup errors
  }
}

export function getOnboardingRedirectTarget(): string | null {
  if (typeof window === 'undefined') return null;
  const raw = new URLSearchParams(window.location.search).get('redirect');
  const safe = getSafeRedirectUrl(raw, '');
  if (
    !safe ||
    safe === '/onboarding' ||
    safe.startsWith('/onboarding?') ||
    safe.startsWith('/onboarding/')
  ) {
    return null;
  }
  return safe;
}
