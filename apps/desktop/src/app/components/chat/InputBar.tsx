import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import { Loader2, Send, Sparkles } from 'lucide-react';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { Textarea } from '../ui/textarea';

interface InputBarProps {
  onSend: (message: string) => void;
  disabled?: boolean;
  placeholder?: string;
  isLoading?: boolean;
}

export function InputBar({ onSend, disabled, placeholder, isLoading }: InputBarProps) {
  const [input, setInput] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const charCount = input.length;
  const maxChars = 2000;
  const isOverLimit = charCount > maxChars;
  const canSend = input.trim() && !disabled && !isOverLimit && !isLoading;

  const handleSend = () => {
    if (!canSend) {
      return;
    }
    onSend(input.trim());
    setInput('');
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      handleSend();
    }
  };

  useEffect(() => {
    if (!disabled && !isLoading && textareaRef.current) {
      textareaRef.current.focus();
    }
  }, [disabled, isLoading]);

  return (
    <div className="border-t border-zinc-200 bg-zinc-50 px-4 py-2">
      <div className="mx-auto max-w-5xl">
        <div className="rounded-lg border border-zinc-200 bg-white px-2.5 py-2 shadow-sm">
          <div className="flex items-end gap-2">
            <div className="relative flex-1">
              <Textarea
                ref={textareaRef}
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={placeholder || '用自然语言提问，例如：查询最近一周的活跃用户数量'}
                className="min-h-[44px] max-h-[112px] resize-none rounded-md border-zinc-200 bg-zinc-50 px-3 py-3 pr-16 text-[13px] leading-5 shadow-none focus-visible:ring-1"
                disabled={disabled || isLoading}
              />
              <div className="absolute bottom-2.5 right-2.5 flex items-center gap-2">
                {charCount > 0 && (
                  <Badge variant={isOverLimit ? 'destructive' : 'secondary'} className="rounded border-0 bg-zinc-100 px-2 py-0.5 text-[11px] text-zinc-600">
                    {charCount}/{maxChars}
                  </Badge>
                )}
              </div>
            </div>
            <Button
              onClick={handleSend}
              disabled={!canSend}
              size="icon"
              className="h-9 w-9 shrink-0 rounded-md bg-zinc-950 text-white shadow-none hover:bg-zinc-800"
              title="发送"
            >
              {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            </Button>
          </div>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-3 px-1 text-[11px] text-zinc-500">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex items-center gap-1">
              <kbd className="rounded border bg-white px-1.5 py-0.5">Enter</kbd> 发送
            </span>
            <span className="flex items-center gap-1">
              <kbd className="rounded border bg-white px-1.5 py-0.5">Shift</kbd>+
              <kbd className="rounded border bg-white px-1.5 py-0.5">Enter</kbd> 换行
            </span>
          </div>
          <span className="flex items-center gap-1 rounded border border-zinc-200 bg-white px-2 py-0.5 text-zinc-700">
            <Sparkles className="h-3 w-3" /> AI 驱动
          </span>
        </div>
      </div>
    </div>
  );
}
