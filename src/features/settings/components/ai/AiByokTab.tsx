'use client';

import { useCallback, useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MoreHorizontal } from 'lucide-react';
import { toast } from 'sonner';
import {
  getUserSettings,
  testAiByokConnection,
  updateAiByokSettings,
  type AiByokProviderView,
  type TestAiByokResponse,
  type UpdateAiByokPayload,
} from '../../services/profile.service';
import { Button } from '@/shared/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/shared/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/shared/components/ui/dropdown-menu';
import { Input } from '@/shared/components/ui/input';
import { WorkspaceEmptyState } from '@/shared/components/ui/WorkspaceEmptyState';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/shared/components/ui/select';
import { Switch } from '@/shared/components/ui/switch';
import { getErrorMessage } from '@/shared/lib/utils';
import {
  createProfileId,
  EMPTY_PROVIDERS,
  PROVIDER_PRESETS,
  validateProfileDraft,
} from './ai-byok.helpers';

export function AiByokTab() {
  const queryClient = useQueryClient();

  // `null` = closed, `'__new__'` = creating a new key, otherwise existing profile `id`
  const [editorTarget, setEditorTarget] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftProvider, setDraftProvider] = useState('openai');
  const [draftModel, setDraftModel] = useState('');
  const [draftBaseUrl, setDraftBaseUrl] = useState(PROVIDER_PRESETS.openai.baseUrl);
  const [draftApiKey, setDraftApiKey] = useState('');
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestAiByokResponse | null>(null);

  const { data: userSettingsData } = useQuery({
    queryKey: ['user', 'settings'],
    queryFn: getUserSettings,
  });

  const savedByok = userSettingsData?.settings?.editorConfig?.aiByok;
  const savedProviders = useMemo<Record<string, AiByokProviderView>>(() => {
    if (savedByok?.providers && Object.keys(savedByok.providers).length > 0) {
      return savedByok.providers;
    }
    if (savedByok?.hasApiKey) {
      const providerKey = savedByok.provider || 'openai';
      return {
        [providerKey]: {
          id: providerKey,
          name: PROVIDER_PRESETS[providerKey]?.label ?? providerKey,
          provider: providerKey,
          model: savedByok.model || '',
          baseUrl: savedByok.baseUrl || '',
          hasApiKey: true,
          apiKeyHint: savedByok.apiKeyHint || '••••••••',
        },
      };
    }
    return EMPTY_PROVIDERS;
  }, [savedByok]);
  const savedList = Object.values(savedProviders).filter((p) => p.hasApiKey);
  const activeProfileId = savedByok?.activeProvider ?? savedByok?.provider ?? '';
  const isByokEnabled = Boolean(savedByok?.enabled);

  const { mutate: mutateByok, isPending: isSaving } = useMutation({
    mutationFn: ({ payload }: { payload: UpdateAiByokPayload; successMessage: string }) =>
      updateAiByokSettings(payload),
    onSuccess: (res, variables) => {
      queryClient.setQueryData(['user', 'settings'], res);
      setDraftApiKey('');
      setEditorTarget(null);
      toast.success(variables.successMessage, { id: 'ai-byok' });
    },
    onError: (err: unknown) => {
      toast.error(getErrorMessage(err) || 'Failed to update API keys', { id: 'ai-byok' });
    },
  });

  const handleToggleGlobal = useCallback(
    (nextEnabled: boolean) => {
      if (nextEnabled && savedList.length === 0) {
        toast.error('Add an API key first', { id: 'ai-byok' });
        return;
      }
      mutateByok({
        payload: { enabled: nextEnabled },
        successMessage: nextEnabled
          ? 'Personal API keys enabled'
          : 'Using default AI service',
      });
    },
    [savedList.length, mutateByok],
  );

  const handleStartAdd = useCallback(() => {
    const preset = PROVIDER_PRESETS.openai;
    setEditorTarget('__new__');
    setDraftName('');
    setDraftProvider(preset.id);
    setDraftModel('');
    setDraftBaseUrl(preset.baseUrl);
    setDraftApiKey('');
  }, []);

  const handleStartEdit = useCallback(
    (profile: AiByokProviderView) => {
      if (editorTarget === profile.id) {
        setEditorTarget(null);
        return;
      }
      const preset = PROVIDER_PRESETS[profile.provider] ?? PROVIDER_PRESETS.custom;
      setEditorTarget(profile.id);
      setDraftName(profile.name || preset.label);
      setDraftProvider(profile.provider || 'openai');
      setDraftModel(profile.model || '');
      setDraftBaseUrl(profile.baseUrl || preset.baseUrl);
      setDraftApiKey('');
    },
    [editorTarget],
  );

  const handleProviderChange = useCallback((nextProvider: string) => {
    setDraftProvider(nextProvider);
    const preset = PROVIDER_PRESETS[nextProvider];
    if (preset) {
      setDraftBaseUrl(preset.baseUrl);
    }
  }, []);

  const handleSetActive = useCallback(
    (profileId: string) => {
      mutateByok({
        payload: {
          enabled: true,
          activeProvider: profileId,
        },
        successMessage: 'Default API key updated',
      });
    },
    [mutateByok],
  );

  const handleTestConnection = useCallback(async () => {
    const preset = PROVIDER_PRESETS[draftProvider] ?? PROVIDER_PRESETS.custom;
    const resolvedBaseUrl =
      draftProvider === 'custom' ? draftBaseUrl.trim() : preset.baseUrl;
    const trimmedKey = draftApiKey.trim();
    const trimmedModel = draftModel.trim();

    if (!trimmedKey) {
      setTestResult({
        ok: false,
        message: 'Paste an API key above to test the connection.',
      });
      return;
    }
    if (!trimmedModel || !resolvedBaseUrl) {
      setTestResult({
        ok: false,
        message: 'Model and Base URL are required to test.',
      });
      return;
    }

    setIsTesting(true);
    setTestResult(null);
    try {
      const res = await testAiByokConnection({
        apiKey: trimmedKey,
        baseUrl: resolvedBaseUrl,
        model: trimmedModel,
      });
      setTestResult(res);
    } catch (err) {
      setTestResult({
        ok: false,
        message: getErrorMessage(err) || 'Connection test failed.',
      });
    } finally {
      setIsTesting(false);
    }
  }, [draftApiKey, draftBaseUrl, draftModel, draftProvider]);

  const handleSave = useCallback(() => {
    const isNew = editorTarget === '__new__';
    const existing = !isNew && editorTarget ? savedProviders[editorTarget] : undefined;
    const trimmedName = draftName.trim();
    const trimmedModel = draftModel.trim();
    const trimmedBaseUrl = draftBaseUrl.trim();
    const trimmedApiKey = draftApiKey.trim();

    const validationError = validateProfileDraft({
      name: trimmedName,
      provider: draftProvider,
      model: trimmedModel,
      baseUrl: trimmedBaseUrl,
      apiKey: trimmedApiKey,
      hasSavedKey: Boolean(existing?.hasApiKey),
    });
    if (validationError) {
      toast.error(validationError);
      return;
    }

    const preset = PROVIDER_PRESETS[draftProvider] ?? PROVIDER_PRESETS.custom;
    const profileId = isNew ? createProfileId() : (editorTarget as string);

    mutateByok({
      payload: {
        id: profileId,
        name: trimmedName,
        provider: draftProvider,
        model: trimmedModel,
        baseUrl: draftProvider === 'custom' ? trimmedBaseUrl : preset.baseUrl,
        ...(trimmedApiKey ? { apiKey: trimmedApiKey } : {}),
        ...(savedList.length === 0 ? { enabled: true, setActive: true } : {}),
      },
      successMessage: isNew ? 'API key added' : 'API key updated',
    });
  }, [
    editorTarget,
    savedProviders,
    savedList.length,
    draftName,
    draftProvider,
    draftModel,
    draftBaseUrl,
    draftApiKey,
    mutateByok,
  ]);

  const handleRemove = useCallback(
    (profileId: string) => {
      mutateByok({
        payload: {
          id: profileId,
          clearApiKey: true,
        },
        successMessage: 'API key deleted',
      });
    },
    [mutateByok],
  );

  const editingProfile =
    editorTarget && editorTarget !== '__new__'
      ? savedProviders[editorTarget]
      : undefined;

  return (
    <div className="w-full max-w-3xl mx-auto p-4 sm:p-6 md:p-8 min-h-full flex flex-col">
      <div className="flex-1 flex flex-col space-y-4">
        <div className="pb-1 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="text-14 font-semibold text-foreground tracking-tight">
              Personal API keys
            </h3>
            <p className="text-12 text-muted-foreground mt-1">
              Add and switch between your own provider keys instead of using the default AI quota.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            {savedList.length > 0 && (
              <Switch
                checked={isByokEnabled}
                onCheckedChange={handleToggleGlobal}
                disabled={isSaving}
                aria-label="Use personal API keys"
              />
            )}
            <Button
              type="button"
              size="sm"
              disabled={isSaving}
              onClick={handleStartAdd}
              className="h-8 text-12 rounded-md"
            >
              Add key
            </Button>
          </div>
        </div>

        {savedList.length === 0 ? (
          <div className="flex-1 flex items-center justify-center pb-12">
            <WorkspaceEmptyState
              variant="ai"
              title="No API keys added"
              description="Using the default AI service. Add a personal key to route requests through your own provider account."
              isCompact
            />
          </div>
        ) : (
          <div className="divide-y divide-border">
            {savedList.map((profile) => {
              const preset = PROVIDER_PRESETS[profile.provider];
              const providerLabel = preset?.label ?? profile.provider;
              const displayTitle = profile.name?.trim() || providerLabel;
              const showProviderInSubtitle =
                displayTitle.toLowerCase() !== providerLabel.toLowerCase();
              const isDefault = activeProfileId === profile.id;

              return (
                <div key={profile.id} className="py-3.5">
                  <div className="flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <p className="text-13 font-medium text-foreground truncate">
                        {displayTitle}
                      </p>
                      <p className="text-12 text-muted-foreground mt-0.5 truncate">
                        {showProviderInSubtitle && `${providerLabel} · `}
                        {profile.model}
                        {profile.apiKeyHint && (
                          <>
                            {' · '}
                            <span className="font-mono text-muted-foreground/75">{profile.apiKeyHint}</span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      {isDefault && (
                        <span className="text-12 text-muted-foreground">Default</span>
                      )}
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon"
                            type="button"
                            disabled={isSaving}
                            aria-label={`Actions for ${displayTitle}`}
                            className="p-0 size-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer disabled:opacity-40 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                          >
                            <MoreHorizontal className="size-4" />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-40">
                          {!isDefault && (
                            <DropdownMenuItem
                              className="text-12 cursor-pointer"
                              onSelect={() => handleSetActive(profile.id)}
                            >
                              Set as default
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuItem
                            className="text-12 cursor-pointer"
                            onSelect={() => handleStartEdit(profile)}
                          >
                            Edit
                          </DropdownMenuItem>
                          <DropdownMenuItem
                            className="text-12 cursor-pointer text-destructive focus:text-destructive"
                            onSelect={() => handleRemove(profile.id)}
                          >
                            Delete
                          </DropdownMenuItem>
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <Dialog
        open={editorTarget !== null}
        onOpenChange={(open) => {
          if (!open && !isSaving) setEditorTarget(null);
        }}
      >
        <DialogContent className="sm:max-w-[460px]">
          <DialogHeader>
            <DialogTitle className="text-15 font-semibold">
              {editingProfile ? 'Edit API key' : 'Add API key'}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-3 py-1">
            <div className="space-y-1.5">
              <label htmlFor="byok-name" className="block text-12 font-medium text-foreground">
                Name
              </label>
              <Input
                id="byok-name"
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                placeholder="Enter a label for this key"
                autoComplete="new-password"
                className="h-8 text-12 bg-background"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label htmlFor="byok-provider" className="block text-12 font-medium text-foreground">
                  Provider
                </label>
                <Select value={draftProvider} onValueChange={handleProviderChange}>
                  <SelectTrigger
                    id="byok-provider"
                    size="sm"
                    className="w-full text-12 bg-background border border-border rounded-md cursor-pointer"
                  >
                    <SelectValue placeholder="Select provider" />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.values(PROVIDER_PRESETS).map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="byok-model" className="block text-12 font-medium text-foreground">
                  Model
                </label>
                <Input
                  id="byok-model"
                  value={draftModel}
                  onChange={(e) => setDraftModel(e.target.value)}
                  placeholder="Enter model ID"
                  autoComplete="new-password"
                  className="h-8 text-12 bg-background"
                />
              </div>
            </div>

            {draftProvider === 'custom' && (
              <div className="space-y-1.5">
                <label htmlFor="byok-baseurl" className="block text-12 font-medium text-foreground">
                  Base URL
                </label>
                <Input
                  id="byok-baseurl"
                  value={draftBaseUrl}
                  onChange={(e) => setDraftBaseUrl(e.target.value)}
                  placeholder="https://api.example.com/v1"
                  autoComplete="new-password"
                  className="h-8 text-12 bg-background"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="byok-key" className="block text-12 font-medium text-foreground">
                API key
              </label>
              <Input
                id="byok-key"
                type="password"
                value={draftApiKey}
                onChange={(e) => setDraftApiKey(e.target.value)}
                placeholder={
                  editingProfile?.hasApiKey
                    ? 'Leave blank to keep current key'
                    : 'Paste your API key'
                }
                autoComplete="new-password"
                className="h-8 text-12 bg-background font-mono"
              />
            </div>
            {testResult && (
              <p
                role="status"
                className={
                  testResult.ok
                    ? 'text-12 text-success bg-success/10 rounded-md px-2.5 py-1.5'
                    : 'text-12 text-destructive bg-destructive/10 rounded-md px-2.5 py-1.5'
                }
              >
                {testResult.message}
              </p>
            )}
          </div>

          <DialogFooter className="flex-row items-center justify-between sm:justify-between gap-2 pt-2">
            <div className="flex items-center gap-2">
              {editingProfile?.hasApiKey && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={isSaving || isTesting}
                  onClick={() => handleRemove(editingProfile.id)}
                  className="h-8 text-12 rounded-md text-destructive hover:text-destructive"
                >
                  Remove key
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isSaving || isTesting}
                onClick={() => void handleTestConnection()}
                className="h-8 text-12 rounded-md"
              >
                {isTesting ? 'Testing...' : 'Test connection'}
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                disabled={isSaving}
                onClick={() => setEditorTarget(null)}
                className="h-8 text-12 rounded-md"
              >
                Cancel
              </Button>
              <Button
                type="button"
                size="sm"
                disabled={isSaving}
                onClick={handleSave}
                className="h-8 text-12 rounded-md"
              >
                {isSaving ? 'Saving...' : 'Save'}
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default AiByokTab;
