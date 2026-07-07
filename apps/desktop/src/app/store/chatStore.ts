import { create } from 'zustand';
import { toast } from 'sonner';
import { queryApi } from '../api/client';
import { zhCN } from '../i18n/zh-CN';
import type { AgentStep, Message, QueryRequest } from '../types/query';

interface ChatStore {
  messages: Message[];
  isStreaming: boolean;
  currentStreamSteps: AgentStep[];
  activeConnectionId: string | null;
  setActiveConnection: (connectionId: string | null) => void;
  addUserMessage: (content: string) => string;
  addAssistantMessage: (id: string) => void;
  updateAssistantMessage: (id: string, updates: Partial<Message>) => void;
  addStep: (messageId: string, step: AgentStep) => void;
  updateStep: (messageId: string, stepIndex: number, updates: Partial<AgentStep>) => void;
  setStreaming: (isStreaming: boolean) => void;
  clearHistory: () => void;
  clearCurrentSteps: () => void;
  sendMessage: (question: string, options?: {
    previousQueryId?: string;
    followUpInstruction?: string;
    pageNumber?: number;
    pageSize?: number;
  }) => Promise<string>;
  executeSQL: (sql: string, options?: {
    pageNumber?: number;
    pageSize?: number;
  }) => Promise<string>;
  retryQuery: (messageId: string) => Promise<void>;
  updatePagination: (messageId: string, pageNumber: number, pageSize: number) => Promise<void>;
}

const nextMessageId = (suffix = Math.random().toString(36).slice(2, 11)) => `msg_${Date.now()}_${suffix}`;

const successfulSteps = (steps: AgentStep[] | undefined) =>
  steps?.map((step) => (step.status === 'error' ? step : { ...step, status: 'success' as const }));

export const useChatStore = create<ChatStore>((set, get) => ({
  messages: [],
  isStreaming: false,
  currentStreamSteps: [],
  activeConnectionId: null,

  setActiveConnection: (connectionId) => set({ activeConnectionId: connectionId }),

  addUserMessage: (content) => {
    const id = nextMessageId();
    set((state) => ({
      messages: [...state.messages, { id, type: 'user', content, timestamp: new Date() }],
    }));
    return id;
  },

  addAssistantMessage: (id) => {
    set((state) => ({
      messages: [
        ...state.messages,
        {
          id,
          type: 'assistant',
          content: '',
          timestamp: new Date(),
          status: 'loading',
          steps: [],
          agent_steps: [],
        },
      ],
    }));
  },

  updateAssistantMessage: (id, updates) => {
    set((state) => ({
      messages: state.messages.map((message) => {
        if (message.id !== id) {
          return message;
        }
        return {
          ...message,
          ...updates,
          steps: updates.status === 'success' ? successfulSteps(updates.steps ?? message.steps) : updates.steps ?? message.steps,
          agent_steps:
            updates.status === 'success'
              ? successfulSteps(updates.agent_steps ?? message.agent_steps ?? message.steps)
              : updates.agent_steps ?? message.agent_steps,
        };
      }),
    }));
  },

  addStep: (messageId, step) => {
    set((state) => ({
      messages: state.messages.map((message) =>
        message.id === messageId
          ? {
              ...message,
              steps: [...(message.steps || []), step],
              agent_steps: [...(message.agent_steps || message.steps || []), step],
            }
          : message,
      ),
      currentStreamSteps: [...state.currentStreamSteps, step],
    }));
  },

  updateStep: (messageId, stepIndex, updates) => {
    set((state) => ({
      messages: state.messages.map((message) =>
        message.id === messageId
          ? {
              ...message,
              steps: message.steps?.map((step, index) => (index === stepIndex ? { ...step, ...updates } : step)),
              agent_steps: message.agent_steps?.map((step, index) => (index === stepIndex ? { ...step, ...updates } : step)),
            }
          : message,
      ),
    }));
  },

  setStreaming: (isStreaming) => set({ isStreaming }),
  clearHistory: () => set({ messages: [], currentStreamSteps: [] }),
  clearCurrentSteps: () => set({ currentStreamSteps: [] }),

  sendMessage: async (question, options = {}) => {
    const state = get();
    if (!state.activeConnectionId) {
      toast.error(zhCN.query.selectConnectionFirst);
      throw new Error('No active connection');
    }

    state.addUserMessage(question);
    const assistantMessageId = nextMessageId('assistant');
    state.addAssistantMessage(assistantMessageId);

    try {
      const request: QueryRequest = {
        connection_id: state.activeConnectionId,
        question,
        previous_query_id: options.previousQueryId,
        follow_up_instruction: options.followUpInstruction,
        page_number: options.pageNumber,
        page_size: options.pageSize,
      };
      const result = await queryApi.execute(request);
      const executionResult = result.result ?? result.results ?? undefined;
      const chartSuggestion = result.chart ?? result.chart_suggestion ?? undefined;
      const steps = result.steps ?? [];

      state.updateAssistantMessage(assistantMessageId, {
        content: question,
        sql: result.sql,
        generated_sql: result.sql,
        retrieved_tables: result.retrieved_tables ?? [],
        telemetry: result.telemetry,
        results: executionResult,
        execution_result: executionResult,
        chart_suggestion: chartSuggestion,
        chart: chartSuggestion,
        semantic_assumption: result.semantic_assumption ?? undefined,
        steps,
        agent_steps: steps,
        status: result.status === 'failed' ? 'error' : 'success',
        error_message: result.error_message,
        error_type: result.error_type,
        error_suggestion: result.error_suggestion,
        query_id: result.query_id ?? undefined,
        context_source_query_id: result.context_source_query_id,
        retry_count: result.retry_count,
      });

      toast[result.status === 'success' ? 'success' : 'error'](result.status === 'success' ? zhCN.query.success : result.error_message || zhCN.query.failed);
      return assistantMessageId;
    } catch (error: any) {
      state.updateAssistantMessage(assistantMessageId, {
        status: 'error',
        error_message: error.message || zhCN.query.failed,
        error_type: error.error_type,
        error_suggestion: error.error_suggestion,
      });
      toast.error(error.message || zhCN.query.failed);
      throw error;
    }
  },

  executeSQL: async (sql, options = {}) => {
    const state = get();
    if (!state.activeConnectionId) {
      toast.error(zhCN.query.selectConnectionFirst);
      throw new Error('No active connection');
    }

    state.addUserMessage(`执行 SQL:\n${sql}`);
    const assistantMessageId = nextMessageId('assistant');
    state.addAssistantMessage(assistantMessageId);

    try {
      const result = await queryApi.executeSQL({
        connection_id: state.activeConnectionId,
        sql,
        page_number: options.pageNumber,
        page_size: options.pageSize,
      });
      const executionResult = result.result ?? result.results ?? undefined;
      const chartSuggestion = result.chart ?? result.chart_suggestion ?? undefined;
      const steps = result.steps ?? [];

      state.updateAssistantMessage(assistantMessageId, {
        content: zhCN.query.sqlExecutionResult,
        sql: result.sql,
        generated_sql: result.sql,
        retrieved_tables: result.retrieved_tables ?? [],
        telemetry: result.telemetry,
        results: executionResult,
        execution_result: executionResult,
        chart_suggestion: chartSuggestion,
        chart: chartSuggestion,
        steps,
        agent_steps: steps,
        status: result.status === 'failed' ? 'error' : 'success',
        error_message: result.error_message,
        error_type: result.error_type,
        error_suggestion: result.error_suggestion,
        query_id: result.query_id ?? undefined,
        retry_count: result.retry_count,
      });

      toast[result.status === 'success' ? 'success' : 'error'](
        result.status === 'success' ? zhCN.query.sqlExecutionSuccess : result.error_message || zhCN.query.sqlExecutionFailed,
      );
      return assistantMessageId;
    } catch (error: any) {
      state.updateAssistantMessage(assistantMessageId, {
        status: 'error',
        error_message: error.message || zhCN.query.sqlExecutionFailed,
        error_type: error.error_type,
        error_suggestion: error.error_suggestion,
      });
      toast.error(error.message || zhCN.query.sqlExecutionFailed);
      throw error;
    }
  },

  retryQuery: async (messageId) => {
    const state = get();
    const message = state.messages.find((item) => item.id === messageId);
    if (!message || message.type !== 'user') {
      toast.error('无法重试该消息');
      return;
    }
    await state.sendMessage(message.content);
  },

  updatePagination: async (messageId, pageNumber, pageSize) => {
    const state = get();
    const message = state.messages.find((item) => item.id === messageId);
    if (!message || !message.query_id || !state.activeConnectionId) {
      toast.error('无法更新分页');
      return;
    }
    if (!message.sql && !message.generated_sql) {
      return;
    }

    try {
      const result = await queryApi.executeSQL({
        connection_id: state.activeConnectionId,
        sql: message.sql ?? message.generated_sql ?? '',
        page_number: pageNumber,
        page_size: pageSize,
      });
      state.updateAssistantMessage(messageId, {
        results: result.result ?? result.results ?? undefined,
        execution_result: result.result ?? result.results ?? undefined,
      });
      toast.success('分页更新成功');
    } catch (error: any) {
      toast.error(error.message || '分页更新失败');
    }
  },
}));
