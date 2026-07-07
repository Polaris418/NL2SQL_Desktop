import React, { useState } from 'react';
import { Book, ChevronRight, Cpu, Database, FileText, MessageSquare, Settings, Waypoints } from 'lucide-react';
import { useNavigate } from 'react-router';
import { cn } from '../ui/utils';

interface SettingItem {
  id: string;
  title: string;
  description: string;
  icon: React.ReactNode;
  path: string;
  category: string;
}

const settingItems: SettingItem[] = [
  {
    id: 'llm-settings',
    title: '模型与 API',
    description: '配置本地或云端 LLM Provider、模型名称、Base URL 和 API Key。',
    icon: <Cpu className="h-4 w-4" />,
    path: '/settings/llm',
    category: 'system',
  },
  {
    id: 'embedding-settings',
    title: 'Embedding Provider',
    description: '配置 Schema RAG 和知识库使用的外接或本地向量化模型。',
    icon: <Waypoints className="h-4 w-4" />,
    path: '/settings/embedding',
    category: 'system',
  },
  {
    id: 'prompts',
    title: 'Prompt 配置',
    description: '自定义 SQL 生成、查询改写、错误分析等提示词。',
    icon: <FileText className="h-4 w-4" />,
    path: '/prompts',
    category: 'system',
  },
  {
    id: 'assistant-config',
    title: 'AI 助手',
    description: '配置悬浮助手的模型、系统提示词和回答方式。',
    icon: <MessageSquare className="h-4 w-4" />,
    path: '/assistant-config',
    category: 'assistant',
  },
  {
    id: 'knowledge-base',
    title: '知识库',
    description: '管理结构化知识和文档，支持 RAG 智能检索。',
    icon: <Book className="h-4 w-4" />,
    path: '/knowledge-base',
    category: 'assistant',
  },
  {
    id: 'connections',
    title: '数据库连接',
    description: '创建、测试和同步本地或云端数据库连接。',
    icon: <Database className="h-4 w-4" />,
    path: '/connections',
    category: 'data',
  },
];

const categories = [
  { id: 'all', name: '全部' },
  { id: 'system', name: '系统' },
  { id: 'assistant', name: '助手' },
  { id: 'data', name: '数据' },
];

export const SettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const [selectedCategory, setSelectedCategory] = useState('all');

  const filteredItems =
    selectedCategory === 'all'
      ? settingItems
      : settingItems.filter((item) => item.category === selectedCategory);

  return (
    <div className="h-full overflow-auto bg-white">
      <div className="mx-auto max-w-5xl p-4">
        <section className="rounded-lg border border-zinc-200 bg-zinc-50 p-4">
          <div className="flex items-start gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-md bg-zinc-950 text-white">
              <Settings className="h-4.5 w-4.5" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-zinc-950">偏好设置</h2>
              <p className="mt-1 max-w-2xl text-sm leading-6 text-zinc-600">
                配置模型 Provider、Embedding、数据库连接和知识库。敏感信息会由本地后端加密保存。
              </p>
            </div>
          </div>
        </section>

        <div className="mt-4 flex gap-2">
          {categories.map((category) => (
            <button
              key={category.id}
              onClick={() => setSelectedCategory(category.id)}
              className={cn(
                'rounded-md border px-3 py-1.5 text-sm transition',
                selectedCategory === category.id
                  ? 'border-zinc-950 bg-zinc-950 text-white'
                  : 'border-zinc-200 bg-white text-zinc-700 hover:bg-zinc-50',
              )}
            >
              {category.name}
            </button>
          ))}
        </div>

        <div className="mt-4 overflow-hidden rounded-lg border border-zinc-200 bg-white">
          {filteredItems.map((item, index) => (
            <button
              key={item.id}
              onClick={() => navigate(item.path)}
              className={cn(
                'flex w-full items-center justify-between gap-4 px-4 py-3 text-left transition hover:bg-zinc-50',
                index > 0 && 'border-t border-zinc-200',
              )}
            >
              <div className="flex min-w-0 items-start gap-3">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-zinc-100 text-zinc-800">
                  {item.icon}
                </div>
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-zinc-950">{item.title}</h3>
                  <p className="mt-0.5 text-sm leading-5 text-zinc-500">{item.description}</p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-zinc-400" />
            </button>
          ))}
        </div>

        <section className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm leading-6 text-amber-800">
          <div className="font-medium text-amber-950">索引提示</div>
          <p className="mt-1">
            修改 Embedding Provider 后，已有向量索引不会自动迁移。需要在 RAG 页面对连接重新构建索引。
          </p>
        </section>
      </div>
    </div>
  );
};
