import { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock3,
  Database,
  Layers3,
  ListChecks,
  RefreshCcw,
  RotateCcw,
  SearchCheck,
  ShieldCheck,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { useConnectionStore } from '../../store/connectionStore';
import type { RAGIndexHealthDetail, RAGIndexJob, RAGIndexState } from '../../types/rag';
import { Button } from '../ui/button';

type BuildProgress = {
  stage?: string;
  progress?: number;
  message?: string;
  updated_at?: string;
  table_count?: number;
  vector_count?: number;
  changed_tables?: string[];
  tables_to_index?: string[];
  skipped_tables?: string[];
  error_message?: string;
};

const BUILD_STAGES = [
  { key: 'load_schema', label: '读取 Schema', description: '读取或刷新数据库结构缓存' },
  { key: 'detect_changes', label: '计算变更', description: '生成 schema fingerprint 并识别变更表' },
  { key: 'prepare_index', label: '准备索引', description: '整理待索引表、跳过表和增量计划' },
  { key: 'embedding_index', label: '向量写入', description: '调用 Embedding 并写入向量索引' },
  { key: 'commit', label: '提交快照', description: '提交新索引状态并更新健康信息' },
] as const;

function formatTime(value?: string | null) {
  if (!value) {
    return '暂无';
  }
  try {
    return new Date(value).toLocaleString('zh-CN', {
      month: 'numeric',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return value;
  }
}

function formatDuration(value?: number | null) {
  if (!value) {
    return '暂无';
  }
  if (value < 1000) {
    return `${Math.round(value)}ms`;
  }
  return `${(value / 1000).toFixed(1)}s`;
}

function getStatusTone(status?: string) {
  switch (status) {
    case 'ready':
    case 'completed':
    case 'healthy':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700';
    case 'indexing':
    case 'running':
    case 'degraded':
      return 'border-amber-200 bg-amber-50 text-amber-700';
    case 'failed':
    case 'unhealthy':
      return 'border-rose-200 bg-rose-50 text-rose-700';
    default:
      return 'border-zinc-200 bg-zinc-100 text-zinc-600';
  }
}

function getIndexStatusLabel(status?: string) {
  switch (status) {
    case 'ready':
      return '已构建';
    case 'indexing':
      return '构建中';
    case 'failed':
      return '构建失败';
    default:
      return '待构建';
  }
}

function getBuildProgress(health?: RAGIndexHealthDetail, state?: RAGIndexState): BuildProgress {
  const raw = health?.async_snapshot?.build_progress;
  const progress = raw && typeof raw === 'object' ? (raw as BuildProgress) : null;
  if (progress) {
    return progress;
  }
  if (state?.index_status === 'ready') {
    return { stage: 'completed', progress: 100, message: 'RAG 索引已构建完成', updated_at: state.last_completed_at ?? state.updated_at };
  }
  if (state?.index_status === 'indexing') {
    return { stage: 'embedding_index', progress: 60, message: '后台正在构建索引', updated_at: state.last_started_at ?? state.updated_at };
  }
  if (state?.index_status === 'failed') {
    return { stage: 'failed', progress: 100, message: state.last_error ?? 'RAG 索引构建失败', updated_at: state.updated_at };
  }
  return { stage: 'pending', progress: 0, message: '等待构建 RAG 索引', updated_at: state?.updated_at };
}

function getStageState(stageKey: string, progress: BuildProgress, state?: RAGIndexState) {
  if (progress.stage === 'failed') {
    const currentIndex = BUILD_STAGES.findIndex((stage) => stage.key === stageKey);
    const failedIndex = Math.max(0, BUILD_STAGES.findIndex((stage) => stage.key === 'embedding_index'));
    if (currentIndex === failedIndex) {
      return 'failed';
    }
  }
  if (progress.stage === 'completed' || state?.index_status === 'ready') {
    return 'done';
  }
  const activeIndex = BUILD_STAGES.findIndex((stage) => stage.key === progress.stage);
  const stageIndex = BUILD_STAGES.findIndex((stage) => stage.key === stageKey);
  if (activeIndex < 0) {
    return 'pending';
  }
  if (stageIndex < activeIndex) {
    return 'done';
  }
  if (stageIndex === activeIndex) {
    return 'active';
  }
  return 'pending';
}

function getPayloadList(job: RAGIndexJob | undefined | null, key: string): string[] {
  const value = job?.payload?.[key];
  return Array.isArray(value) ? value.map(String) : [];
}

function getProgressList(progress: BuildProgress, key: 'changed_tables' | 'tables_to_index' | 'skipped_tables') {
  const value = progress[key];
  return Array.isArray(value) ? value.map(String) : [];
}

function ProgressBar({ value }: { value: number }) {
  const safeValue = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  return (
    <div className="h-2 w-full overflow-hidden rounded bg-zinc-100">
      <div className="h-full rounded bg-zinc-950 transition-all duration-500" style={{ width: `${safeValue}%` }} />
    </div>
  );
}

function StageIcon({ state }: { state: string }) {
  if (state === 'done') {
    return <CheckCircle2 className="h-4 w-4 text-emerald-600" />;
  }
  if (state === 'failed') {
    return <XCircle className="h-4 w-4 text-rose-600" />;
  }
  if (state === 'active') {
    return <RefreshCcw className="h-4 w-4 animate-spin text-amber-600" />;
  }
  return <Clock3 className="h-4 w-4 text-zinc-400" />;
}

export function RAGStatusPage() {
  const {
    connections,
    activeConnectionId,
    ragIndexStates,
    ragHealthDetails,
    ragTelemetryDashboard,
    fetchConnections,
    fetchRagStates,
    fetchRagHealth,
    rebuildRagIndex,
    setActiveConnection,
  } = useConnectionStore();
  const [selectedConnectionId, setSelectedConnectionId] = useState('');
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isForceRebuilding, setIsForceRebuilding] = useState(false);

  useEffect(() => {
    void Promise.all([fetchConnections(), fetchRagStates()]);
  }, [fetchConnections, fetchRagStates]);

  useEffect(() => {
    if (!selectedConnectionId) {
      const fallbackId = activeConnectionId ?? connections[0]?.id ?? '';
      if (fallbackId) {
        setSelectedConnectionId(fallbackId);
      }
    }
  }, [activeConnectionId, connections, selectedConnectionId]);

  useEffect(() => {
    if (selectedConnectionId) {
      void fetchRagHealth(selectedConnectionId);
    }
  }, [selectedConnectionId, fetchRagHealth]);

  const activeConnection = useMemo(
    () => connections.find((connection) => connection.id === selectedConnectionId) ?? null,
    [connections, selectedConnectionId],
  );
  const statusList = useMemo(() => Object.values(ragIndexStates), [ragIndexStates]);
  const activeState = selectedConnectionId ? ragIndexStates[selectedConnectionId] : undefined;
  const activeHealth = selectedConnectionId ? ragHealthDetails[selectedConnectionId] : undefined;
  const activeProgress = getBuildProgress(activeHealth, activeState);
  const latestJobs = activeHealth?.latest_jobs ?? [];
  const currentJob = activeHealth?.current_job ?? latestJobs.find((job) => job.status === 'running') ?? null;
  const readyCount = statusList.filter((item) => item.index_status === 'ready').length;
  const indexingCount = statusList.filter((item) => item.index_status === 'indexing').length;
  const failedCount = statusList.filter((item) => item.index_status === 'failed').length;

  const changedTables = getProgressList(activeProgress, 'changed_tables').length
    ? getProgressList(activeProgress, 'changed_tables')
    : getPayloadList(currentJob, 'changed_tables');
  const tablesToIndex = getProgressList(activeProgress, 'tables_to_index').length
    ? getProgressList(activeProgress, 'tables_to_index')
    : getPayloadList(currentJob, 'tables_to_index');
  const skippedTables = getProgressList(activeProgress, 'skipped_tables');

  const isBuilding = activeState?.index_status === 'indexing' || currentJob?.status === 'running';

  useEffect(() => {
    if (!selectedConnectionId || !isBuilding) {
      return;
    }
    const timer = window.setInterval(() => {
      void fetchRagHealth(selectedConnectionId);
      void fetchRagStates();
    }, 1500);
    return () => window.clearInterval(timer);
  }, [fetchRagHealth, fetchRagStates, isBuilding, selectedConnectionId]);

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await Promise.all([fetchConnections(), fetchRagStates()]);
    if (selectedConnectionId) {
      await fetchRagHealth(selectedConnectionId);
    }
    setIsRefreshing(false);
  };

  const handleRebuild = async (forceFullRebuild = false) => {
    if (!selectedConnectionId) {
      return;
    }
    setIsForceRebuilding(forceFullRebuild);
    await rebuildRagIndex(selectedConnectionId, forceFullRebuild);
    await fetchRagHealth(selectedConnectionId);
    setIsForceRebuilding(false);
  };

  return (
    <div className="h-full overflow-auto bg-white">
      <div className="mx-auto flex min-h-full max-w-7xl flex-col gap-4 p-4">
        <section className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm">
          <div className="flex flex-col gap-4 xl:flex-row xl:items-center xl:justify-between">
            <div className="min-w-0">
              <div className="mb-2 inline-flex items-center gap-2 text-xs font-semibold uppercase text-zinc-500">
                <Sparkles className="h-3.5 w-3.5 text-zinc-800" />
                RAG workspace
              </div>
              <h1 className="text-2xl font-semibold text-zinc-950">RAG 构建过程</h1>
              <p className="mt-2 max-w-3xl text-sm leading-6 text-zinc-600">
                查看每个数据库连接的 Schema RAG 构建阶段、当前任务、变更表和最近构建记录。构建中会自动刷新。
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" className="h-9 rounded-md" onClick={() => void handleRefresh()}>
                <RefreshCcw className={`mr-2 h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                刷新
              </Button>
              {selectedConnectionId ? (
                <>
                  <Button className="h-9 rounded-md bg-zinc-950 text-white hover:bg-zinc-800" onClick={() => void handleRebuild(false)}>
                    <RotateCcw className="mr-2 h-4 w-4" />
                    增量重建
                  </Button>
                  <Button variant="outline" className="h-9 rounded-md" onClick={() => void handleRebuild(true)} disabled={isForceRebuilding}>
                    强制全量
                  </Button>
                </>
              ) : null}
            </div>
          </div>
        </section>

        <div className="grid min-h-0 gap-4 xl:grid-cols-[0.9fr_1.1fr]">
          <section className="rounded-lg border border-zinc-200 bg-white shadow-sm">
            <div className="border-b border-zinc-200 px-4 py-3">
              <div className="text-xs font-semibold uppercase text-zinc-500">Connections</div>
              <h2 className="mt-1 text-lg font-semibold text-zinc-950">数据库与索引状态</h2>
            </div>
            <div className="space-y-2 p-3">
              {connections.map((connection) => {
                const state = ragIndexStates[connection.id];
                const isActive = connection.id === selectedConnectionId;
                const health = ragHealthDetails[connection.id];
                const progress = getBuildProgress(health, state);
                return (
                  <button
                    key={connection.id}
                    type="button"
                    onClick={() => {
                      setSelectedConnectionId(connection.id);
                      setActiveConnection(connection.id);
                    }}
                    className={`w-full rounded-lg border p-3 text-left transition ${
                      isActive ? 'border-zinc-950 bg-zinc-50 shadow-sm' : 'border-zinc-200 bg-white hover:bg-zinc-50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate text-base font-semibold text-zinc-950">{connection.name}</div>
                        <div className="mt-1 truncate text-xs text-zinc-500">
                          {connection.db_type} / {connection.database}
                        </div>
                      </div>
                      <span className={`shrink-0 rounded border px-2 py-1 text-xs font-medium ${getStatusTone(state?.index_status)}`}>
                        {getIndexStatusLabel(state?.index_status)}
                      </span>
                    </div>
                    <div className="mt-3">
                      <ProgressBar value={progress.progress ?? 0} />
                    </div>
                    <div className="mt-2 grid gap-2 text-xs text-zinc-500 sm:grid-cols-3">
                      <div>健康：{state?.health_status ?? 'unknown'}</div>
                      <div>表数：{state?.table_count ?? 0}</div>
                      <div>向量：{state?.vector_count ?? 0}</div>
                    </div>
                  </button>
                );
              })}
              {!connections.length ? (
                <div className="rounded-lg border border-dashed border-zinc-200 p-5 text-sm text-zinc-500">
                  还没有数据库连接。先创建连接并同步 Schema 后，这里会显示 RAG 构建状态。
                </div>
              ) : null}
            </div>
          </section>

          <section className="rounded-lg border border-zinc-200 bg-white shadow-sm">
            <div className="border-b border-zinc-200 px-4 py-3">
              <div className="text-xs font-semibold uppercase text-zinc-500">Active connection</div>
              <h2 className="mt-1 text-lg font-semibold text-zinc-950">{activeConnection?.name ?? '请选择一个数据库连接'}</h2>
            </div>

            {activeConnection ? (
              <div className="space-y-4 p-4">
                <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                  <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3">
                    <div className="flex items-center gap-2 text-xs text-zinc-500">
                      <Database className="h-3.5 w-3.5" />
                      数据库
                    </div>
                    <div className="mt-2 truncate text-base font-semibold text-zinc-950">{activeConnection.database}</div>
                    <div className="text-xs text-zinc-500">{activeConnection.db_type}</div>
                  </div>
                  <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3">
                    <div className="flex items-center gap-2 text-xs text-zinc-500">
                      <Layers3 className="h-3.5 w-3.5" />
                      构建状态
                    </div>
                    <div className="mt-2 text-base font-semibold text-zinc-950">{getIndexStatusLabel(activeState?.index_status)}</div>
                    <div className="text-xs text-zinc-500">版本 {activeState?.schema_version?.slice(0, 10) ?? '暂无'}</div>
                  </div>
                  <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3">
                    <div className="flex items-center gap-2 text-xs text-zinc-500">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      健康状态
                    </div>
                    <div className="mt-2 text-base font-semibold text-zinc-950">{activeState?.health_status ?? 'unknown'}</div>
                    <div className="text-xs text-zinc-500">
                      {activeHealth?.vector_store_available ? '向量可用' : '向量不可用'} / {activeHealth?.bm25_enabled ? 'BM25 已启用' : 'BM25 未启用'}
                    </div>
                  </div>
                  <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3">
                    <div className="flex items-center gap-2 text-xs text-zinc-500">
                      <Activity className="h-3.5 w-3.5" />
                      最近构建
                    </div>
                    <div className="mt-2 text-base font-semibold text-zinc-950">{formatTime(activeState?.last_completed_at)}</div>
                    <div className="text-xs text-zinc-500">成功 {formatTime(activeState?.last_success_at)}</div>
                  </div>
                </div>

                <div className="rounded-lg border border-zinc-200 p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <div className="flex items-center gap-2 text-sm font-semibold text-zinc-950">
                        <SearchCheck className="h-4 w-4" />
                        构建流水线
                      </div>
                      <p className="mt-1 text-xs text-zinc-500">{activeProgress.message}</p>
                    </div>
                    <div className={`rounded border px-2.5 py-1 text-xs font-medium ${getStatusTone(currentJob?.status ?? activeState?.index_status)}`}>
                      {currentJob?.status ?? activeState?.index_status ?? 'pending'}
                    </div>
                  </div>

                  <div className="mt-4">
                    <div className="mb-2 flex items-center justify-between text-xs text-zinc-500">
                      <span>{activeProgress.stage ?? 'pending'}</span>
                      <span>{Math.round(activeProgress.progress ?? 0)}%</span>
                    </div>
                    <ProgressBar value={activeProgress.progress ?? 0} />
                  </div>

                  <div className="mt-4 grid gap-2 md:grid-cols-5">
                    {BUILD_STAGES.map((stage) => {
                      const stageState = getStageState(stage.key, activeProgress, activeState);
                      return (
                        <div key={stage.key} className="rounded-lg border border-zinc-200 bg-zinc-50 p-3">
                          <div className="flex items-center gap-2">
                            <StageIcon state={stageState} />
                            <div className="text-sm font-semibold text-zinc-950">{stage.label}</div>
                          </div>
                          <div className="mt-2 text-xs leading-5 text-zinc-500">{stage.description}</div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="grid gap-4 lg:grid-cols-[0.95fr_1.05fr]">
                  <div className="rounded-lg border border-zinc-200 p-4">
                    <div className="flex items-center gap-2 text-sm font-semibold text-zinc-950">
                      <ListChecks className="h-4 w-4" />
                      当前任务
                    </div>
                    <div className="mt-3 grid gap-3 sm:grid-cols-2">
                      <div className="rounded-lg bg-zinc-50 p-3">
                        <div className="text-xs text-zinc-500">任务 ID</div>
                        <div className="mt-1 truncate text-sm font-semibold text-zinc-950">{currentJob?.id ?? '暂无'}</div>
                      </div>
                      <div className="rounded-lg bg-zinc-50 p-3">
                        <div className="text-xs text-zinc-500">耗时</div>
                        <div className="mt-1 text-sm font-semibold text-zinc-950">{formatDuration(currentJob?.duration_ms)}</div>
                      </div>
                      <div className="rounded-lg bg-zinc-50 p-3">
                        <div className="text-xs text-zinc-500">表数 / 向量</div>
                        <div className="mt-1 text-sm font-semibold text-zinc-950">
                          {activeProgress.table_count ?? activeState?.table_count ?? 0} / {activeProgress.vector_count ?? activeState?.vector_count ?? 0}
                        </div>
                      </div>
                      <div className="rounded-lg bg-zinc-50 p-3">
                        <div className="text-xs text-zinc-500">开始时间</div>
                        <div className="mt-1 text-sm font-semibold text-zinc-950">{formatTime(currentJob?.started_at ?? activeState?.last_started_at)}</div>
                      </div>
                    </div>
                    {activeProgress.error_message || activeState?.last_error ? (
                      <div className="mt-3 flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                        {activeProgress.error_message ?? activeState?.last_error}
                      </div>
                    ) : null}
                  </div>

                  <div className="rounded-lg border border-zinc-200 p-4">
                    <div className="text-sm font-semibold text-zinc-950">变更表</div>
                    <div className="mt-3 grid gap-3 md:grid-cols-3">
                      <TableList title="变更" items={changedTables} />
                      <TableList title="写入索引" items={tablesToIndex} />
                      <TableList title="跳过" items={skippedTables} />
                    </div>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-4">
                  <SummaryTile label="已构建" value={readyCount} />
                  <SummaryTile label="构建中" value={indexingCount} />
                  <SummaryTile label="失败" value={failedCount} />
                  <SummaryTile
                    label="缓存命中率"
                    value={
                      typeof ragTelemetryDashboard?.current?.cache_hit_rate === 'number'
                        ? `${Math.round((ragTelemetryDashboard.current.cache_hit_rate as number) * 100)}%`
                        : '0%'
                    }
                  />
                </div>

                <div className="rounded-lg border border-zinc-200 p-4">
                  <div className="text-sm font-semibold text-zinc-950">最近构建记录</div>
                  <div className="mt-3 overflow-hidden rounded-lg border border-zinc-200">
                    {latestJobs.length ? (
                      latestJobs.slice(0, 6).map((job, index) => (
                        <div key={`${job.id}-${index}`} className="grid gap-2 border-b border-zinc-200 px-3 py-2 text-sm last:border-b-0 md:grid-cols-[1fr_auto_auto]">
                          <div className="min-w-0">
                            <div className="truncate font-medium text-zinc-950">{job.schema_version?.slice(0, 12) ?? job.id}</div>
                            <div className="text-xs text-zinc-500">
                              {formatTime(job.started_at)} · {job.force_full_rebuild ? '全量' : '增量'}
                            </div>
                          </div>
                          <div className={`w-fit rounded border px-2 py-1 text-xs ${getStatusTone(job.status)}`}>{job.status}</div>
                          <div className="text-xs text-zinc-500 md:text-right">{formatDuration(job.duration_ms)}</div>
                        </div>
                      ))
                    ) : (
                      <div className="p-4 text-sm text-zinc-500">暂无构建记录。</div>
                    )}
                  </div>
                </div>
              </div>
            ) : (
              <div className="p-5 text-sm text-zinc-500">先选择一个数据库连接，再查看对应的 RAG 构建过程。</div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}

function SummaryTile({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-3">
      <div className="text-xs text-zinc-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-zinc-950">{value}</div>
    </div>
  );
}

function TableList({ title, items }: { title: string; items: string[] }) {
  const visible = items.slice(0, 8);
  return (
    <div className="rounded-lg bg-zinc-50 p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-semibold text-zinc-700">{title}</div>
        <div className="text-xs text-zinc-500">{items.length}</div>
      </div>
      <div className="mt-2 space-y-1">
        {visible.length ? (
          visible.map((item) => (
            <div key={item} className="truncate rounded bg-white px-2 py-1 text-xs text-zinc-600">
              {item}
            </div>
          ))
        ) : (
          <div className="text-xs text-zinc-400">暂无</div>
        )}
        {items.length > visible.length ? <div className="text-xs text-zinc-400">还有 {items.length - visible.length} 项</div> : null}
      </div>
    </div>
  );
}
