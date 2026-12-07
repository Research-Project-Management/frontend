'use client';

/**
 * CompilerEditorSection.tsx
 *
 * Compiler and Editor settings panels for SettingsModal.
 */

import React from 'react';
import { toast } from 'sonner';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import {
  pagesService,
  resolveEditorScopeFromState,
  usePageStore,
  useSettingsStore,
  type CompilerEngine,
  type KeybindingMode,
  type EditorTheme,
} from '@/features/editor/core';

function isEditorTheme(val: string): val is EditorTheme {
  return (
    val === 'auto' || val === 'latex-light' || val === 'latex-dark' ||
    val === 'monokai' || val === 'dracula' || val === 'solarized-light' ||
    val === 'solarized-dark' || val === 'github-light' || val === 'github-dark'
  );
}

function isKeybindingMode(val: string): val is KeybindingMode {
  return val === 'standard' || val === 'vim' || val === 'emacs';
}
import { useEffectiveSessionMode } from '@/features/editor/core/store/editor.store';
import { isEffectiveSessionReadOnly } from '@/features/editor/domain/permissions/editing-capability.policy';
import {
  SettingRow,
  SettingsSwitch,
  EDITOR_FONT_FAMILIES,
  EDITOR_FONT_SIZES,
} from './settings-common';

export interface CompilerEditorSectionProps {
  texFiles: string[];
  onMainFileChange: (newMainFileName: string) => void;
  section: 'compiler' | 'editor';
}

export function CompilerEditorSection({
  texFiles,
  onMainFileChange,
  section,
}: CompilerEditorSectionProps) {
  const engine = useSettingsStore((s) => s.engine);
  const setEngine = useSettingsStore((s) => s.setEngine);
  const mainFilePath = usePageStore((s) => s.mainFilePath);
  const rootPageId = usePageStore((s) => resolveEditorScopeFromState(s).rootPageId);
  const setPageBuildConfig = usePageStore((s) => s.setPageBuildConfig);
  const isCompilerReadOnly = isEffectiveSessionReadOnly(useEffectiveSessionMode());

  const persistMetadata = (patch: { compiler?: CompilerEngine }, prevEngine?: CompilerEngine) => {
    if (!rootPageId || isCompilerReadOnly) return;
    void pagesService.docs.updateMetadata(rootPageId, patch).catch((err: unknown) => {
      if (prevEngine) {
        setEngine(prevEngine);
        setPageBuildConfig({ compiler: prevEngine });
      }
      toast.error(
        err instanceof Error ? err.message : 'Failed to save compiler settings',
        { id: 'compiler-metadata-save' },
      );
    });
  };

  const handleEngineChange = (val: string) => {
    if (isCompilerReadOnly) return;
    if (val !== 'pdflatex' && val !== 'xelatex' && val !== 'lualatex') return;
    const prevEngine = engine;
    setEngine(val);
    setPageBuildConfig({ compiler: val });
    persistMetadata({ compiler: val }, prevEngine);
  };
  const autoCloseBrackets = useSettingsStore((s) => s.autoCloseBrackets);
  const setAutoCloseBrackets = useSettingsStore((s) => s.setAutoCloseBrackets);
  const autoComplete = useSettingsStore((s) => s.autoComplete);
  const setAutoComplete = useSettingsStore((s) => s.setAutoComplete);
  const linterEnabled = useSettingsStore((s) => s.linterEnabled);
  const setLinterEnabled = useSettingsStore((s) => s.setLinterEnabled);
  const keybinding = useSettingsStore((s) => s.keybinding);
  const setKeybinding = useSettingsStore((s) => s.setKeybinding);
  const fontSize = useSettingsStore((s) => s.fontSize);
  const setFontSize = useSettingsStore((s) => s.setFontSize);
  const fontFamily = useSettingsStore((s) => s.fontFamily);
  const setFontFamily = useSettingsStore((s) => s.setFontFamily);
  const lineHeight = useSettingsStore((s) => s.lineHeight);
  const setLineHeight = useSettingsStore((s) => s.setLineHeight);
  const editorTheme = useSettingsStore((s) => s.editorTheme);
  const setEditorTheme = useSettingsStore((s) => s.setEditorTheme);
  const pdfViewer = useSettingsStore((s) => s.pdfViewer);
  const setPdfViewer = useSettingsStore((s) => s.setPdfViewer);

  const showCompiler = section === 'compiler';
  const showEditor = section === 'editor';

  return (
    <div className="space-y-1">
      {showCompiler && (
        <>
          <SettingRow title="Compiler">
            <Select
              value={engine}
              disabled={isCompilerReadOnly}
              onValueChange={handleEngineChange}
            >
              <SelectTrigger
                aria-label="Compiler engine"
                className="w-36 h-8 text-xs font-medium cursor-pointer border-border bg-background disabled:cursor-not-allowed"
              >
                <SelectValue placeholder="Engine" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="pdflatex" className="cursor-pointer text-xs">
                  pdfLaTeX
                </SelectItem>
                <SelectItem value="xelatex" className="cursor-pointer text-xs">
                  XeLaTeX
                </SelectItem>
                <SelectItem value="lualatex" className="cursor-pointer text-xs">
                  LuaLaTeX
                </SelectItem>
              </SelectContent>
            </Select>
          </SettingRow>

          <SettingRow title="Main document">
            <Select
              value={
                (mainFilePath && texFiles.includes(mainFilePath) ? mainFilePath : null) ||
                texFiles[0] ||
                'main.tex'
              }
              disabled={isCompilerReadOnly}
              onValueChange={(val) => {
                if (isCompilerReadOnly) return;
                onMainFileChange(val);
              }}
            >
              <SelectTrigger
                aria-label="Main document"
                className="w-36 h-8 text-xs font-medium cursor-pointer border-border bg-background disabled:cursor-not-allowed"
              >
                <SelectValue placeholder="Select file" />
              </SelectTrigger>
              <SelectContent>
                {texFiles.map((fn) => (
                  <SelectItem key={fn} value={fn} className="cursor-pointer text-xs">
                    {fn}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingRow>
        </>
      )}

      {showEditor && (
        <>
          <SettingRow title="Editor theme">
            <Select
              value={editorTheme}
              onValueChange={(val) => {
                if (isEditorTheme(val)) setEditorTheme(val);
              }}
            >
              <SelectTrigger
                aria-label="Editor theme"
                className="w-36 h-8 text-xs font-medium cursor-pointer border-border bg-background"
              >
                <SelectValue placeholder="Theme" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="auto" className="cursor-pointer text-xs">
                  Auto
                </SelectItem>
                <SelectItem value="latex-light" className="cursor-pointer text-xs">
                  LaTeX Light
                </SelectItem>
                <SelectItem value="latex-dark" className="cursor-pointer text-xs">
                  LaTeX Dark
                </SelectItem>
                <SelectItem value="monokai" className="cursor-pointer text-xs">
                  Monokai
                </SelectItem>
                <SelectItem value="dracula" className="cursor-pointer text-xs">
                  Dracula
                </SelectItem>
                <SelectItem value="solarized-light" className="cursor-pointer text-xs">
                  Solarized Light
                </SelectItem>
                <SelectItem value="solarized-dark" className="cursor-pointer text-xs">
                  Solarized Dark
                </SelectItem>
                <SelectItem value="github-light" className="cursor-pointer text-xs">
                  GitHub Light
                </SelectItem>
                <SelectItem value="github-dark" className="cursor-pointer text-xs">
                  GitHub Dark
                </SelectItem>
              </SelectContent>
            </Select>
          </SettingRow>

          <SettingRow title="Font family">
            <Select
              value={EDITOR_FONT_FAMILIES.some((f) => f.id === fontFamily) ? fontFamily : 'default'}
              onValueChange={setFontFamily}
            >
              <SelectTrigger
                aria-label="Font family"
                className="w-36 h-8 text-xs font-medium cursor-pointer border-border bg-background"
              >
                <SelectValue placeholder="Font" />
              </SelectTrigger>
              <SelectContent>
                {EDITOR_FONT_FAMILIES.map((f) => (
                  <SelectItem key={f.id} value={f.id} className="cursor-pointer text-xs">
                    {f.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingRow>

          <SettingRow title="Font size">
            <Select
              value={String(fontSize)}
              onValueChange={(val) => setFontSize(Number(val))}
            >
              <SelectTrigger
                aria-label="Font size"
                className="w-36 h-8 text-xs font-medium cursor-pointer border-border bg-background"
              >
                <SelectValue placeholder="Size" />
              </SelectTrigger>
              <SelectContent>
                {EDITOR_FONT_SIZES.map((s) => (
                  <SelectItem key={s} value={String(s)} className="cursor-pointer text-xs">
                    {s}px
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </SettingRow>

          <SettingRow title="Line height">
            <Select
              value={String(lineHeight === 1.5 ? 1.6 : lineHeight || 1.6)}
              onValueChange={(val) => setLineHeight(Number(val))}
            >
              <SelectTrigger
                aria-label="Line height"
                className="w-36 h-8 text-xs font-medium cursor-pointer border-border bg-background"
              >
                <SelectValue placeholder="Line height" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="1.2" className="cursor-pointer text-xs">
                  Compact
                </SelectItem>
                <SelectItem value="1.6" className="cursor-pointer text-xs">
                  Normal
                </SelectItem>
                <SelectItem value="1.8" className="cursor-pointer text-xs">
                  Comfortable
                </SelectItem>
              </SelectContent>
            </Select>
          </SettingRow>

          <SettingRow title="Keybindings">
            <Select
              value={keybinding}
              onValueChange={(val) => {
                if (isKeybindingMode(val)) setKeybinding(val);
              }}
            >
              <SelectTrigger
                aria-label="Editor keybinding"
                className="w-36 h-8 text-xs font-medium cursor-pointer border-border bg-background"
              >
                <SelectValue placeholder="Keybinding" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="standard" className="cursor-pointer text-xs">
                  Standard
                </SelectItem>
                <SelectItem value="vim" className="cursor-pointer text-xs">
                  Vim
                </SelectItem>
                <SelectItem value="emacs" className="cursor-pointer text-xs">
                  Emacs
                </SelectItem>
              </SelectContent>
            </Select>
          </SettingRow>

          <SettingRow title="Auto-complete">
            <SettingsSwitch
              checked={autoComplete}
              onCheckedChange={setAutoComplete}
              aria-label="Auto-complete toggle"
            />
          </SettingRow>

          <SettingRow title="Auto-close brackets">
            <SettingsSwitch
              checked={autoCloseBrackets}
              onCheckedChange={setAutoCloseBrackets}
              aria-label="Auto-close brackets toggle"
            />
          </SettingRow>

          <SettingRow title="Code check">
            <SettingsSwitch
              checked={linterEnabled}
              onCheckedChange={setLinterEnabled}
              aria-label="Code check toggle"
            />
          </SettingRow>

          <SettingRow title="PDF viewer">
            <Select
              value={pdfViewer}
              onValueChange={(val) => {
                if (val === 'overleaf' || val === 'browser') setPdfViewer(val);
              }}
            >
              <SelectTrigger
                aria-label="PDF viewer"
                className="w-36 h-8 text-xs font-medium cursor-pointer border-border bg-background"
              >
                <SelectValue placeholder="Viewer" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="overleaf" className="cursor-pointer text-xs">
                  Built-in
                </SelectItem>
                <SelectItem value="browser" className="cursor-pointer text-xs">
                  Browser
                </SelectItem>
              </SelectContent>
            </Select>
          </SettingRow>
        </>
      )}
    </div>
  );
}
