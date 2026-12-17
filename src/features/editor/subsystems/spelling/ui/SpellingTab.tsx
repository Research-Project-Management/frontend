'use client';

/**
 * subsystems/spelling/ui/SpellingTab.tsx
 *
 * Unified Spelling settings tab inside SettingsModal:
 * - Spell check toggle & language selector (Off + 6 Hunspell languages)
 * - Project custom dictionary management (read-only safe)
 */

import React, { useState } from 'react';
import { X } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/shared/components/ui/button';
import { Input } from '@/shared/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { resolveEditorScopeFromState } from '@/features/editor/core/coordinator/editor-scope';
import { useEffectiveSessionMode, usePageStore } from '@/features/editor/core/store/editor.store';
import { useSettingsStore } from '@/features/editor/core/store/settings.store';
import { isEffectiveSessionReadOnly } from '@/features/editor/domain/permissions/editing-capability.policy';
import { pagesService } from '@/features/editor/core/sdk';
import { normalizeSpellLanguage } from '../extensions/extension';
import { useDictionary } from '../hooks/useDictionary';

const SPELL_LANGUAGES = [
  { value: 'off', label: 'Off' },
  { value: 'en-US', label: 'English (US)' },
  { value: 'en-GB', label: 'English (UK)' },
  { value: 'vi', label: 'Tiếng Việt' },
  { value: 'fr', label: 'Français' },
  { value: 'de', label: 'Deutsch' },
  { value: 'es', label: 'Español' },
] as const;

export interface SpellingTabProps {
  projectId?: string;
}

export function SpellingTab({ projectId: propProjectId }: SpellingTabProps = {}) {
  const storeSpaceId = usePageStore((s) => {
    const scope = resolveEditorScopeFromState(s);
    return scope.spaceId || (scope.rootPageId ? scope.routeSpaceParam : '');
  });
  const rootPageId = usePageStore((s) => resolveEditorScopeFromState(s).rootPageId);
  const setPageBuildConfig = usePageStore((s) => s.setPageBuildConfig);
  const spellCheck = useSettingsStore((s) => s.spellCheck);
  const setSpellCheck = useSettingsStore((s) => s.setSpellCheck);
  const spellCheckLanguage = useSettingsStore((s) => s.spellCheckLanguage || 'en-US');
  const setSpellCheckLanguage = useSettingsStore((s) => s.setSpellCheckLanguage);

  const isReadOnly = isEffectiveSessionReadOnly(useEffectiveSessionMode());
  const spaceId = propProjectId?.trim() || storeSpaceId || undefined;
  const isPersonalSpace = spaceId === 'personal';
  const { words, isError, addWord, removeWord, isAddingWord } = useDictionary(spaceId, true);
  const [draftWord, setDraftWord] = useState('');

  const handleLanguageChange = (value: string) => {
    if (isReadOnly) return;
    const prevSpellCheck = spellCheck;
    const prevSpellLang = spellCheckLanguage;
    const prevBuildSpellLang = usePageStore.getState().pageBuildConfig?.spellLang;

    const rollbackLanguageChange = (err: unknown) => {
      setSpellCheck(prevSpellCheck);
      setSpellCheckLanguage(prevSpellLang);
      setPageBuildConfig({
        spellLang:
          prevBuildSpellLang ??
          (prevSpellCheck ? normalizeSpellLanguage(prevSpellLang) : 'off'),
      });
      toast.error(
        err instanceof Error && err.message
          ? err.message
          : 'Failed to save spell check setting',
        { id: 'spelling-language-save' },
      );
    };

    if (value === 'off') {
      setSpellCheck(false);
      setPageBuildConfig({ spellLang: 'off' });
      if (rootPageId && !isReadOnly) {
        void pagesService.docs
          .updateMetadata(rootPageId, { spellLang: 'off' })
          .catch(rollbackLanguageChange);
      }
    } else {
      const normalized = normalizeSpellLanguage(value);
      setSpellCheck(true);
      setSpellCheckLanguage(normalized);
      setPageBuildConfig({ spellLang: normalized });
      if (rootPageId && !isReadOnly) {
        void pagesService.docs
          .updateMetadata(rootPageId, { spellLang: normalized })
          .catch(rollbackLanguageChange);
      }
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (isReadOnly) return;
    const trimmed = draftWord.trim();
    if (!trimmed) return;
    addWord(trimmed, {
      onSuccess: () => setDraftWord(''),
    });
  };

  return (
    <div className="flex-1 min-h-0 overflow-y-auto p-5 space-y-5">
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <h3 className="text-13 font-medium text-foreground">Spell check</h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            Highlight spelling mistakes in LaTeX prose
          </p>
        </div>
        <Select
          disabled={isReadOnly}
          value={spellCheck ? normalizeSpellLanguage(spellCheckLanguage) : 'off'}
          onValueChange={handleLanguageChange}
        >
          <SelectTrigger
            aria-label="Spell check language"
            className="w-36 h-8 text-xs font-medium cursor-pointer border-border bg-background shrink-0"
          >
            <SelectValue placeholder="Language" />
          </SelectTrigger>
          <SelectContent>
            {SPELL_LANGUAGES.map((lang) => (
              <SelectItem key={lang.value} value={lang.value} className="cursor-pointer text-xs">
                {lang.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-3">
        <div>
          <h3 className="text-13 font-medium text-foreground">
            {isPersonalSpace ? 'Personal dictionary' : 'Project dictionary'}
          </h3>
          <p className="text-xs text-muted-foreground mt-0.5">
            {isPersonalSpace
              ? 'Ignored words across your personal documents'
              : 'Ignored words for this project'}
          </p>
        </div>

        {!isReadOnly && (
          <form onSubmit={handleSubmit} className="flex gap-2">
            <Input
              value={draftWord}
              onChange={(e) => setDraftWord(e.target.value)}
              aria-label="Add word to dictionary"
              placeholder="Add word..."
              className="h-8 text-xs bg-background"
            />
            <Button
              type="submit"
              size="sm"
              disabled={isAddingWord}
              className="h-8 px-3 text-xs shrink-0 cursor-pointer"
            >
              Add
            </Button>
          </form>
        )}

        <div className="flex flex-wrap gap-1.5 pt-1">
          {isError ? (
            <p className="text-xs text-destructive py-2">
              {isPersonalSpace
                ? 'Failed to load personal dictionary.'
                : 'Failed to load project dictionary.'}
            </p>
          ) : words.length > 0 ? (
            words.map((word) => (
              <span
                key={word}
                className="inline-flex items-center gap-1.5 text-xs py-1 px-2.5 rounded-md bg-muted text-foreground"
              >
                <span>{word}</span>
                {!isReadOnly && (
                  <Button variant="ghost"
                    type="button"
                    onClick={() => removeWord(word)}
                    aria-label={`Remove ${word}`}
                    className="h-auto px-0 py-0 gap-0 rounded-none text-[length:inherit] font-normal has-[>svg]:px-0 text-inherit hover:bg-transparent whitespace-normal text-muted-foreground hover:text-foreground cursor-pointer"
                  >
                    <X className="size-3" />
                  </Button>
                )}
              </span>
            ))
          ) : (
            <p className="text-xs text-muted-foreground py-2">No words added yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}
