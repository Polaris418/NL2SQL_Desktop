import { useEffect, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Database,
  FileEdit,
  Loader2,
  Play,
  RefreshCw,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { zhCN } from 'date-fns/locale';
import { Badge } from '../ui/badge';
import { Card } from '../ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '../ui/collapsible';
import type { AgentStep, StepType } from '../../types/query';

interface ThinkingStepsProps {
  steps: AgentStep[];
  defaultOpen?: boolean;
}

const stepIcons: Record<StepType, ReactNode> = {
  rewrite: <FileEdit className="h-4 w-4 text-blue-500" />,
  schema_retrieval: <Database className="h-4 w-4 text-violet-500" />,
  sql_generation: <Sparkles className="h-4 w-4 text-emerald-500" />,
  sql_execution: <Play className="h-4 w-4 text-orange-500" />,
  error_reflection: <AlertCircle className="h-4 w-4 text-red-500" />,
  retry: <RefreshCw className="h-4 w-4 text-yellow-500" />,
  done: <CheckCircle2 className="h-4 w-4 text-emerald-500" />,
};

const stepLabels: Record<StepType, string> = {
  rewrite: '问题改写',
  schema_retrieval: 'Schema 检索',
  sql_generation: 'SQL 生成',
  sql_execution: 'SQL 执行',
  error_reflection: '错误修复',
  retry: '重试',
  done: '完成',
};

const stepDescriptions: Record<StepType, string> = {
  rewrite: '将自然语言问题转换为更适合检索和生成 SQL 的表达',
  schema_retrieval: '从数据库结构中检索相关表和字段',
  sql_generation: '根据问题和 Schema 生成 SQL',
  sql_execution: '在数据库中执行生成的 SQL',
  error_reflection: '分析执行错误并准备修复',
  retry: '再次执行修复后的 SQL',
  done: '查询流程完成',
};

function formatTimestamp(timestamp: string | Date | undefined) {
  if (!timestamp) {
    return '';
  }
  try {
    return formatDistanceToNow(new Date(timestamp), { addSuffix: true, locale: zhCN });
  } catch {
    return '';
  }
}

function deriveStatus(step: AgentStep): 'loading' | 'success' | 'error' {
  if (step.status) {
    return step.status;
  }
  if (step.step_type === 'done') {
    return 'success';
  }
  if (step.error_type || step.error_suggestion) {
    return 'error';
  }
  return 'loading';
}

function StepItem({ step }: { step: AgentStep }) {
  const [isExpanded, setIsExpanded] = useState(false);
  const hasLongContent = step.content.length > 120;
  const status = deriveStatus(step);

  return (
    <div className="flex items-start gap-3 rounded-lg border border-zinc-200 bg-white p-3 transition-colors hover:bg-zinc-50">
      <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-md bg-zinc-100">
        {stepIcons[step.step_type] ?? <Loader2 className="h-4 w-4 text-muted-foreground" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="mb-1 flex items-center gap-2">
          <span className="text-sm font-medium">{stepLabels[step.step_type] ?? step.step_type}</span>
          <div className="ml-auto flex-shrink-0">
            {status === 'loading' && <Loader2 className="h-4 w-4 animate-spin text-blue-500" />}
            {status === 'success' && <CheckCircle2 className="h-4 w-4 text-emerald-500" />}
            {status === 'error' && <XCircle className="h-4 w-4 text-red-500" />}
          </div>
        </div>
        <p className="mb-2 text-xs text-muted-foreground">{stepDescriptions[step.step_type] ?? 'Agent 步骤'}</p>
        <div className={`whitespace-pre-wrap break-words text-sm ${hasLongContent && !isExpanded ? 'line-clamp-3' : ''}`}>
          {step.content || '暂无内容'}
        </div>
        {hasLongContent && (
          <button onClick={() => setIsExpanded((value) => !value)} className="mt-1 text-xs text-primary hover:underline">
            {isExpanded ? '收起' : '展开'}
          </button>
        )}

        {step.metadata && Object.keys(step.metadata).length > 0 && (
          <div className="mt-2 space-y-1 rounded border bg-zinc-50 p-2 text-xs text-muted-foreground">
            {step.metadata.error_type && <div>错误类型: {String(step.metadata.error_type)}</div>}
            {step.metadata.error_suggestion && <div>建议: {String(step.metadata.error_suggestion)}</div>}
            {step.metadata.retry_count !== undefined && (
              <div>
                重试 {String(step.metadata.retry_count)}
                {step.metadata.max_retries !== undefined ? ` / ${String(step.metadata.max_retries)}` : ''}
              </div>
            )}
            {step.metadata.message && <div>{String(step.metadata.message)}</div>}
          </div>
        )}

        {(step.error_type || step.error_suggestion) && (
          <div className="mt-2 rounded border border-destructive/20 bg-destructive/10 p-2 text-xs">
            {step.error_type && <div className="font-medium text-destructive">错误类型: {step.error_type}</div>}
            {step.error_suggestion && <p className="mt-1 text-muted-foreground">建议: {step.error_suggestion}</p>}
          </div>
        )}

        {(step.retry_count !== undefined || step.max_retries !== undefined) && (
          <div className="mt-2">
            <Badge variant="outline" className="text-xs">
              重试 {step.retry_count ?? 0}/{step.max_retries ?? 3}
            </Badge>
          </div>
        )}

        {step.timestamp && <p className="mt-2 text-xs text-muted-foreground">{formatTimestamp(step.timestamp)}</p>}
      </div>
    </div>
  );
}

export function ThinkingSteps({ steps, defaultOpen = true }: ThinkingStepsProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  useEffect(() => {
    setIsOpen(defaultOpen);
  }, [defaultOpen]);

  if (steps.length === 0) {
    return null;
  }

  const successCount = steps.filter((step) => deriveStatus(step) === 'success').length;
  const errorCount = steps.filter((step) => deriveStatus(step) === 'error').length;
  const loadingCount = steps.filter((step) => deriveStatus(step) === 'loading').length;

  return (
    <Card className="mb-3 rounded-lg border-zinc-200 shadow-sm">
      <Collapsible open={isOpen} onOpenChange={setIsOpen}>
        <div className="border-b border-zinc-200 px-4 py-3">
          <CollapsibleTrigger className="flex w-full items-center justify-between transition-opacity hover:opacity-80">
            <div className="flex items-center gap-3">
              <span className="font-medium">查询过程</span>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="text-xs">{steps.length} 步</Badge>
                {successCount > 0 && <Badge variant="outline" className="text-xs text-emerald-600">完成 {successCount}</Badge>}
                {errorCount > 0 && <Badge variant="outline" className="text-xs text-red-600">错误 {errorCount}</Badge>}
                {loadingCount > 0 && <Badge variant="outline" className="text-xs text-blue-600">进行中 {loadingCount}</Badge>}
              </div>
            </div>
            {isOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </CollapsibleTrigger>
        </div>
        <CollapsibleContent>
          <div className="space-y-3 p-4">
            {steps.map((step, index) => (
              <StepItem key={`${step.step_type}-${index}`} step={step} />
            ))}
          </div>
        </CollapsibleContent>
      </Collapsible>
    </Card>
  );
}
