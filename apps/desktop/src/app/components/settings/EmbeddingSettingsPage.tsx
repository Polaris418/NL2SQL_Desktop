import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, KeyRound, RefreshCw, Save, Server, ShieldAlert, Trash2, Waypoints } from 'lucide-react';
import { toast } from 'sonner';
import { embeddingSettingsApi } from '../../api/client';
import type {
  EmbeddingProfile,
  EmbeddingProfileUpsert,
  EmbeddingProvider,
  EmbeddingProviderOption,
  EmbeddingSettings,
} from '../../types/embedding';
import { Button } from '../ui/button';
import { Label } from '../ui/label';
import { Input } from '../ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Badge } from '../ui/badge';

type EmbeddingForm = {
  id?: string;
  display_name: string;
  provider: EmbeddingProvider;
  model: string;
  base_url: string;
  api_key: string;
  dimensions: string;
  timeout_seconds: string;
};

const emptyForm: EmbeddingForm = {
  display_name: '',
  provider: 'openai',
  model: '',
  base_url: '',
  api_key: '',
  dimensions: '',
  timeout_seconds: '15',
};

function getProviderOption(options: EmbeddingProviderOption[], provider: EmbeddingProvider) {
  return options.find((option) => option.id === provider) ?? null;
}

function providerNeedsEndpoint(provider: EmbeddingProvider) {
  return !['local', 'fallback'].includes(provider);
}

export function EmbeddingSettingsPage() {
  const [settings, setSettings] = useState<EmbeddingSettings | null>(null);
  const [form, setForm] = useState<EmbeddingForm>(emptyForm);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isTesting, setIsTesting] = useState(false);
  const [isUpdatingRouting, setIsUpdatingRouting] = useState(false);

  const providerOption = useMemo(
    () => (settings ? getProviderOption(settings.providers, form.provider) : null),
    [settings, form.provider],
  );

  const applyDefaultProvider = (data: EmbeddingSettings, current: EmbeddingForm): EmbeddingForm => {
    const firstProvider = data.providers[0];
    return {
      ...current,
      provider: current.provider || firstProvider?.id || 'openai',
      model: current.model || firstProvider?.default_model || '',
      base_url: current.base_url || firstProvider?.default_base_url || '',
      display_name: current.display_name || firstProvider?.label || '',
    };
  };

  const loadSettings = async () => {
    setIsLoading(true);
    try {
      const data = await embeddingSettingsApi.get();
      setSettings(data);
      setForm((current) => applyDefaultProvider(data, current));
    } catch (error: any) {
      toast.error(`加载 Embedding 配置失败：${error?.message || '未知错误'}`);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadSettings();
  }, []);

  const resetForm = (nextSettings = settings) => {
    const firstProvider = nextSettings?.providers[0];
    setForm({
      ...emptyForm,
      provider: firstProvider?.id || 'openai',
      model: firstProvider?.default_model || '',
      base_url: firstProvider?.default_base_url || '',
      display_name: firstProvider?.label || '',
    });
  };

  const setProvider = (provider: EmbeddingProvider) => {
    const option = settings ? getProviderOption(settings.providers, provider) : null;
    setForm((current) => ({
      ...current,
      provider,
      model: option?.default_model ?? current.model,
      base_url: option?.default_base_url ?? '',
      display_name: current.display_name || option?.label || '',
      api_key: providerNeedsEndpoint(provider) ? current.api_key : '',
      dimensions: provider === 'fallback' ? current.dimensions || '384' : current.dimensions,
    }));
  };

  const buildPayload = (): EmbeddingProfileUpsert => ({
    id: form.id,
    display_name: form.display_name.trim() || providerOption?.label || form.provider,
    provider: form.provider,
    model: form.model.trim(),
    base_url: form.base_url.trim() || null,
    api_key: form.api_key.trim() || undefined,
    dimensions: form.dimensions.trim() ? Number(form.dimensions) : null,
    timeout_seconds: form.timeout_seconds.trim() ? Number(form.timeout_seconds) : 15,
  });

  const validateForm = () => {
    if (!form.model.trim()) {
      toast.error('请先填写模型名称');
      return false;
    }
    if (providerNeedsEndpoint(form.provider) && !form.base_url.trim() && !providerOption?.default_base_url) {
      toast.error('请填写 Embedding API Base URL');
      return false;
    }
    if (form.dimensions.trim() && Number(form.dimensions) <= 0) {
      toast.error('向量维度必须大于 0');
      return false;
    }
    if (form.timeout_seconds.trim() && Number(form.timeout_seconds) < 0.5) {
      toast.error('超时时间不能小于 0.5 秒');
      return false;
    }
    return true;
  };

  const handleSave = async () => {
    if (!validateForm()) {
      return;
    }
    setIsSaving(true);
    try {
      const data = await embeddingSettingsApi.upsertProfile(buildPayload());
      setSettings(data);
      toast.success(form.id ? 'Embedding 配置已更新' : 'Embedding 配置已保存');
      resetForm(data);
    } catch (error: any) {
      toast.error(`保存失败：${error?.message || '未知错误'}`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleTest = async () => {
    if (!validateForm()) {
      return;
    }
    if (providerOption?.api_key_required && !form.api_key.trim() && !form.id) {
      toast.error('这个 Provider 需要 API Key，请先填写后再测试');
      return;
    }
    setIsTesting(true);
    try {
      const result = await embeddingSettingsApi.test(buildPayload());
      if (result.success) {
        toast.success(`测试成功：${result.dimensions ?? '-'} 维，耗时 ${Math.round(result.latency_ms)}ms`);
      } else {
        toast.error(result.message);
      }
    } catch (error: any) {
      toast.error(`测试失败：${error?.message || '未知错误'}`);
    } finally {
      setIsTesting(false);
    }
  };

  const handleSelectProfile = (profile: EmbeddingProfile) => {
    setForm({
      id: profile.id,
      display_name: profile.display_name,
      provider: profile.provider,
      model: profile.model,
      base_url: profile.base_url ?? '',
      api_key: '',
      dimensions: profile.dimensions ? String(profile.dimensions) : '',
      timeout_seconds: profile.timeout_seconds ? String(profile.timeout_seconds) : '15',
    });
  };

  const handleDeleteProfile = async (profileId: string) => {
    const confirmed = window.confirm('删除后会切回默认 Embedding 配置，确定删除吗？');
    if (!confirmed) {
      return;
    }
    try {
      const data = await embeddingSettingsApi.removeProfile(profileId);
      setSettings(data);
      if (form.id === profileId) {
        resetForm(data);
      }
      toast.success('Embedding 配置已删除');
    } catch (error: any) {
      toast.error(`删除失败：${error?.message || '未知错误'}`);
    }
  };

  const handleRoutingChange = async (activeProfileId: string | null) => {
    setIsUpdatingRouting(true);
    try {
      const data = await embeddingSettingsApi.updateRouting({ active_profile_id: activeProfileId });
      setSettings(data);
      toast.success(activeProfileId ? '已切换当前 Embedding Provider' : '已切换为默认 Embedding');
    } catch (error: any) {
      toast.error(`切换失败：${error?.message || '未知错误'}`);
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

  const profiles = settings?.profiles ?? [];
  const activeProfile = profiles.find((profile) => profile.id === settings?.active_profile_id);
  const endpointDisabled = !providerNeedsEndpoint(form.provider);

  return (
    <div className="h-full overflow-auto bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-3 p-4">
        <section className="grid gap-3 md:grid-cols-3">
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase text-zinc-500">
              <Waypoints className="h-3.5 w-3.5 text-zinc-800" />
              Profiles
            </div>
            <div className="mt-2 text-2xl font-semibold text-zinc-950">{profiles.length}</div>
            <div className="text-xs text-zinc-500">已保存的 Embedding 配置</div>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3">
            <div className="text-xs font-semibold uppercase text-zinc-500">Active</div>
            <div className="mt-2 truncate text-lg font-semibold text-zinc-950">
              {activeProfile?.display_name ?? '默认后端'}
            </div>
            <div className="truncate text-xs text-zinc-500">{settings?.active_backend ?? 'unknown'}</div>
          </div>
          <div className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3">
            <div className="text-xs font-semibold uppercase text-amber-700">Index</div>
            <div className="mt-2 text-sm font-semibold text-amber-900">切换模型后建议重建 RAG 索引</div>
            <div className="text-xs text-amber-700">向量维度变化会导致旧向量不可复用</div>
          </div>
        </section>

        <div className="grid gap-3 xl:grid-cols-[1fr_0.95fr] xl:items-start">
          <section className="rounded-lg border border-zinc-200 bg-white">
            <div className="border-b border-zinc-200 px-4 py-3">
              <div className="text-sm font-semibold text-zinc-950">已配置 Embedding Provider</div>
              <p className="mt-1 text-xs text-zinc-500">用于 Schema RAG 和文档知识库的向量化。</p>
            </div>

            <div className="space-y-2 p-3">
              <div className="rounded-md border border-zinc-200 bg-zinc-50 p-3">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <div className="font-semibold text-zinc-950">默认后端</div>
                    <div className="mt-1 text-xs text-zinc-500">按后端环境配置使用本地模型或 deterministic fallback。</div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 rounded-md"
                    disabled={isUpdatingRouting || !settings?.active_profile_id}
                    onClick={() => void handleRoutingChange(null)}
                  >
                    使用默认
                  </Button>
                </div>
              </div>

              {profiles.length ? (
                profiles.map((profile) => {
                  const isActive = settings?.active_profile_id === profile.id;
                  return (
                    <div key={profile.id} className="rounded-md border border-zinc-200 p-3">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <div className="font-semibold text-zinc-950">{profile.display_name}</div>
                            {isActive && <Badge className="rounded bg-zinc-950 text-white hover:bg-zinc-950">当前</Badge>}
                          </div>
                          <div className="mt-1 text-sm text-zinc-600">
                            {profile.provider} / {profile.model}
                          </div>
                          <div className="mt-1 truncate text-xs text-zinc-500">{profile.base_url || '使用默认地址'}</div>
                          <div className="mt-1 text-xs text-zinc-500">
                            {profile.dimensions ? `${profile.dimensions} 维` : '维度自动检测'}
                            {' · '}
                            {profile.api_key_masked ? `Key: ${profile.api_key_masked}` : '未保存 API Key'}
                          </div>
                        </div>
                        <div className="flex shrink-0 gap-1">
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 rounded-md"
                            onClick={() => void handleRoutingChange(profile.id)}
                            disabled={isActive || isUpdatingRouting}
                          >
                            启用
                          </Button>
                          <Button variant="outline" size="sm" className="h-8 rounded-md" onClick={() => handleSelectProfile(profile)}>
                            编辑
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
                  还没有外接 Embedding 配置。先在右侧新增一个 Provider。
                </div>
              )}

              <div className="flex items-start gap-2 rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                保存或切换 Embedding 后，运行中的服务会立即使用新配置。已有向量索引不会自动重建，需要到 RAG 页面手动重建。
              </div>
            </div>
          </section>

          <section className="rounded-lg border border-zinc-200 bg-white">
            <div className="border-b border-zinc-200 px-4 py-3">
              <div className="text-sm font-semibold text-zinc-950">{form.id ? '编辑 Embedding 配置' : '新增 Embedding 配置'}</div>
              <p className="mt-1 text-xs text-zinc-500">支持 OpenAI-compatible /embeddings API、本地 sentence-transformers 和 fallback。</p>
            </div>

            <div className="space-y-3 p-4">
              <div className="space-y-1.5">
                <Label>配置名称</Label>
                <Input
                  value={form.display_name}
                  onChange={(event) => setForm((current) => ({ ...current, display_name: event.target.value }))}
                  placeholder="例如：OpenAI Embedding / Ollama 本地"
                  className="h-9 rounded-md border-zinc-200 bg-zinc-50 text-sm"
                />
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Provider</Label>
                  <Select value={form.provider} onValueChange={(value) => setProvider(value as EmbeddingProvider)}>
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
                  <Label>模型名称</Label>
                  <Input
                    value={form.model}
                    onChange={(event) => setForm((current) => ({ ...current, model: event.target.value }))}
                    placeholder="例如：text-embedding-3-small"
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
                  disabled={endpointDisabled}
                  className="h-9 rounded-md border-zinc-200 bg-zinc-50 text-sm"
                />
              </div>

              <div className="grid gap-3 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>维度（可选）</Label>
                  <Input
                    type="number"
                    value={form.dimensions}
                    onChange={(event) => setForm((current) => ({ ...current, dimensions: event.target.value }))}
                    placeholder="自动检测"
                    className="h-9 rounded-md border-zinc-200 bg-zinc-50 text-sm"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>超时秒数</Label>
                  <Input
                    type="number"
                    value={form.timeout_seconds}
                    onChange={(event) => setForm((current) => ({ ...current, timeout_seconds: event.target.value }))}
                    className="h-9 rounded-md border-zinc-200 bg-zinc-50 text-sm"
                  />
                </div>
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
                  placeholder={form.id ? '留空则继续使用已保存的 API Key' : '输入新的 API Key'}
                  disabled={endpointDisabled}
                  className="h-9 rounded-md border-zinc-200 bg-zinc-50 text-sm"
                />
                <p className="text-xs text-zinc-500">
                  {providerOption?.api_key_required ? '该 Provider 需要 API Key。' : '该 Provider 可以不填写 API Key。'}
                </p>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <Button onClick={() => void handleTest()} disabled={isTesting} variant="outline" className="h-9 rounded-md">
                  {isTesting ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <Server className="mr-2 h-4 w-4" />}
                  测试
                </Button>
                <Button onClick={() => void handleSave()} disabled={isSaving} className="h-9 rounded-md bg-zinc-950 text-white hover:bg-zinc-800">
                  {isSaving ? <RefreshCw className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                  {form.id ? '更新配置' : '保存配置'}
                </Button>
                {form.id && (
                  <Button variant="ghost" onClick={() => resetForm()} className="h-9 rounded-md">
                    取消编辑
                  </Button>
                )}
              </div>

              <div className="flex items-start gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs text-zinc-600">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-zinc-900" />
                测试会调用 /embeddings 并读取返回向量维度。测试成功不代表旧索引已重建。
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
