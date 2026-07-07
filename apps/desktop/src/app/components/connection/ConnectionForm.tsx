import { useState } from 'react';
import { AlertCircle, Plus, ShieldCheck } from 'lucide-react';
import { Button } from '../ui/button';
import { Input } from '../ui/input';
import { Label } from '../ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../ui/select';
import { Alert, AlertDescription } from '../ui/alert';
import type { ConnectionConfig, DBType } from '../../types/connection';
import { useConnectionStore } from '../../store/connectionStore';

export function ConnectionForm() {
  const { addConnection } = useConnectionStore();
  const [config, setConfig] = useState<ConnectionConfig>({
    name: '',
    db_type: 'postgresql',
    host: 'localhost',
    port: 5432,
    username: '',
    password: '',
    database: '',
    file_path: '',
  });
  const [isCreating, setIsCreating] = useState(false);
  const [validationErrors, setValidationErrors] = useState<string[]>([]);

  const handleChange = (field: keyof ConnectionConfig, value: any) => {
    setConfig((previous) => ({ ...previous, [field]: value }));
    setValidationErrors([]);
  };

  const handleDbTypeChange = (dbType: DBType) => {
    const defaultPorts: Record<DBType, number> = {
      postgresql: 5432,
      mysql: 3306,
      sqlite: 0,
    };

    const nextConfig: Partial<ConnectionConfig> = {
      db_type: dbType,
      port: defaultPorts[dbType],
    };

    if (dbType === 'sqlite') {
      nextConfig.host = '';
      nextConfig.port = 0;
      nextConfig.username = '';
      nextConfig.password = '';
    } else {
      nextConfig.host = 'localhost';
      nextConfig.file_path = '';
    }

    setConfig((previous) => ({ ...previous, ...nextConfig }));
    setValidationErrors([]);
  };

  const validateForm = () => {
    const errors: string[] = [];

    if (!config.name.trim()) {
      errors.push('连接名称不能为空');
    }

    if (!config.database.trim()) {
      errors.push(config.db_type === 'sqlite' ? '数据库文件名不能为空' : '数据库名称不能为空');
    }

    if (config.db_type !== 'sqlite') {
      if (!config.host?.trim()) {
        errors.push('主机地址不能为空');
      }
      if (!config.port || config.port <= 0) {
        errors.push('端口必须大于 0');
      }
      if (!config.username?.trim()) {
        errors.push('用户名不能为空');
      }
      if (!config.password?.trim()) {
        errors.push('密码不能为空');
      }
    }

    setValidationErrors(errors);
    return errors.length === 0;
  };

  const handleCreate = async () => {
    if (!validateForm()) {
      return;
    }

    setIsCreating(true);
    try {
      const result = await addConnection(config);
      if (result) {
        setConfig({
          name: '',
          db_type: 'postgresql',
          host: 'localhost',
          port: 5432,
          username: '',
          password: '',
          database: '',
          file_path: '',
        });
        setValidationErrors([]);
      }
    } finally {
      setIsCreating(false);
    }
  };

  const isSQLite = config.db_type === 'sqlite';

  return (
    <section className="rounded-lg border border-zinc-200 bg-white">
      <div className="border-b border-zinc-200 px-4 py-3">
        <div className="flex items-center gap-2 text-sm font-semibold text-zinc-950">
          <span className="flex h-7 w-7 items-center justify-center rounded-md bg-zinc-950 text-white">
            <Plus className="h-4 w-4" />
          </span>
          新建数据库连接
        </div>
        <p className="mt-1 text-xs text-zinc-500">配置本地或云端数据库，保存后可测试连接并同步 Schema。</p>
      </div>

      <div className="space-y-3 p-4">
        {validationErrors.length > 0 && (
          <Alert variant="destructive" className="rounded-md">
            <AlertCircle className="h-4 w-4" />
            <AlertDescription>
              <ul className="list-inside list-disc space-y-1">
                {validationErrors.map((error) => (
                  <li key={error}>{error}</li>
                ))}
              </ul>
            </AlertDescription>
          </Alert>
        )}

        <div className="grid gap-3 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="name">连接名称 <span className="text-destructive">*</span></Label>
            <Input
              id="name"
              placeholder="例如：生产数据库"
              value={config.name}
              onChange={(event) => handleChange('name', event.target.value)}
              className="h-9 rounded-md border-zinc-200 bg-zinc-50 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="db_type">数据库类型 <span className="text-destructive">*</span></Label>
            <Select value={config.db_type} onValueChange={handleDbTypeChange}>
              <SelectTrigger id="db_type" className="h-9 rounded-md border-zinc-200 bg-zinc-50 text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="postgresql">PostgreSQL</SelectItem>
                <SelectItem value="mysql">MySQL</SelectItem>
                <SelectItem value="sqlite">SQLite</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {!isSQLite && (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="host">主机地址 <span className="text-destructive">*</span></Label>
                <Input
                  id="host"
                  placeholder="localhost"
                  value={config.host}
                  onChange={(event) => handleChange('host', event.target.value)}
                  className="h-9 rounded-md border-zinc-200 bg-zinc-50 text-sm"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="port">端口 <span className="text-destructive">*</span></Label>
                <Input
                  id="port"
                  type="number"
                  value={config.port}
                  onChange={(event) => handleChange('port', parseInt(event.target.value, 10) || 0)}
                  className="h-9 rounded-md border-zinc-200 bg-zinc-50 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="username">用户名 <span className="text-destructive">*</span></Label>
                <Input
                  id="username"
                  placeholder="数据库用户名"
                  value={config.username}
                  onChange={(event) => handleChange('username', event.target.value)}
                  className="h-9 rounded-md border-zinc-200 bg-zinc-50 text-sm"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password">密码 <span className="text-destructive">*</span></Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="数据库密码"
                  value={config.password}
                  onChange={(event) => handleChange('password', event.target.value)}
                  className="h-9 rounded-md border-zinc-200 bg-zinc-50 text-sm"
                />
              </div>
            </div>
          </>
        )}

        <div className="space-y-1.5">
          <Label htmlFor="database">
            {isSQLite ? '数据库文件名' : '数据库名称'} <span className="text-destructive">*</span>
          </Label>
          <Input
            id="database"
            placeholder={isSQLite ? 'database.db' : 'my_database'}
            value={config.database}
            onChange={(event) => handleChange('database', event.target.value)}
            className="h-9 rounded-md border-zinc-200 bg-zinc-50 text-sm"
          />
          {isSQLite && (
            <p className="text-xs text-zinc-500">可以只填写文件名，也可以在下方填写完整文件路径。</p>
          )}
        </div>

        {isSQLite && (
          <div className="space-y-1.5">
            <Label htmlFor="file_path">文件路径（可选）</Label>
            <Input
              id="file_path"
              placeholder="C:\\data\\database.db"
              value={config.file_path}
              onChange={(event) => handleChange('file_path', event.target.value)}
              className="h-9 rounded-md border-zinc-200 bg-zinc-50 text-sm"
            />
            <p className="text-xs text-zinc-500">后续可以接入 Tauri 原生文件选择器，避免手动输入路径。</p>
          </div>
        )}

        <Button
          onClick={() => void handleCreate()}
          disabled={isCreating}
          className="h-9 w-full rounded-md bg-zinc-950 text-white hover:bg-zinc-800"
        >
          {isCreating ? '创建中...' : '创建连接'}
        </Button>

        <div className="flex items-start gap-2 rounded-md border border-zinc-200 bg-zinc-50 px-3 py-2 text-xs leading-5 text-zinc-600">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-zinc-900" />
          连接创建后，系统会尝试同步 Schema。你也可以在列表中手动测试连接或重新同步。
        </div>
      </div>
    </section>
  );
}
