import { useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { AlertCircle, Database, Loader2, PanelRight, Square, Trash2, Waves } from 'lucide-react';
import { ScrollArea } from '../ui/scroll-area';
import { Alert, AlertDescription } from '../ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { useChatStore } from '../../store/chatStore';
import { useConnectionStore } from '../../store/connectionStore';
import { API_BASE_URL } from '../../api/client';
import { UserMessage } from './UserMessage';
import { AssistantMessage } from './AssistantMessage';
import { InputBar } from './InputBar';
import { WelcomeScreen } from './WelcomeScreen';
import { toast } from 'sonner';
import type {
  AgentStep,
  ChartSuggestion,
  ExecutionResult,
  Message,
  QueryContext,
  QueryHistoryDetail,
  QueryRequest,
} from '../../types/query';
import { normalizeTableSchema } from '../../api/client';

type BackendQueryResult = Record<string, any>;

let activeQueryController: AbortController | null = null;
let activeQueryMessageId: string | null = null;

function cancelActiveQuery(reason: 'user' | 'superseded' | 'connection-switch' | 'clear' = 'user') {
  if (!activeQueryController) {
    return false;
  }
  activeQueryController.abort();
  activeQueryController = null;
  const messageId = activeQueryMessageId;
  activeQueryMessageId = null;
  useChatStore.getState().setStreaming(false);

  if ((reason === 'user' || reason === 'clear') && messageId) {
    useChatStore.getState().updateAssistantMessage(messageId, {
      status: 'error',
      error_message: '查询已取消',
    });
  }

  return true;
}

function startActiveQuery(messageId: string) {
  cancelActiveQuery('superseded');
  activeQueryController = new AbortController();
  activeQueryMessageId = messageId;
  return activeQueryController;
}

function finishActiveQuery(controller: AbortController) {
  if (activeQueryController === controller) {
    activeQueryController = null;
    activeQueryMessageId = null;
  }
}

function getDatabaseDisplayLabel(database?: string | null) {
  if (!database) {
    return '';
  }
  const normalized = database.replace(/\\/g, '/');
  const segments = normalized.split('/');
  return segments[segments.length - 1] || database;
}

function normalizeExecutionResult(payload: BackendQueryResult | undefined | null): ExecutionResult | undefined {
  if (!payload) {
    return undefined;
  }
  const result = (payload.result ?? payload.results ?? payload.execution_result) as BackendQueryResult | undefined;
  if (!result) {
    return undefined;
  }

  const pagination = result.pagination || (result.total_row_count != null || result.row_count != null
    ? {
        page_number: 1,
        page_size: Array.isArray(result.rows) ? result.rows.length || 0 : 0,
        offset: 0,
        has_more: Boolean(result.pagination?.has_more),
        total_row_count: result.total_row_count ?? null,
        applied_limit: result.pagination?.applied_limit ?? null,
      }
    : undefined);

  return {
    columns: Array.isArray(result.columns) ? result.columns : [],
    rows: Array.isArray(result.rows) ? result.rows : [],
    row_count: Number(result.row_count ?? result.rows?.length ?? 0),
    truncated: Boolean(result.truncated),
    db_latency_ms: typeof result.db_latency_ms === 'number' ? result.db_latency_ms : undefined,
    total_row_count: typeof result.total_row_count === 'number' ? result.total_row_count : undefined,
    pagination,
    source_sql: result.source_sql ?? payload.sql ?? undefined,
    execution_time_ms:
      typeof result.execution_time_ms === 'number'
        ? result.execution_time_ms
        : typeof result.db_latency_ms === 'number'
          ? result.db_latency_ms
          : undefined,
  };
}

function normalizeChartSuggestion(payload: BackendQueryResult | undefined | null): ChartSuggestion | undefined {
  if (!payload) {
    return undefined;
  }
  const chart = payload.chart ?? payload.chart_suggestion;
  if (!chart) {
    return undefined;
  }
  return {
    chart_type: chart.chart_type ?? chart.type ?? 'table',
    x_axis: chart.x_axis ?? chart.xAxis,
    y_axis: chart.y_axis ?? chart.yAxis,
    reason: chart.reason,
  };
}

function normalizeStep(payload: BackendQueryResult | AgentStep): AgentStep {
  const step = payload as BackendQueryResult;
  return {
    step_type: (step.step_type ?? step.type ?? 'rewrite') as AgentStep['step_type'],
    content: String(step.content ?? ''),
    timestamp: String(step.timestamp ?? new Date().toISOString()),
    metadata: (step.metadata ?? {}) as Record<string, any>,
    status:
      step.status ??
      ((step.step_type ?? step.type) === 'done'
        ? 'success'
        : step.error_type || step.metadata?.error_type
          ? 'error'
          : 'loading'),
    error_type: step.error_type ?? step.metadata?.error_type,
    error_suggestion: step.error_suggestion ?? step.metadata?.error_suggestion,
    retry_count: step.retry_count ?? step.metadata?.retry_count,
    max_retries: step.max_retries ?? step.metadata?.max_retries,
  };
}

function buildAssistantUpdate(payload: BackendQueryResult): Partial<Message> {
  const normalizedResult = normalizeExecutionResult(payload);
  const normalizedChart = normalizeChartSuggestion(payload);
  const normalizedSteps = Array.isArray(payload.steps) ? payload.steps.map(normalizeStep) : undefined;
  const status = (payload.status ?? payload.result?.status ?? 'success') as Message['status'];

  return {
    content: payload.question ?? payload.rewritten_query ?? '',
    sql: payload.sql ?? payload.rewritten_query ?? '',
    generated_sql: payload.sql ?? payload.rewritten_query ?? '',
    retrieved_tables: Array.isArray(payload.retrieved_tables)
      ? payload.retrieved_tables.map(normalizeTableSchema)
      : [],
    telemetry: payload.telemetry ?? undefined,
    results: normalizedResult,
    execution_result: normalizedResult,
    chart_suggestion: normalizedChart,
    chart: normalizedChart,
    summary: payload.summary ?? undefined,
    semantic_assumption: payload.semantic_assumption ?? undefined,
    steps: normalizedSteps,
    agent_steps: normalizedSteps,
    status: status === 'failed' ? 'error' : 'success',
    error_message: payload.error_message,
    query_id: payload.query_id ?? payload.id,
    context_source_query_id: payload.context_source_query_id,
    retry_count: payload.retry_count ?? payload.sql_attempts,
  };
}

function buildStepFromEvent(payload: BackendQueryResult, fallbackStatus: AgentStep['status'] = 'loading'): AgentStep {
  const step = normalizeStep(payload);
  return {
    ...step,
    status: step.step_type === 'done' ? 'success' : step.status ?? fallbackStatus,
  };
}

async function readSseStream(
  response: Response,
  handlers: {
    onStep: (step: AgentStep) => void;
    onDone: (step: AgentStep) => void;
    onResult: (payload: BackendQueryResult) => void;
    onError: (message: string, payload?: BackendQueryResult) => void;
  },
) {
  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error('无法读取流式响应');
  }

  const decoder = new TextDecoder();
  let buffer = '';

  const dispatchChunk = (chunk: string) => {
    if (!chunk.trim()) {
      return;
    }

    let eventName = 'message';
    const dataLines: string[] = [];
    for (const line of chunk.split(/\r?\n/)) {
      if (line.startsWith('event:')) {
        eventName = line.slice(6).trim();
      } else if (line.startsWith('data:')) {
        dataLines.push(line.slice(5).trim());
      }
    }

    if (dataLines.length === 0) {
      return;
    }

    let payload: BackendQueryResult;
    try {
      payload = JSON.parse(dataLines.join('\n')) as BackendQueryResult;
    } catch {
      return;
    }

    if (eventName === 'step') {
      handlers.onStep(buildStepFromEvent(payload));
      return;
    }
    if (eventName === 'done') {
      handlers.onDone(buildStepFromEvent(payload, 'success'));
      return;
    }
    if (eventName === 'result') {
      handlers.onResult(payload);
      return;
    }
    if (eventName === 'error') {
      handlers.onError(String(payload.message ?? '查询失败'), payload);
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }

    buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
    const parts = buffer.split(/\n\n/);
    buffer = parts.pop() || '';

    for (const part of parts) {
      dispatchChunk(part);
    }
  }

  if (buffer.trim()) {
    dispatchChunk(buffer);
  }
}

export function ChatPanel() {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    messages,
    isStreaming,
    addUserMessage,
    addAssistantMessage,
    updateAssistantMessage,
    addStep,
    setStreaming,
    clearCurrentSteps,
    clearHistory,
    setActiveConnection,
  } = useChatStore();
  const { activeConnectionId, connections, setActiveConnection: setStoreActiveConnection } = useConnectionStore();
  const scrollRef = useRef<HTMLDivElement>(null);
  const handledRouteStateRef = useRef(false);

  const activeConnection = connections.find((connection) => connection.id === activeConnectionId);

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isStreaming]);

  useEffect(() => {
    const routeState = location.state as
      | {
          action?: 'view-history' | 'retry-history' | 'follow-up-history';
          history?: QueryHistoryDetail;
          histories?: QueryHistoryDetail[];
          context?: QueryContext;
          question?: string;
        }
      | undefined;

    if (!routeState?.action) {
      handledRouteStateRef.current = false;
      return;
    }

    if (handledRouteStateRef.current) {
      return;
    }

    if (routeState.action === 'view-history' && (routeState.histories?.length || routeState.history)) {
      const historyItems = routeState.histories?.length
        ? routeState.histories
        : routeState.history
          ? [routeState.history]
          : [];
      cancelActiveQuery('clear');
      clearHistory();
      historyItems.forEach((history, index) => {
        const assistantMessageId = `msg_${Date.now()}_history_${index}`;
        addUserMessage(history.question || '历史查询');
        addAssistantMessage(assistantMessageId);
        updateAssistantMessage(assistantMessageId, {
          content: history.question || '历史查询',
          sql: history.sql || '',
          generated_sql: history.sql || '',
          retrieved_tables: history.retrieved_table_details || [],
          results: history.result || undefined,
          execution_result: history.result || undefined,
          chart_suggestion: history.chart || undefined,
          chart: history.chart || undefined,
          summary: (history as any).summary || undefined,
          steps: history.steps || [],
          agent_steps: history.steps || [],
          telemetry: history.telemetry || undefined,
          status: history.status === 'success' ? 'success' : history.status === 'failed' ? 'error' : 'success',
          error_message: history.error_message,
          query_id: history.id,
          retry_count: history.retry_count,
          context_source_query_id: history.context_source_query_id,
        });
      });
      handledRouteStateRef.current = true;
      navigate(location.pathname, { replace: true, state: null });
      return;
    }

    if (routeState.action === 'retry-history' && routeState.history) {
      handledRouteStateRef.current = true;
      navigate(location.pathname, { replace: true, state: null });
      void handleSend(routeState.history.question || '');
      return;
    }

    if (routeState.action === 'follow-up-history' && routeState.context && routeState.question) {
      handledRouteStateRef.current = true;
      navigate(location.pathname, { replace: true, state: null });
      void handleSend(routeState.question, {
        previousQueryId: routeState.context.history_id,
        followUpInstruction: routeState.question,
      });
    }
  }, [location.state, navigate, addAssistantMessage, addUserMessage, updateAssistantMessage, clearHistory]);

  const applyBackendResult = (assistantMessageId: string, payload: BackendQueryResult) => {
    updateAssistantMessage(assistantMessageId, {
      ...buildAssistantUpdate(payload),
      status: payload.status === 'failed' ? 'error' : 'success',
    });
  };

  const executeStreamQuery = async (question: string, assistantMessageId: string, requestOverrides?: Partial<QueryRequest>) => {
    if (!activeConnectionId) {
      return;
    }

    setStreaming(true);
    clearCurrentSteps();
    const controller = startActiveQuery(assistantMessageId);

    const request: QueryRequest = {
      connection_id: activeConnectionId,
      question,
      stream: true,
      ...requestOverrides,
    };

    let encounteredError = false;

    try {
      const response = await fetch(`${API_BASE_URL}/api/query/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'text/event-stream',
        },
        body: JSON.stringify(request),
        signal: controller.signal,
      });

      if (!response.ok) {
        const detail = await response.text();
        throw new Error(detail || `HTTP ${response.status}`);
      }

      await readSseStream(response, {
        onStep: (step) => {
          addStep(assistantMessageId, step);
        },
        onDone: (step) => {
          addStep(assistantMessageId, step);
        },
        onResult: (payload) => {
          applyBackendResult(assistantMessageId, payload);
        },
        onError: (message, payload) => {
          encounteredError = true;
          updateAssistantMessage(assistantMessageId, {
            status: 'error',
            error_message: payload?.message ? String(payload.message) : message,
          });
          toast.error(payload?.message ? String(payload.message) : message);
        },
      });

      if (!encounteredError) {
        updateAssistantMessage(assistantMessageId, { status: 'success' });
      }
    } catch (error: any) {
      if (error?.name !== 'AbortError') {
        updateAssistantMessage(assistantMessageId, {
          status: 'error',
          error_message: error?.message || '查询失败',
        });
        toast.error(error?.message || '查询失败');
      }
    } finally {
      finishActiveQuery(controller);
      setStreaming(false);
    }
  };

  const executeSqlQuery = async (sql: string, assistantMessageId: string, pageNumber = 1, pageSize = 5) => {
    if (!activeConnectionId) {
      return;
    }

    setStreaming(true);
    const controller = startActiveQuery(assistantMessageId);

    try {
      const response = await fetch(`${API_BASE_URL}/api/query/sql`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          connection_id: activeConnectionId,
          sql,
          page_number: pageNumber,
          page_size: pageSize,
          include_total_count: true,
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const detail = await response.text();
        throw new Error(detail || `HTTP ${response.status}`);
      }

      const payload = (await response.json()) as BackendQueryResult;
      updateAssistantMessage(assistantMessageId, {
        ...buildAssistantUpdate(payload),
        content: 'SQL 执行结果',
        status: payload.status === 'failed' ? 'error' : 'success',
      });
    } catch (error: any) {
      if (error?.name !== 'AbortError') {
        updateAssistantMessage(assistantMessageId, {
          status: 'error',
          error_message: error?.message || 'SQL 执行失败',
        });
        toast.error(error?.message || 'SQL 执行失败');
      }
    } finally {
      finishActiveQuery(controller);
      setStreaming(false);
    }
  };

  const handleSend = async (
    content: string,
    options?: {
      previousQueryId?: string;
      followUpInstruction?: string;
    },
  ) => {
    if (!activeConnectionId) {
      return;
    }

    addUserMessage(content);
    const assistantMessageId = `msg_${Date.now()}_assistant`;
    addAssistantMessage(assistantMessageId);
    await executeStreamQuery(content, assistantMessageId, {
      previous_query_id: options?.previousQueryId,
      follow_up_instruction: options?.followUpInstruction,
      page_size: 5,
      include_total_count: true,
    });
  };

  const handleExecuteSQL = async (sql: string) => {
    if (!activeConnectionId) {
      return;
    }

    addUserMessage(`执行 SQL:\n${sql}`);
    const assistantMessageId = `msg_${Date.now()}_assistant`;
    addAssistantMessage(assistantMessageId);
    await executeSqlQuery(sql, assistantMessageId, 1, 5);
  };

  const handlePageChange = async (messageId: string, sql: string, pageNumber: number, pageSize: number) => {
    await executeSqlQuery(sql, messageId, pageNumber, pageSize);
  };

  const handleCancelQuery = () => {
    if (cancelActiveQuery('user')) {
      toast.info('查询已取消');
    }
  };

  const handleClearConversation = () => {
    cancelActiveQuery('clear');
    clearCurrentSteps();
    clearHistory();
    toast.success('当前对话已清空');
  };

  const handleSwitchConnection = (connectionId: string) => {
    if (!connectionId || connectionId === activeConnectionId) {
      return;
    }

    cancelActiveQuery('connection-switch');
    clearCurrentSteps();
    clearHistory();
    setStoreActiveConnection(connectionId);
    setActiveConnection(connectionId);

    const nextConnection = connections.find((connection) => connection.id === connectionId);
    toast.success(
      nextConnection
        ? `已切换到 ${nextConnection.name}，开始新的会话`
        : '已切换数据库，开始新的会话',
    );
  };

  if (!activeConnectionId) {
    return (
      <div className="flex h-full min-h-0 items-center justify-center bg-white p-8">
        <Alert className="max-w-md rounded-lg border-zinc-200 bg-zinc-50">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="mt-2">
            <p className="mb-2 font-medium">请先创建并选择一个数据库连接</p>
            <p className="text-xs text-muted-foreground">
              打开左侧“连接”，创建本地 SQLite、MySQL 或 PostgreSQL 连接后即可开始查询。
            </p>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  if (activeConnection && !activeConnection.is_online) {
    return (
      <div className="flex h-full min-h-0 items-center justify-center bg-white p-8">
        <Alert variant="destructive" className="max-w-md rounded-lg">
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className="mt-2">
            <p className="mb-2 font-medium">当前连接已离线</p>
            <p className="mb-4 text-sm">连接：{activeConnection.name}</p>
            <p className="text-xs">请检查数据库配置，或切换到其它在线连接。</p>
          </AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-white">
      {activeConnection && (
        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-zinc-200 bg-white px-4 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-md border border-zinc-200 bg-zinc-50">
              <Database className="h-4 w-4 text-zinc-800" />
            </div>
            <Select value={activeConnection.id} onValueChange={handleSwitchConnection}>
              <SelectTrigger className="h-8 min-w-[260px] max-w-[420px] rounded-md border-zinc-200 bg-white px-2 text-xs shadow-none focus:ring-1">
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="border-zinc-200 bg-white text-black">
                {connections.map((connection) => {
                  const databaseLabel =
                    connection.db_type === 'sqlite'
                      ? getDatabaseDisplayLabel(connection.file_path || connection.database)
                      : connection.database;
                  return (
                    <SelectItem key={connection.id} value={connection.id} className="text-black">
                      {connection.name} / {databaseLabel}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center gap-2 text-xs text-zinc-600">
            <Badge variant="outline" className="hidden rounded-md border-zinc-200 bg-zinc-50 px-2 py-1 text-zinc-600 md:inline-flex">
              <PanelRight className="mr-1 h-3.5 w-3.5" />
              SQL 和结果优先展示
            </Badge>
            <Badge variant="outline" className="rounded-md border-zinc-200 bg-zinc-50 px-2 py-1 text-zinc-600">
              {isStreaming ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Waves className="mr-1 h-3.5 w-3.5" />}
              {isStreaming ? '处理中' : '就绪'}
            </Badge>
            {isStreaming && (
              <Button
                variant="outline"
                size="sm"
                className="h-8 rounded-md border-red-200 bg-red-50 px-2.5 text-xs text-red-700 hover:bg-red-100 hover:text-red-800"
                onClick={handleCancelQuery}
              >
                <Square className="mr-1.5 h-3.5 w-3.5" />
                停止
              </Button>
            )}
            <Button
              variant="outline"
              size="sm"
              className="h-8 rounded-md border-zinc-200 bg-white px-2.5 text-xs text-zinc-700 hover:bg-zinc-50"
              disabled={messages.length === 0 && !isStreaming}
              onClick={handleClearConversation}
            >
              <Trash2 className="mr-1.5 h-3.5 w-3.5" />
              清空
            </Button>
          </div>
        </div>
      )}

      <ScrollArea className="min-h-0 flex-1 bg-white">
        <div className="p-3 pb-8 md:p-4 md:pb-10">
          <div className="mx-auto max-w-5xl">
            {messages.length === 0 ? (
              <WelcomeScreen activeConnectionId={activeConnectionId} onSelectQuery={handleSend} />
            ) : (
              <div className="space-y-3 px-1 py-1 md:px-2">
                {messages.map((message) =>
                  message.type === 'user' ? (
                    <UserMessage key={message.id} content={message.content} />
                  ) : (
                    <AssistantMessage
                      key={message.id}
                      message={message}
                      onExecuteSQL={handleExecuteSQL}
                      onPageChange={(pageNumber, pageSize) => handlePageChange(message.id, message.sql || message.generated_sql || '', pageNumber, pageSize)}
                      onFeedback={(_queryId, rating) => updateAssistantMessage(message.id, { feedback_rating: rating })}
                    />
                  ),
                )}
                <div ref={scrollRef} />
              </div>
            )}
          </div>
        </div>
      </ScrollArea>

      <InputBar onSend={handleSend} disabled={!activeConnection?.is_online} isLoading={isStreaming} />
    </div>
  );
}
