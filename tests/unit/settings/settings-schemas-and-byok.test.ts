import { describe, expect, it } from 'vitest';
import {
  PROVIDER_PRESETS,
  validateProfileDraft,
} from '@/features/settings/components/ai/ai-byok.helpers';
import {
  createProjectLabelDtoSchema,
  labelFormSchema,
} from '@/features/settings/types/label.schema';
import { updateProfileSchema } from '@/features/settings/types/profile.schema';
import { changePasswordSchema } from '@/features/settings/types/security.schema';

describe('Settings Feature — Validation Schemas & BYOK Draft Policy', () => {
  describe('Label Schemas', () => {
    it('validates valid HEX colors and trims required label names', () => {
      const parsed = labelFormSchema.parse({
        name: '  Ablation  ',
        color: '#3b82f6',
        description: 'Experiment ablation label',
        parentId: null,
      });
      expect(parsed.name).toBe('Ablation');

      const invalidColor = labelFormSchema.safeParse({
        name: 'Invalid',
        color: 'blue',
        description: '',
        parentId: null,
      });
      expect(invalidColor.success).toBe(false);
    });

    it('applies default color and type on createProjectLabelDtoSchema', () => {
      const dto = createProjectLabelDtoSchema.parse({
        name: 'SOTA Candidate',
      });
      expect(dto.color).toBe('#4bce97');
      expect(dto.type).toBe('work-item');
    });
  });

  describe('Profile & Security Schemas', () => {
    it('validates updateProfileSchema required firstName and displayName bounds', () => {
      expect(
        updateProfileSchema.safeParse({
          firstName: 'Ada',
          lastName: 'Lovelace',
          displayName: 'Dr. Ada',
        }).success,
      ).toBe(true);

      expect(
        updateProfileSchema.safeParse({
          firstName: '',
          displayName: 'Dr. Ada',
        }).success,
      ).toBe(false);
    });

    it('enforces password strength and matching confirmPassword refinement', () => {
      const mismatch = changePasswordSchema.safeParse({
        currentPassword: 'old-password',
        newPassword: 'Password123',
        confirmPassword: 'Password456',
      });
      expect(mismatch.success).toBe(false);

      const weak = changePasswordSchema.safeParse({
        currentPassword: 'old-password',
        newPassword: 'short',
        confirmPassword: 'short',
      });
      expect(weak.success).toBe(false);

      const valid = changePasswordSchema.safeParse({
        currentPassword: 'old-password',
        newPassword: 'Password123',
        confirmPassword: 'Password123',
      });
      expect(valid.success).toBe(true);
    });
  });

  describe('AI BYOK Helper Validation', () => {
    it('validates provider key prefixes, whitespace, and minimum lengths', () => {
      expect(PROVIDER_PRESETS.openai.keyPrefix).toBe('sk-');

      expect(
        validateProfileDraft({
          name: '',
          provider: 'openai',
          model: 'gpt-4o',
          baseUrl: PROVIDER_PRESETS.openai.baseUrl,
          apiKey: 'sk-12345678901234567890',
          hasSavedKey: false,
        }),
      ).toBe('Enter a name for this API key.');

      expect(
        validateProfileDraft({
          name: 'Work Key',
          provider: 'openai',
          model: 'gpt-4o',
          baseUrl: PROVIDER_PRESETS.openai.baseUrl,
          apiKey: '',
          hasSavedKey: false,
        }),
      ).toBe('Enter an API key.');

      expect(
        validateProfileDraft({
          name: 'Work Key',
          provider: 'openai',
          model: 'gpt-4o',
          baseUrl: PROVIDER_PRESETS.openai.baseUrl,
          apiKey: 'sk-invalid key with spaces',
          hasSavedKey: false,
        }),
      ).toBe('API key must not contain spaces.');

      expect(
        validateProfileDraft({
          name: 'Work Key',
          provider: 'openai',
          model: 'gpt-4o',
          baseUrl: PROVIDER_PRESETS.openai.baseUrl,
          apiKey: 'wrong-prefix-123456789012',
          hasSavedKey: false,
        }),
      ).toContain('must start with "sk-"');
    });
  });
});
