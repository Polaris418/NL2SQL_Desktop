import { Outlet, useLocation, useNavigate } from 'react-router';
import {
  BarChart3,
  BookOpen,
  Bot,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Database,
  FileClock,
  FileText,
  History,
  MessageSquare,
  PlugZap,
  Search,
  Settings,
  Sparkles,
  TerminalSquare,
  Waypoints,
  XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip';
import { cn } from './ui/utils';
import { useConnectionStore } from '../store/connectionStore';
import type { RAGIndexState } from '../types/rag';
import { AIAssistant } from './assistant/AIAssistant';

const SIDEBAR_STORAGE_KEY = 'nl2sql.desktop.sidebar.expanded';

const primaryNav = [
  { path: '/chat', label: '查询', icon: MessageSquare },
  { path: '/connections', label: '连接', icon: PlugZap },
  { path: '/rag', label: 'RAG', icon: Sparkles },
  { path: '/analytics', label: '分析', icon: BarChart3 },
  { path: '/history', label: '历史', icon: History },
];

const secondaryNav = [
  { path: '/settings', label: '设置', icon: Settings },
  { path: '/settings/llm', label: '模型', icon: Cpu },
  { path: '/settings/embedding', label: 'Embedding', icon: Waypoints },
  { path: '/prompts', label: '提示词', icon: FileText },
  { path: '/assistant-config', label: '助手', icon: Bot },
  { path: '/knowledge-base', label: '知识库', icon: BookOpen },
];

const pageTitles: Record<string, { title: string; subtitle: string; icon: typeof MessageSquare }> = {
  '/': { title: 'SQL 工作台', subtitle: '用自然语言查询数据库，查看 SQL、结果和执行过程。', icon: TerminalSquare },
  '/chat': { title: 'SQL 工作台', subtitle: '用自然语言查询数据库，查看 SQL、结果和执行过程。', icon: TerminalSquare },
  '/connections': { title: '数据库连接', subtitle: '管理本地或云端数据库连接、Schema 同步和可用性。', icon: Database },
  '/rag': { title: 'RAG 索引', subtitle: '查看结构检索、向量索引和增强上下文状态。', icon: Sparkles },
  '/analytics': { title: '分析面板', subtitle: '查看查询质量、执行表现和历史统计。', icon: BarChart3 },
  '/history': { title: '查询历史', subtitle: '回放历史查询，继续追问或重新执行。', icon: FileClock },
  '/settings': { title: '偏好设置', subtitle: '配置模型、Embedding、提示词和知识库。', icon: Settings },
  '/settings/llm': { title: '模型设置', subtitle: '配置本地或云端 LLM Provider。', icon: Cpu },
  '/settings/embedding': { title: 'Embedding 设置', subtitle: '配置 Schema RAG 和知识库使用的向量化 Provider。', icon: Waypoints },
  '/prompts': { title: '提示词配置', subtitle: '调整 SQL 生成、改写、错误分析等提示词。', icon: FileText },
  '/assistant-config': { title: 'AI 助手设置', subtitle: '配置侧边助手的模型和系统提示词。', icon: Bot },
  '/knowledge-base': { title: '知识库', subtitle: '管理结构化知识和文档检索。', icon: BookOpen },
};

function getDatabaseDisplayLabel(database?: string | null) {
  if (!database) {
    return '未选择';
  }
  const normalized = database.replace(/\\/g, '/');
  const segments = normalized.split('/');
  return segments[segments.length - 1] || database;
}

function getRagStatusLabel(status?: RAGIndexState | null) {
  if (!status) {
    return 'RAG 未初始化';
  }
  switch (status.index_status) {
    case 'ready':
      return `RAG 就绪 · ${status.table_count} 表`;
    case 'indexing':
      return 'RAG 构建中';
    case 'failed':
      return 'RAG 失败';
    case 'pending':
      return 'RAG 待构建';
    default:
      return 'RAG 未知';
  }
}

function getRagStatusClasses(status?: RAGIndexState | null) {
  if (!status) {
    return 'border-zinc-300 bg-zinc-100 text-zinc-600';
  }
  switch (status.index_status) {
    case 'ready':
      return 'border-emerald-200 bg-emerald-50 text-emerald-700';
    case 'indexing':
      return 'border-amber-200 bg-amber-50 text-amber-700';
    case 'failed':
      return 'border-red-200 bg-red-50 text-red-700';
    case 'pending':
      return 'border-zinc-300 bg-zinc-100 text-zinc-600';
    default:
      return 'border-zinc-300 bg-zinc-100 text-zinc-600';
  }
}

function readSidebarPreference() {
  if (typeof window === 'undefined') {
    return true;
  }
  return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) !== 'false';
}

export function Layout() {
  const navigate = useNavigate();
  const location = useLocation();
  const [isSidebarExpanded, setIsSidebarExpanded] = useState(readSidebarPreference);
  const {
    connections,
    activeConnectionId,
    ragIndexStates,
    fetchConnections,
    fetchRagStates,
  } = useConnectionStore();

  const activeConnection = connections.find((connection) => connection.id === activeConnectionId) ?? null;
  const ragStatus = activeConnectionId ? (ragIndexStates[activeConnectionId] ?? null) : null;
  const pageMeta = pageTitles[location.pathname] ?? pageTitles['/'];
  const PageIcon = pageMeta.icon;
  const onlineCount = connections.filter((connection) => connection.is_online).length;

  useEffect(() => {
    void fetchConnections();
    void fetchRagStates();
  }, [fetchConnections, fetchRagStates]);

  useEffect(() => {
    window.localStorage.setItem(SIDEBAR_STORAGE_KEY, String(isSidebarExpanded));
  }, [isSidebarExpanded]);

  const isActive = (path: string) => {
    if (path === '/chat') {
      return location.pathname === '/' || location.pathname === '/chat';
    }
    if (path === '/settings') {
      return location.pathname === '/settings';
    }
    return location.pathname === path;
  };

  const renderNavButton = (item: (typeof primaryNav)[number]) => {
    const Icon = item.icon;
    const active = isActive(item.path);
    const button = (
      <Button
        key={item.path}
        variant="ghost"
        aria-label={item.label}
        className={cn(
          'h-10 rounded-lg border border-transparent text-zinc-600 hover:border-zinc-200 hover:bg-zinc-100 hover:text-zinc-950',
          isSidebarExpanded ? 'w-full justify-start gap-3 px-3' : 'w-10 justify-center px-0',
          active && 'border-zinc-300 bg-zinc-950 text-white hover:bg-zinc-900 hover:text-white',
        )}
        onClick={() => navigate(item.path)}
      >
        <Icon className="h-4.5 w-4.5 shrink-0" />
        {isSidebarExpanded && <span className="truncate text-sm">{item.label}</span>}
      </Button>
    );

    if (isSidebarExpanded) {
      return button;
    }

    return (
      <Tooltip key={item.path}>
        <TooltipTrigger asChild>{button}</TooltipTrigger>
        <TooltipContent side="right">{item.label}</TooltipContent>
      </Tooltip>
    );
  };

  return (
    <div className="flex h-[100dvh] overflow-hidden bg-zinc-100 text-zinc-950">
      <aside
        className={cn(
          'flex shrink-0 flex-col border-r border-zinc-200 bg-zinc-50 transition-[width] duration-200 ease-out',
          isSidebarExpanded ? 'w-[224px]' : 'w-[64px] items-center',
        )}
      >
        <div className={cn('flex h-[58px] shrink-0 items-center border-b border-zinc-200 px-3', isSidebarExpanded ? 'justify-between' : 'justify-center')}>
          <button
            className={cn('flex min-w-0 items-center gap-2 rounded-lg text-left', isSidebarExpanded ? 'flex-1' : 'justify-center')}
            title="NL2SQL Desktop"
            onClick={() => navigate('/chat')}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-zinc-950 text-white">
              <Database className="h-5 w-5" />
            </span>
            {isSidebarExpanded && (
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-zinc-950">NL2SQL Desktop</span>
                <span className="block truncate text-[11px] text-zinc-500">Local SQL agent</span>
              </span>
            )}
          </button>

          {isSidebarExpanded && (
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950"
              onClick={() => setIsSidebarExpanded(false)}
              title="折叠侧栏"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
          )}
        </div>

        {!isSidebarExpanded && (
          <Button
            variant="ghost"
            size="icon"
            className="mt-3 h-9 w-9 rounded-md text-zinc-500 hover:bg-zinc-100 hover:text-zinc-950"
            onClick={() => setIsSidebarExpanded(true)}
            title="展开侧栏"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        )}

        <nav className={cn('mt-3 flex flex-1 flex-col gap-1.5', isSidebarExpanded ? 'px-3' : 'items-center px-0')}>
          {isSidebarExpanded && <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-400">Workspace</div>}
          {primaryNav.map(renderNavButton)}
        </nav>

        <nav className={cn('border-t border-zinc-200 py-3', isSidebarExpanded ? 'mx-3 space-y-1.5' : 'flex flex-col items-center gap-1.5')}>
          {isSidebarExpanded && <div className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-400">Preferences</div>}
          {secondaryNav.map(renderNavButton)}
        </nav>

        {isSidebarExpanded && (
          <div className="mx-3 mb-3 rounded-lg border border-zinc-200 bg-white p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-400">Active DB</div>
                <div className="mt-1 truncate text-sm font-medium text-zinc-950">
                  {activeConnection?.name ?? '未选择连接'}
                </div>
              </div>
              <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', activeConnection?.is_online ? 'bg-emerald-500' : 'bg-zinc-300')} />
            </div>
            <div className="mt-2 truncate text-xs text-zinc-500">
              {activeConnection
                ? getDatabaseDisplayLabel(activeConnection.file_path || activeConnection.database)
                : '到连接页创建或选择数据库'}
            </div>
          </div>
        )}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-[58px] shrink-0 items-center justify-between border-b border-zinc-200 bg-white px-4">
          <div className="flex min-w-0 items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50">
              <PageIcon className="h-4.5 w-4.5 text-zinc-800" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-[15px] font-semibold leading-5 text-zinc-950">{pageMeta.title}</h1>
              <p className="truncate text-xs text-zinc-500">{pageMeta.subtitle}</p>
            </div>
          </div>

          <div className="flex min-w-0 items-center gap-2">
            <Badge variant="outline" className="hidden h-8 gap-1.5 rounded-md border-zinc-200 bg-zinc-50 px-2.5 text-xs text-zinc-700 md:flex">
              <Search className="h-3.5 w-3.5" />
              本地后端 127.0.0.1:8765
            </Badge>
            <Badge
              variant="outline"
              className={cn(
                'hidden h-8 rounded-md px-2.5 text-xs md:inline-flex',
                activeConnection?.is_online
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-zinc-300 bg-zinc-100 text-zinc-600',
              )}
            >
              {activeConnection?.is_online ? '数据库在线' : '未连接数据库'}
            </Badge>
          </div>
        </header>

        <main className="min-h-0 flex-1 overflow-hidden bg-white">
          <Outlet />
        </main>

        <footer className="flex h-8 shrink-0 items-center justify-between border-t border-zinc-200 bg-zinc-50 px-3 text-[11px] text-zinc-600">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex items-center gap-1.5">
              {activeConnection?.is_online ? (
                <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <XCircle className="h-3.5 w-3.5 text-zinc-400" />
              )}
              <span className="truncate">
                {activeConnection
                  ? `${activeConnection.name} · ${getDatabaseDisplayLabel(activeConnection.file_path || activeConnection.database)}`
                  : '没有活动连接'}
              </span>
            </span>
            <span className="hidden md:inline">连接 {connections.length} 个，在线 {onlineCount} 个</span>
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <span className={cn('rounded border px-1.5 py-0.5', getRagStatusClasses(ragStatus))}>
              {getRagStatusLabel(ragStatus)}
            </span>
            <span className="hidden md:inline">LLM / Embedding 可在设置中切换</span>
          </div>
        </footer>
      </div>

      <AIAssistant />
    </div>
  );
}
