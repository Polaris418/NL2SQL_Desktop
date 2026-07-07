import { useEffect, useMemo, useState } from 'react';
import { Brain, CheckCircle2, Cpu, KeyRound, RefreshCw, Save, Server, ShieldAlert, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { llmSettingsApi } from '../../api/client';
import type {
  LLMProfile,
  LLMProfileUpsert,
  LLMProvider,
  LLMProviderOption,
  LLMSettings,
} from '../../types/llm';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Switch } from '../ui/switch';

function getProviderOption(options: LLMProviderOption[], provider: LLMProvider) {
  return options.find((option) => option.id === provider) ?? null;
}

const text = {
  loadingFailed: '\u52a0\u8f7d\u6a21\u578b\u914d\u7f6e\u5931\u8d25\uff1a',
  modelNameRequired: '\u8bf7\u5148\u586b\u5199\u6a21\u578b\u540d\u79f0',
  saved: '\u6a21\u578b\u914d\u7f6e\u5df2\u4fdd\u5b58',
  updated: '\u6a21\u578b\u914d\u7f6e\u5df2\u66f4\u65b0',
  saveFailed: '\u4fdd\u5b58\u5931\u8d25\uff1a',
  apiKeyRequired: '\u8fd9\u4e2a Provider \u9700\u8981 API Key\uff0c\u8bf7\u5148\u586b\u5199\u540e\u518d\u6d4b\u8bd5\u3002',
  testOk: '\u6d4b\u8bd5\u6210\u529f\uff0c\u8017\u65f6 ',
  testFailed: '\u6d4b\u8bd5\u5931\u8d25\uff1a',
  deleted: '\u6a21\u578b\u914d\u7f6e\u5df2\u5220\u9664',
  deleteFailed: '\u5220\u9664\u5931\u8d25\uff1a',
  routingUpdated: '\u5df2\u66f4\u65b0\u4e3b\u7528\u4e0e\u5907\u7528\u6a21\u578b',
  routingFailed: '\u5207\u6362\u5931\u8d25\uff1a',
  unknownError: '\u672a\u77e5\u9519\u8bef',
  primary: '\u4e3b\u7528',
  fallback: '\u5907\u7528',
  thinking: '\u601d\u8003',
  thinkingMode: '\u601d\u8003\u6a21\u5f0f',
  toggleThinking: '\u5207\u6362\u601d\u8003\u6a21\u5f0f',
  autoProbeThinking: '\u540e\u7aef\u4f1a\u81ea\u52a8\u63a2\u6d4b thinking \u53c2\u6570\u652f\u6301\u60c5\u51b5\u3002',
  protocolNoThinking: '\u5f53\u524d\u534f\u8bae\u4e0d\u652f\u6301 thinking \u53c2\u6570\u3002',
  savedProfiles: '\u5df2\u4fdd\u5b58\u6a21\u578b\u914d\u7f6e',
  unset: '\u672a\u8bbe\u7f6e',
  autoFallback: '\u5931\u8d25\u65f6\u81ea\u52a8\u5207\u6362',
  configuredProviders: '\u5df2\u914d\u7f6e Provider',
  providersHint: '\u4e3a\u672c\u5730\u6a21\u578b\u3001\u4e91\u7aef\u6a21\u578b\u6216\u81ea\u5b9a\u4e49 OpenAI-compatible \u63a5\u53e3\u4fdd\u5b58\u591a\u5957\u914d\u7f6e\u3002',
  useDefaultUrl: '\u4f7f\u7528\u9ed8\u8ba4\u5730\u5740',
  noApiKey: '\u672a\u4fdd\u5b58 API Key',
  edit: '\u7f16\u8f91',
  noProfiles: '\u8fd8\u6ca1\u6709\u6a21\u578b\u914d\u7f6e\u3002\u5148\u5728\u53f3\u4fa7\u65b0\u589e\u4e00\u4e2a Provider\u3002',
  routing: '\u8def\u7531\u7b56\u7565',
  primaryModel: '\u4e3b\u7528\u6a21\u578b',
  fallbackModel: '\u5907\u7528\u6a21\u578b',
  selectPrimary: '\u9009\u62e9\u4e3b\u7528\u6a21\u578b',
  selectFallback: '\u9009\u62e9\u5907\u7528\u6a21\u578b',
  noFallback: '\u4e0d\u8bbe\u7f6e\u5907\u7528\u6a21\u578b',
  routingNote: '\u4e3b\u7528\u6a21\u578b\u8bf7\u6c42\u5931\u8d25\u65f6\uff0c\u540e\u7aef\u4f1a\u5c1d\u8bd5\u5907\u7528\u6a21\u578b\uff0c\u5c3d\u91cf\u4e0d\u4e2d\u65ad NL2SQL \u751f\u6210\u6d41\u7a0b\u3002',
  editProfile: '\u7f16\u8f91\u6a21\u578b\u914d\u7f6e',
  newProfile: '\u65b0\u589e\u6a21\u578b\u914d\u7f6e',
  formHint: '\u652f\u6301\u4e91\u7aef API\u3001\u672c\u5730 Ollama \u6216\u81ea\u5b9a\u4e49 OpenAI-compatible endpoint\u3002',
  configName: '\u914d\u7f6e\u540d\u79f0',
  configPlaceholder: '\u4f8b\u5982\uff1aOllama \u672c\u5730 / OpenAI \u5907\u7528',
  modelName: '\u6a21\u578b\u540d\u79f0',
  modelPlaceholder: '\u4f8b\u5982\uff1agpt-4o-mini / llama3.1',
  keepApiKey: '\u7559\u7a7a\u5219\u7ee7\u7eed\u4f7f\u7528\u5df2\u4fdd\u5b58\u7684 API Key',
  newApiKey: '\u8f93\u5165\u65b0\u7684 API Key',
  providerNeedsKey: '\u8be5 Provider \u9700\u8981 API Key\u3002',
  providerOptionalKey: '\u8be5 Provider \u53ef\u4ee5\u4e0d\u586b\u5199 API Key\u3002',
  testConnection: '\u6d4b\u8bd5\u8fde\u63a5',
  updateConfig: '\u66f4\u65b0\u914d\u7f6e',
  saveConfig: '\u4fdd\u5b58\u914d\u7f6e',
  cancelEdit: '\u53d6\u6d88\u7f16\u8f91',
};

const emptyForm = {
  id: undefined as string | undefined,
  display_name: '',
  provider: 'nvidia' as LLMProvider,
  model: '',
  base_url: '',
  api_key: '',
  thinking_enabled: false,
};

export function LLMSettingsPage() {
  const [settings, setSettings] = useState<LLMSettings | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [isUpdatingRouting, setIsUpdatingRouting] = useState(false);

  const loadSettings = async () => {
    setIsLoading(true);
    try {
      const data = await llmSettingsApi.get();
      setSettings(data);
      const firstProvider = data.providers[0];
      setForm((current) => ({
        ...current,
        provider: current.provider || firstProvider?.id || 'nvidia',
        model: current.model || firstProvider?.default_model || '',
        base_url: current.base_url || firstProvider?.default_base_url || '',
        display_name: current.display_name || firstProvider?.label || '',
      }));
    } catch (error: any) {
      toast.error(text.loadingFailed + (error?.message || text.unknownError));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadSettings();
  }, []);

  const providerOption = useMemo(
    () => (settings ? getProviderOption(settings.providers, form.provider) : null),
    [settings, form.provider],
  );
  const supportsThinkingMode = Boolean(providerOption?.capabilities?.thinking);
  const profiles = settings?.profiles ?? [];

  const setProvider = (provider: LLMProvider) => {
    const option = settings ? getProviderOption(settings.providers, provider) : null;
    setForm((current) => ({
      ...current,
      provider,
      model: option?.default_model ?? current.model,
      base_url: option?.default_base_url ?? current.base_url,
      display_name: current.display_name || option?.label || '',
    }));
  };

  const buildPayload = (): LLMProfileUpsert => ({
    id: form.id,
    display_name: form.display_name.trim() || providerOption?.label || form.provider,
    provider: form.provider,
    model: form.model.trim(),
    base_url: form.base_url.trim() || null,
    api_key: form.api_key.trim() || undefined,
    thinking_enabled: supportsThinkingMode ? form.thinking_enabled : false,
  });

  const resetForm = () => {
    const firstProvider = settings?.providers[0];
    setForm({
      ...emptyForm,
      provider: firstProvider?.id || 'nvidia',
      model: firstProvider?.default_model || '',
      base_url: firstProvider?.default_base_url || '',
      display_name: firstProvider?.label || '',
    });
  };

  const handleSave = async () => {
    if (!form.model.trim()) {
      toast.error(text.modelNameRequired);
      return;
    }
    setIsSaving(true);
    try {
      const data = await llmSettingsApi.upsertProfile(buildPayload());
      setSettings(data);
      toast.success(form.id ? text.updated : text.saved);
      resetForm();
    } catch (error: any) {
      toast.error(text.saveFailed + (error?.message || text.unknownError));
    } finally {
      setIsSaving(false);
    }
  };

  const handleTest = async () => {
    if (providerOption?.api_key_required && !form.api_key.trim() && !form.id) {
      toast.error(text.apiKeyRequired);
      return;
    }
    setIsTesting(true);
    try {
      const result = await llmSettingsApi.test(buildPayload());
      if (result.success) {
        toast.success(text.testOk + Math.round(result.latency_ms) + 'ms');
      } else {
        toast.error(result.message);
      }
    } catch (error: any) {
      toast.error(text.testFailed + (error?.message || text.unknownError));
    } finally {
      setIsTesting(false);
    }
  };

  const handleSelectProfile = (profile: LLMProfile) => {
    setForm({
      id: profile.id,
      display_name: profile.display_name,
      provider: profile.provider,
      model: profile.model,
      base_url: profile.base_url ?? '',
      api_key: '',
      thinking_enabled: profile.thinking_enabled,
    });
  };

  const handleDeleteProfile = async (profileId: string) => {
    try {
      const data = await llmSettingsApi.removeProfile(profileId);
      setSettings(data);
      if (form.id === profileId) {
        resetForm();
      }
      toast.success(text.deleted);
    } catch (error: any) {
      toast.error(text.deleteFailed + (error?.message || text.unknownError));
    }
  };

  const handleRoutingChange = async (primaryProfileId: string, fallbackProfileId?: string | null) => {
    setIsUpdatingRouting(true);
    try {
      const data = await llmSettingsApi.updateRouting({
        primary_profile_id: primaryProfileId,
        fallback_profile_id: fallbackProfileId || null,
      });
      setSettings(data);
      toast.success(text.routingUpdated);
    } catch (error: any) {
      toast.error(text.routingFailed + (error?.message || text.unknownError));
    } finally {
      setIsUpdatingRouting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex h-full items-center justify-center">
        <RefreshCw className="h-6 w-6 animate-spin text-zinc-500" />
      </div>
    );
  }

  return (
    <div className="h-full overflow-auto bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 p-4">
        <section className="grid gap-3 md:grid-cols-3">
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-zinc-500">
              <Cpu className="h-3.5 w-3.5 text-zinc-800" />
              Profiles
            </div>
            <div className="mt-2 text-2xl font-semibold text-zinc-950">{profiles.length}</div>
            <div className="text-xs text-zinc-500">{text.savedProfiles}</div>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3">
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-500">Primary</div>
            <div className="mt-2 truncate text-lg font-semibold text-zinc-950">
              {profiles.find((profile) => profile.id === settings?.active_profile_id)?.display_name ?? text.unset}
            </div>
            <div className="text-xs text-zinc-500">Primary Provider</div>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3">
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-500">Fallback</div>
            <div className="mt-2 truncate text-lg font-semibold text-zinc-950">
              {profiles.find((profile) => profile.id === settings?.fallback_profile_id)?.display_name ?? text.unset}
            </div>
            <div className="text-xs text-zinc-500">{text.autoFallback}</div>
          </div>
        </section>

        <div className="grid gap-3 xl:grid-cols-[1fr_0.95fr] xl:items-start">
          <section className="rounded-lg border border-zinc-200 bg-white">
            <div className="border-b border-zinc-200 px-4 py-3">
              <div className="text-sm font-semibold text-zinc-950">{text.configuredProviders}</div>
              <p className="mt-1 text-xs text-zinc-500">{text.providersHint}</p>
            </div>

            <div className="space-y-2 p-3">
              {profiles.length ? (
                profiles.map((profile) => {
                  const isPrimary = settings?.active_profile_id === profile.id;
                  const isFallback = settings?.fallback_profile_id === profile.id;
                  return (
                    <div key={profile.id} className="rounded-md border border-zinc-200 p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="font-semibold text-zinc-950">{profile.display_name}</div>
                            {isPrimary && <Badge className="rounded bg-zinc-950 text-white hover:bg-zinc-950">{text.primary}</Badge>}
                            {isFallback && <Badge variant="outline" className="rounded border-zinc-200 bg-zinc-50">{text.fallback}</Badge>}
                            {profile.thinking_enabled && (
                              <Badge variant="outline" className="rounded border-violet-200 bg-violet-50 text-violet-700">
                                {text.thinking}
                              </Badge>
                            )}
                          </div>
                          <div className="mt-1 text-sm text-zinc-600">
                            {profile.provider} / {profile.model}
                          </div>
                          <div className="mt-1 truncate text-xs text-zinc-500">{profile.base_url || text.useDefaultUrl}</div>
                          <div className="mt-1 text-xs text-zinc-500">
                            {profile.api_key_masked ? `Key: ${profile.api_key_masked}` : text.noApiKey}
                          </div>
                        </div>
                        <div className="flex shrink-0 gap-1">
                          <Button variant="outline" size="sm" className="h-8 rounded-md" onClick={() => handleSelectProfile(profile)}>
                            {text.edit}
                          </Button>
                          <Button variant="ghost" size="icon" className="h-8 w-8 rounded-md" onClick={() => void handleDeleteProfile(profile.id)}>
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })
              ) : (
                <div className="rounded-md border border-dashed border-zinc-200 p-5 text-sm text-zinc-500">
                  {text.noProfiles}
                </div>
              )}

              {profiles.length > 0 && (
                <div className="rounded-md border border-zinc-200 bg-zinc-50 p-3">
                  <div className="flex items-center gap-2 text-sm font-semibold text-zinc-950">
                    <CheckCircle2 className="h-4 w-4" />
                    {text.routing}
                  </div>
                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label>{text.primaryModel}</Label>
                      <Select
                        value={settings?.active_profile_id || undefined}
                        onValueChange={(value) => void handleRoutingChange(value, settings?.fallback_profile_id)}
                        disabled={isUpdatingRouting}
                      >
                        <SelectTrigger className="h-9 rounded-md border-zinc-200 bg-white">
                          <SelectValue placeholder={text.selectPrimary} />
                        </SelectTrigger>
                        <SelectContent>
                          {profiles.map((profile) => (
                            <SelectItem key={profile.id} value={profile.id}>
                              {profile.display_name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>{text.fallbackModel}</Label>
                      <Select
                        value={settings?.fallback_profile_id || 'none'}
                        onValueChange={(value) =>
                          void handleRoutingChange(settings?.active_profile_id || profiles[0].id, value === 'none' ? null : value)
                        }
                        disabled={isUpdatingRouting}
                      >
                        <SelectTrigger className="h-9 rounded-md border-zinc-200 bg-white">
                          <SelectValue placeholder={text.selectFallback} />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">{text.noFallback}</SelectItem>
                          {profiles
                            .filter((profile) => profile.id !== settings?.active_profile_id)
                            .map((profile) => (
                              <SelectItem key={profile.id} value={profile.id}>
                                {profile.display_name}
                              </SelectItem>
                            ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="mt-3 flex items-start gap-2 rounded-md border border-zinc-200 bg-white px-3 py-2 text-xs text-zinc-600">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-zinc-500" />
                    {text.routingNote}
                  </div>
                </div>
              )}
            </div>
          </section>

          <section className="rounded-lg border border-zinc-200 bg-white">
            <div className="border-b border-zinc-200 px-4 py-3">
              <div className="text-sm font-semibold text-zinc-950">{form.id ? text.editProfile : text.newProfile}</div>
              <p className="mt-1 text-xs text-zinc-500">{text.formHint}</p>
            </div>

            <div className="space-y-3 p-4">
              <div className="space-y-1.5">
                <Label>{text.configName}</Label>
                <Input
                  value={form.display_name}
                  onChange={(event) => setForm((current) => ({ ...current, display_name: event.target.value }))}
                  placeholder={text.configPlaceholder}
                  className="h-9 rounded-md border-zinc-200 bg-zinc-50 text-sm"
                />
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Provider</Label>
                  <Select value={form.provider} onValueChange={(value) => setProvider(value as LLMProvider)}>
                    <SelectTrigger className="h-9 rounded-md border-zinc-200 bg-zinc-50">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {settings?.providers.map((option) => (
                        <SelectItem key={option.id} value={option.id}>
                          {option.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>{text.modelName}</Label>
                  <Input
                    value={form.model}
                    onChange={(event) => setForm((current) => ({ ...current, model: event.target.value }))}
                    placeholder={text.modelPlaceholder}
                    className="h-9 rounded-md border-zinc-200 bg-zinc-50 text-sm"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="flex items-center gap-2">
                  <Server className="h-4 w-4" />
                  Base URL
                </Label>
                <Input
                  value={form.base_url}
                  onChange={(event) => setForm((current) => ({ ...current, base_url: event.target.value }))}
                  placeholder={providerOption?.default_base_url ?? 'https://your-endpoint/v1'}
                  className="h-9 rounded-md border-zinc-200 bg-zinc-50 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="flex items-center gap-2">
                  <KeyRound className="h-4 w-4" />
                  API Key
                </Label>
                <Input
                  type="password"
                  value={form.api_key}
                  onChange={(event) => setForm((current) => ({ ...current, api_key: event.target.value }))}
                  placeholder={form.id ? text.keepApiKey : text.newApiKey}
                  className="h-9 rounded-md border-zinc-200 bg-zinc-50 text-sm"
                />
                <p className="text-xs text-zinc-500">
                  {providerOption?.api_key_required ? text.providerNeedsKey : text.providerOptionalKey}
                </p>
              </div>

              <div className="rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2">
                <div className="flex items-center justify-between gap-3">
                  <Label className="flex items-center gap-2 text-sm font-medium text-zinc-900">
                    <Brain className="h-4 w-4" />
                    {text.thinkingMode}
                  </Label>
                  <Switch
                    checked={supportsThinkingMode && form.thinking_enabled}
                    disabled={!supportsThinkingMode}
                    onCheckedChange={(checked) => setForm((current) => ({ ...current, thinking_enabled: checked }))}
                    aria-label={text.toggleThinking}
                  />
                </div>
                <p className="mt-1 text-xs text-zinc-500">
                  {supportsThinkingMode ? text.autoProbeThinking : text.protocolNoThinking}
                </p>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <Button onClick={() => void handleTest()} disabled={isTesting} variant="outline" className="h-9 rounded-md">
                  {isTesting ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <Server className="mr-2 h-4 w-4" />}
                  {text.testConnection}
                </Button>
                <Button onClick={() => void handleSave()} disabled={isSaving} className="h-9 rounded-md bg-zinc-950 text-white hover:bg-zinc-800">
                  {isSaving ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                  {form.id ? text.updateConfig : text.saveConfig}
                </Button>
                {form.id && (
                  <Button variant="ghost" onClick={resetForm} className="h-9 rounded-md">
                    {text.cancelEdit}
                  </Button>
                )}
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
