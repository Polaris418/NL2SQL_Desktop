import { useEffect } from 'react';
import { Database, PlugZap } from 'lucide-react';
import { useConnectionStore } from '../../store/connectionStore';
import { ConnectionList } from './ConnectionList';
import { ConnectionForm } from './ConnectionForm';

export function ConnectionsPage() {
  const { connections, activeConnectionId, fetchConnections } = useConnectionStore();

  useEffect(() => {
    void fetchConnections();
  }, [fetchConnections]);

  const activeConnection = connections.find((connection) => connection.id === activeConnectionId) ?? null;
  const onlineCount = connections.filter((connection) => connection.is_online).length;

  return (
    <div className="h-full overflow-auto bg-white">
      <div className="mx-auto flex min-h-full max-w-6xl flex-col gap-3 p-4">
        <section className="grid gap-3 md:grid-cols-3">
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-zinc-500">
              <Database className="h-3.5 w-3.5 text-zinc-800" />
              Total
            </div>
            <div className="mt-2 text-2xl font-semibold text-zinc-950">{connections.length}</div>
            <div className="text-xs text-zinc-500">已配置连接</div>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.2em] text-zinc-500">
              <PlugZap className="h-3.5 w-3.5 text-zinc-800" />
              Online
            </div>
            <div className="mt-2 text-2xl font-semibold text-zinc-950">{onlineCount}</div>
            <div className="text-xs text-zinc-500">可直接查询</div>
          </div>
          <div className="rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-3">
            <div className="text-xs font-semibold uppercase tracking-[0.2em] text-zinc-500">Active</div>
            <div className="mt-2 truncate text-lg font-semibold text-zinc-950">
              {activeConnection?.name ?? '未选择'}
            </div>
            <div className="text-xs text-zinc-500">
              {activeConnection?.is_online ? '当前连接在线' : '请选择一个在线连接'}
            </div>
          </div>
        </section>

        <div className="grid min-h-0 gap-3 xl:grid-cols-[1fr_0.92fr] xl:items-start">
          <ConnectionList />
          <ConnectionForm />
        </div>
      </div>
    </div>
  );
}
