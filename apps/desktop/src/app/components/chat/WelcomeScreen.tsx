import { useEffect, useMemo } from 'react';
import { ArrowRight, BarChart3, DatabaseZap, FileQuestion, Lightbulb, Link, Search, ShieldCheck, TrendingUp } from 'lucide-react';
import { Badge } from '../ui/badge';
import { useConnectionStore } from '../../store/connectionStore';
import type { ColumnInfo, TableSchema } from '../../types/connection';

interface WelcomeScreenProps {
  activeConnectionId: string;
  onSelectQuery: (query: string) => void;
}

interface GeneratedQuestion {
  category: string;
  question: string;
  description: string;
  score: number;
}

const categoryIcons: Record<string, React.ReactNode> = {
  数据概览: <BarChart3 className="h-4 w-4" />,
  数据统计: <TrendingUp className="h-4 w-4" />,
  数据查询: <Search className="h-4 w-4" />,
  关联查询: <Link className="h-4 w-4" />,
  数据分析: <Lightbulb className="h-4 w-4" />,
};

function tableDisplayName(table: TableSchema) {
  return table.comment || table.table_comment || table.name || table.table_name || '数据表';
}

function tableId(table: TableSchema) {
  return table.name || table.table_name || '数据表';
}

function tableQuestionLabel(table: TableSchema) {
  const id = tableId(table);
  const display = tableDisplayName(table);
  return display && display !== id ? `${id}（${display}）` : id;
}

function columnDisplayName(column: ColumnInfo) {
  return column.comment || column.name;
}

function normalizeName(value = '') {
  return value.toLowerCase();
}

function tableHas(table: TableSchema, patterns: RegExp[]) {
  const text = normalizeName(`${table.name} ${table.table_name} ${table.comment || ''} ${table.table_comment || ''}`);
  return patterns.some((pattern) => pattern.test(text));
}

function findColumn(table: TableSchema, patterns: RegExp[]) {
  return table.columns.find((column) => {
    const text = normalizeName(`${column.name} ${column.comment || ''} ${column.type || ''}`);
    return patterns.some((pattern) => pattern.test(text));
  });
}

function isNumericColumn(column: ColumnInfo) {
  return /(int|decimal|numeric|number|float|double|real|bigint|smallint|tinyint)/i.test(column.type || '');
}

function isTimeColumn(column: ColumnInfo) {
  return /(date|time|timestamp|datetime)/i.test(column.type || '') || /(created|updated|used|time|date|时间|日期)/i.test(`${column.name} ${column.comment || ''}`);
}

function uniqueQuestions(items: GeneratedQuestion[]) {
  const seen = new Set<string>();
  return items
    .filter((item) => {
      const key = item.question.trim();
      if (!key || seen.has(key)) {
        return false;
      }
      seen.add(key);
      return true;
    })
    .sort((a, b) => b.score - a.score);
}

function buildSchemaAwareQuestions(tables: TableSchema[]): GeneratedQuestion[] {
  const questions: GeneratedQuestion[] = [];
  const realTables = tables.filter((table) => table.name || table.table_name);
  const userTable = realTables.find((table) => tableHas(table, [/user|用户|member|account/]));
  const usageTable = realTables.find((table) => tableHas(table, [/usage|使用|log|日志|行为|event|activity/]));
  const toolTable = realTables.find((table) => tableHas(table, [/tool|工具|product|产品|item|商品/]));
  const orderTable = realTables.find((table) => tableHas(table, [/order|订单|sale|销售|交易|payment|支付/]));
  const notificationTable = realTables.find((table) => tableHas(table, [/notification|notice|消息|通知/]));

  if (usageTable && findColumn(usageTable, [/user.*id|用户.*id|用户/])) {
    const timeColumn = findColumn(usageTable, [/used_at|使用时间|usage.*time|created_at|创建时间|time|日期/]);
    questions.push({
      category: '数据查询',
      question: `查询 ${tableQuestionLabel(usageTable)} 最近一周的活跃用户数量`,
      description: `${tableDisplayName(usageTable)}${timeColumn ? `，按 ${columnDisplayName(timeColumn)} 过滤` : ''}`,
      score: 100,
    });
  }

  if (usageTable && toolTable) {
    questions.push({
      category: '数据统计',
      question: `查询 ${tableQuestionLabel(usageTable)} 最近 30 天使用次数最多的工具`,
      description: `基于 ${tableId(usageTable)} 和 ${tableId(toolTable)} 做排行`,
      score: 96,
    });
  }

  if (userTable) {
    const timeColumn = findColumn(userTable, [/created_at|注册|创建时间|create.*time/]);
    questions.push({
      category: '数据统计',
      question: `统计 ${tableQuestionLabel(userTable)} 最近 30 天新增用户数量`,
      description: `${tableDisplayName(userTable)}${timeColumn ? `，按 ${columnDisplayName(timeColumn)} 统计` : ''}`,
      score: 88,
    });
  }

  if (notificationTable) {
    questions.push({
      category: '数据分析',
      question: `统计 ${tableQuestionLabel(notificationTable)} 最近 30 天每天的通知数量和阅读率`,
      description: `基于 ${tableId(notificationTable)} 分析消息触达`,
      score: 86,
    });
  }

  if (orderTable) {
    const amountColumn = findColumn(orderTable, [/amount|price|total|金额|价格|收入|销售额/]);
    const timeColumn = findColumn(orderTable, [/created_at|paid_at|时间|日期|date/]);
    questions.push({
      category: '数据统计',
      question: amountColumn
        ? `计算 ${tableQuestionLabel(orderTable)} 最近 30 天的${columnDisplayName(amountColumn)}总额`
        : `统计 ${tableQuestionLabel(orderTable)} 最近 30 天的订单数量`,
      description: `${tableDisplayName(orderTable)}${timeColumn ? `，按 ${columnDisplayName(timeColumn)} 过滤` : ''}`,
      score: 84,
    });
  }

  for (const table of realTables.slice(0, 8)) {
    const name = tableQuestionLabel(table);
    const timeColumn = table.columns.find(isTimeColumn);
    const numericColumn = table.columns.find((column) => isNumericColumn(column) && !/id$/i.test(column.name));
    const statusColumn = findColumn(table, [/status|state|状态|类型|type/]);

    questions.push({
      category: '数据概览',
      question: `统计${name}的总记录数`,
      description: `快速了解 ${tableId(table)} 的数据量`,
      score: 60,
    });

    if (timeColumn) {
      questions.push({
        category: '数据分析',
        question: `按天统计最近 30 天的${name}变化趋势`,
        description: `使用 ${columnDisplayName(timeColumn)} 做时间趋势`,
        score: 58,
      });
    }

    if (statusColumn) {
      questions.push({
        category: '数据统计',
        question: `按${columnDisplayName(statusColumn)}统计${name}数量`,
        description: `查看 ${table.name} 的状态分布`,
        score: 56,
      });
    }

    if (numericColumn) {
      questions.push({
        category: '数据统计',
        question: `统计${name}的${columnDisplayName(numericColumn)}总和和平均值`,
        description: `对 ${numericColumn.name} 做聚合分析`,
        score: 54,
      });
    }
  }

  if (userTable && usageTable) {
    questions.push({
      category: '关联查询',
      question: `查询 ${tableQuestionLabel(userTable)} 及其最近一次使用记录`,
      description: `关联 ${tableId(userTable)} 与 ${tableId(usageTable)}`,
      score: 72,
    });
  }

  return uniqueQuestions(questions);
}

function fallbackQuestions(): GeneratedQuestion[] {
  return [
    {
      category: '数据概览',
      question: '统计当前数据库每张表的数据量',
      description: '连接 Schema 加载后会生成更具体的问题',
      score: 1,
    },
    {
      category: '数据查询',
      question: '查询最近创建的 10 条记录',
      description: '适用于包含时间字段的表',
      score: 1,
    },
  ];
}

export function WelcomeScreen({ activeConnectionId, onSelectQuery }: WelcomeScreenProps) {
  const { connections, schemaCache, getSchema } = useConnectionStore();
  const activeConnection = connections.find((connection) => connection.id === activeConnectionId);
  const schemaEntry = schemaCache[activeConnectionId];
  const tables = schemaEntry?.tables ?? [];

  useEffect(() => {
    if (activeConnectionId && !schemaCache[activeConnectionId]) {
      void getSchema(activeConnectionId);
    }
  }, [activeConnectionId, getSchema, schemaCache]);

  const generatedQuestions = useMemo(() => {
    const items = tables.length > 0 ? buildSchemaAwareQuestions(tables) : fallbackQuestions();
    return items.slice(0, 12);
  }, [tables]);

  const groupedQuestions = useMemo(() => {
    const groups = new Map<string, GeneratedQuestion[]>();
    for (const question of generatedQuestions) {
      const existing = groups.get(question.category) ?? [];
      if (existing.length < 3) {
        existing.push(question);
        groups.set(question.category, existing);
      }
    }
    return Array.from(groups.entries()).slice(0, 4);
  }, [generatedQuestions]);

  return (
    <div className="mx-auto max-w-5xl px-4 py-5">
      <section className="rounded-lg border border-zinc-200 bg-zinc-50 p-5">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="min-w-0">
            <Badge variant="outline" className="rounded-md border-zinc-200 bg-white text-zinc-700">
              {activeConnection ? `${activeConnection.name} / ${activeConnection.database}` : 'Schema-aware SQL'}
            </Badge>
            <h2 className="mt-3 text-xl font-semibold text-zinc-950">根据当前数据库生成的问题模板</h2>
            <p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-600">
              系统会读取当前连接的表名、字段、注释和字段类型，生成适合这个数据库的问题。切换连接后，这里的模板也会跟着变化。
            </p>
          </div>
          <div className="grid min-w-[260px] gap-2 text-xs text-zinc-600">
            <div className="flex items-center gap-2 rounded-md border border-zinc-200 bg-white px-3 py-2">
              <DatabaseZap className="h-4 w-4 text-zinc-800" />
              已识别 {tables.length} 张表
            </div>
            <div className="flex items-center gap-2 rounded-md border border-zinc-200 bg-white px-3 py-2">
              <ShieldCheck className="h-4 w-4 text-zinc-800" />
              只生成当前库可回答的问题
            </div>
          </div>
        </div>
      </section>

      <section className="mt-4 grid grid-cols-1 gap-3 lg:grid-cols-2">
        {groupedQuestions.map(([category, questions]) => {
          const icon = categoryIcons[category] || <FileQuestion className="h-4 w-4" />;

          return (
            <div key={category} className="rounded-lg border border-zinc-200 bg-white">
              <div className="flex items-center gap-3 border-b border-zinc-200 px-4 py-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-md bg-zinc-950 text-white">
                  {icon}
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-zinc-950">{category}</h3>
                  <p className="text-xs text-zinc-500">点击后立即发起查询</p>
                </div>
                <Badge variant="outline" className="ml-auto rounded-md border-zinc-200 bg-zinc-50 text-zinc-600">
                  {questions.length}
                </Badge>
              </div>

              <div className="space-y-1 p-2">
                {questions.map((example, index) => (
                  <button
                    key={`${category}-${index}-${example.question}`}
                    onClick={() => onSelectQuery(example.question)}
                    className="group flex w-full items-start justify-between gap-3 rounded-md px-3 py-2.5 text-left transition hover:bg-zinc-50"
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-medium text-zinc-900">{example.question}</span>
                      <span className="mt-0.5 block text-xs text-zinc-500">{example.description}</span>
                    </span>
                    <ArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-zinc-400 transition group-hover:translate-x-0.5 group-hover:text-zinc-900" />
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </section>
    </div>
  );
}
