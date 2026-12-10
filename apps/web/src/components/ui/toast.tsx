'use client';

import { X } from 'lucide-react';
import { Toast } from 'radix-ui';
import { createContext, useCallback, useContext, useState, type ReactNode } from 'react';
import { cn } from '@/lib/cn';
import { messages } from '@/messages/pt-BR';

export type ToastTone = 'success' | 'danger' | 'info';

export interface ToastMessage {
  title: string;
  description?: string;
  tone?: ToastTone;
}

interface ToastItem extends ToastMessage {
  id: number;
}

const ToastContext = createContext<((message: ToastMessage) => void) | null>(null);

const TONES: Record<ToastTone, string> = {
  success: 'border-l-success',
  danger: 'border-l-danger',
  info: 'border-l-info',
};

let nextId = 1;

/** Avisos temporários (aria-live), ex.: "Cliente salvo". */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);

  const show = useCallback((message: ToastMessage) => {
    setItems((current) => [...current, { ...message, id: nextId++ }]);
  }, []);

  const remove = (id: number) => setItems((current) => current.filter((item) => item.id !== id));

  return (
    <ToastContext.Provider value={show}>
      <Toast.Provider duration={5000} swipeDirection="right">
        {children}
        {items.map((item) => (
          <Toast.Root
            key={item.id}
            type={item.tone === 'danger' ? 'foreground' : 'background'}
            onOpenChange={(open) => !open && remove(item.id)}
            className={cn(
              'flex items-start gap-3 rounded-card border border-l-4 border-outline-variant bg-surface-lowest p-4 shadow-float dark:bg-surface-low',
              TONES[item.tone ?? 'info'],
            )}
          >
            <div className="flex flex-1 flex-col gap-1">
              <Toast.Title className="text-label-lg text-on-surface">{item.title}</Toast.Title>
              {item.description && (
                <Toast.Description className="text-body-sm text-on-surface-variant">
                  {item.description}
                </Toast.Description>
              )}
            </div>
            <Toast.Close
              aria-label={messages.common.close}
              className="text-on-surface-variant hover:text-on-surface"
            >
              <X size={16} aria-hidden />
            </Toast.Close>
          </Toast.Root>
        ))}
        <Toast.Viewport className="fixed right-4 bottom-4 z-[60] flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2 outline-none" />
      </Toast.Provider>
    </ToastContext.Provider>
  );
}

export function useToast(): (message: ToastMessage) => void {
  const show = useContext(ToastContext);
  if (!show) throw new Error('useToast precisa estar dentro de <ToastProvider>.');
  return show;
}
