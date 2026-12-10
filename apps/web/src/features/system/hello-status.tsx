'use client';

import { useCallback, useEffect, useState } from 'react';
import { apiGet } from '@/lib/api';
import { messages } from '@/messages/pt-BR';

interface Hello {
  message: string;
  database: 'ok';
}

type State =
  { kind: 'loading' } | { kind: 'success'; data: Hello } | { kind: 'error'; message: string };

const t = messages.home;

/** Mostra o resultado de GET /api/v1/hello com os estados carregando, sucesso e erro. */
export function HelloStatus() {
  const [state, setState] = useState<State>({ kind: 'loading' });

  const load = useCallback(async () => {
    setState({ kind: 'loading' });
    try {
      setState({ kind: 'success', data: await apiGet<Hello>('/v1/hello') });
    } catch (error) {
      setState({ kind: 'error', message: error instanceof Error ? error.message : t.error });
    }
  }, []);

  useEffect(() => {
    // Busca inicial ao montar a tela.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  if (state.kind === 'loading') {
    return (
      <p role="status" className="text-on-surface-variant">
        {t.loading}
      </p>
    );
  }

  if (state.kind === 'error') {
    return (
      <div role="alert" className="flex flex-col items-start gap-2">
        <p className="text-danger">
          {t.error} {state.message}
        </p>
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-control bg-primary px-4 py-2 text-on-primary"
        >
          {t.retry}
        </button>
      </div>
    );
  }

  return (
    <div role="status" className="flex flex-col gap-1">
      <p className="font-semibold text-success">{t.connected}</p>
      <p>{state.data.message}</p>
    </div>
  );
}
