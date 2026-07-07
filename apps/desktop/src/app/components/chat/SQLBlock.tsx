import { useState } from 'react';
import { Check, Copy, Edit, Loader2, Play } from 'lucide-react';
import Editor from '@monaco-editor/react';
import hljs from 'highlight.js/lib/core';
import sqlLanguage from 'highlight.js/lib/languages/sql';
import 'highlight.js/styles/github.css';
import { Alert, AlertDescription } from '../ui/alert';
import { Button } from '../ui/button';
import { Card } from '../ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from '../ui/dialog';

hljs.registerLanguage('sql', sqlLanguage);

interface SQLBlockProps {
  sql: string;
  onExecute?: (sql: string) => void;
  isExecuting?: boolean;
  executionError?: string;
}

function formatSql(input: string) {
  return input
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\s+(FROM|WHERE|GROUP BY|ORDER BY|HAVING|LIMIT)\s+/gi, '\n$1 ')
    .replace(/\s+((?:LEFT|RIGHT|INNER|OUTER|FULL)?\s*JOIN)\s+/gi, '\n$1 ')
    .replace(/\s+(AND|OR)\s+/gi, '\n  $1 ')
    .replace(/,\s*/g, ', ')
    .replace(/\s*;\s*$/, ';');
}

export function SQLBlock({ sql, onExecute, isExecuting, executionError }: SQLBlockProps) {
  const [copied, setCopied] = useState(false);
  const [editedSql, setEditedSql] = useState(sql);
  const [isDialogOpen, setIsDialogOpen] = useState(false);

  const formattedSql = formatSql(sql);
  const highlightedCode = hljs.highlight(formattedSql, { language: 'sql' }).value;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(formattedSql);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch (error) {
      console.error('Failed to copy:', error);
    }
  };

  const handleExecuteEdited = () => {
    if (onExecute && editedSql.trim()) {
      onExecute(editedSql.trim());
      setIsDialogOpen(false);
    }
  };

  const handleOpenChange = (open: boolean) => {
    if (open) {
      setEditedSql(formattedSql);
    }
    setIsDialogOpen(open);
  };

  return (
    <Card className="mb-3 overflow-hidden rounded-lg border-zinc-200 shadow-sm">
      <div className="flex items-center justify-between border-b border-zinc-200 bg-zinc-950 px-4 py-3 text-white">
        <div>
          <div className="text-[11px] uppercase tracking-[0.24em] text-white/55">SQL Draft</div>
          <span className="mt-1 block text-sm font-semibold">生成的 SQL</span>
        </div>
        <div className="flex gap-2">
          <Button variant="ghost" size="sm" className="text-white hover:bg-white/10 hover:text-white" onClick={handleCopy}>
            {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
            <span className="ml-1">{copied ? '已复制' : '复制'}</span>
          </Button>
          {onExecute && (
            <Dialog open={isDialogOpen} onOpenChange={handleOpenChange}>
              <DialogTrigger asChild>
                <Button variant="ghost" size="sm" className="text-white hover:bg-white/10 hover:text-white">
                  <Edit className="h-4 w-4" />
                  <span className="ml-1">编辑</span>
                </Button>
              </DialogTrigger>
              <DialogContent className="max-h-[80vh] max-w-4xl">
                <DialogHeader>
                  <DialogTitle>编辑并执行 SQL</DialogTitle>
                </DialogHeader>
                <div className="space-y-4">
                  {executionError && (
                    <Alert variant="destructive">
                      <AlertDescription>{executionError}</AlertDescription>
                    </Alert>
                  )}
                  <div className="overflow-hidden rounded-lg border">
                    <Editor
                      height="400px"
                      defaultLanguage="sql"
                      value={editedSql}
                      onChange={(value) => setEditedSql(value || '')}
                      theme="vs-dark"
                      options={{
                        minimap: { enabled: false },
                        fontSize: 14,
                        lineNumbers: 'on',
                        scrollBeyondLastLine: false,
                        automaticLayout: true,
                        tabSize: 2,
                        wordWrap: 'on',
                      }}
                    />
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button variant="outline" onClick={() => setIsDialogOpen(false)}>
                      取消
                    </Button>
                    <Button onClick={handleExecuteEdited} disabled={!editedSql.trim() || isExecuting}>
                      {isExecuting ? (
                        <>
                          <Loader2 className="mr-1 h-4 w-4 animate-spin" />
                          执行中...
                        </>
                      ) : (
                        <>
                          <Play className="mr-1 h-4 w-4" />
                          执行
                        </>
                      )}
                    </Button>
                  </div>
                </div>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>
      <div className="overflow-x-auto bg-zinc-50 p-4">
        <pre className="whitespace-pre-wrap break-words rounded-md border border-zinc-200 bg-white px-4 py-4 text-sm leading-7 text-black">
          <code
            dangerouslySetInnerHTML={{ __html: highlightedCode }}
            className="language-sql block min-w-full whitespace-pre-wrap break-words font-mono text-[14px] leading-7 text-black"
          />
        </pre>
      </div>
    </Card>
  );
}
