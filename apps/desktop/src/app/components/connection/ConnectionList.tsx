import { useEffect, useState } from 'react';
import { CheckCircle2, Database, Loader2, RefreshCw, Trash2, XCircle, Zap } from 'lucide-react';
import { Button } from '../ui/button';
import { Badge } from '../ui/badge';
import { ScrollArea } from '../ui/scroll-area';
import { useConnectionStore } from '../../store/connectionStore';
import { cn } from '../ui/utils';

function getConnectionEndpoint(connection: {
  db_type: string;
  host?: string;
  port?: number;
  database?: string;
  file_path?: string;
}) {
  if (connection.db_type === 'sqlite') {
    return connection.file_path || connection.database || 'SQLite 文件';
  }
  return `${connection.host}:${connection.port}/${connection.database}`;
}

export function ConnectionList() {
  const {
    connections,
    activeConnectionId,
    isLoading,
    fetchConnections,
    deleteConnection,
    setActiveConnection,
    syncSchema,
    testConnection,
  } = useConnectionStore();
  const [testingConnectionId, setTestingConnectionId] = useState<string | null>(null);

  useEffect(() => {
    void fetchConnections();
  }, [fetchConnections]);

  if (isLoading && connections.length === 0) {
    return (
      <section className="rounded-lg border border-zinc-200 bg-white p-4">
        <div className="text-sm font-semibold text-zinc-950">数据库连接</div>
        <p className="mt-2 text-sm text-zinc-500">正在加载连接...</p>
      </section>
    );
  }

  if (connections.length === 0) {
    return (
      <section className="rounded-lg border border-zinc-200 bg-white p-4">
        <div className="text-sm font-semibold text-zinc-950">数据库连接</div>
        <p className="mt-2 text-sm text-zinc-500">暂无连接，请先在右侧创建数据库连接。</p>
      </section>
    );
  }

  return (
    <section className="rounded-lg border border-zinc-200 bg-white">
      <div className="flex items-center justify-between border-b border-zinc-200 px-4 py-3">
        <div>
          <div className="text-[11px] font-semibold uppercase tracking-[0.22em] text-zinc-500">Connections</div>
          <div className="mt-0.5 text-sm font-semibold text-zinc-950">数据库连接</div>
        </div>
        <Button variant="ghost" size="icon" onClick={() => void fetchConnections()} className="h-8 w-8 rounded-md text-zinc-600 hover:bg-zinc-100">
          <RefreshCw className="h-4 w-4" />
        </Button>
      </div>

      <ScrollArea className="max-h-[calc(100dvh-250px)]">
        <div className="space-y-2 p-2">
          {connections.map((connection) => {
            const isActive = activeConnectionId === connection.id;
            return (
              <div
                key={connection.id}
                className={cn(
                  'w-full rounded-md border p-3 text-left transition',
                  isActive
                    ? 'border-zinc-950 bg-zinc-50'
                    : 'border-zinc-200 bg-white hover:border-zinc-300 hover:bg-zinc-50',
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    className="flex min-w-0 flex-1 items-start gap-2.5 text-left"
                    onClick={() => setActiveConnection(connection.id)}
                  >
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-zinc-100 text-zinc-800">
                      <Database className="h-4 w-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h4 className="truncate text-sm font-semibold text-zinc-950">{connection.name}</h4>
                        <Badge variant="outline" className="rounded border-zinc-200 bg-white px-1.5 py-0 text-[10px] uppercase text-zinc-600">
                          {connection.db_type}
                        </Badge>
                      </div>
                      <div className="mt-1 flex items-center gap-1.5 text-xs text-zinc-600">
                        {connection.is_online ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
                            <span>在线</span>
                          </>
                        ) : (
                          <>
                            <XCircle className="h-3.5 w-3.5 text-zinc-400" />
                            <span>离线</span>
                          </>
                        )}
                      </div>
                      <p className="mt-1.5 truncate text-xs text-zinc-500">{getConnectionEndpoint(connection)}</p>
                    </div>
                  </button>

                  <div className="flex shrink-0 gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 rounded-md text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                      onClick={async (event) => {
                        event.stopPropagation();
                        setTestingConnectionId(connection.id);
                        try {
                          await testConnection(connection.id);
                        } finally {
                          setTestingConnectionId((current) => (current === connection.id ? null : current));
                        }
                      }}
                      title="测试连接"
                    >
                      {testingConnectionId === connection.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Zap className="h-3.5 w-3.5" />
                      )}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 rounded-md text-zinc-600 hover:bg-zinc-100 hover:text-zinc-950"
                      onClick={(event) => {
                        event.stopPropagation();
                        void syncSchema(connection.id);
                      }}
                      title="同步 Schema"
                    >
                      <RefreshCw className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 rounded-md text-zinc-600 hover:bg-zinc-100 hover:text-red-600"
                      onClick={(event) => {
                        event.stopPropagation();
                        if (confirm(`确定删除连接 "${connection.name}" 吗？`)) {
                          void deleteConnection(connection.id);
                        }
                      }}
                      title="删除连接"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </ScrollArea>
    </section>
  );
}
