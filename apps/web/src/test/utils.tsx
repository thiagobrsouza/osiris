import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { vi } from 'vitest';
import { ToastProvider } from '@/components/ui/toast';

/** Renderiza com React Query (sem novas tentativas) e avisos. */
export function renderWithProviders(ui: ReactElement, seed?: (client: QueryClient) => void) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  seed?.(client);
  return {
    client,
    ...render(
      <QueryClientProvider client={client}>
        <ToastProvider>{ui}</ToastProvider>
      </QueryClientProvider>,
    ),
  };
}

export interface MockResponse {
  status?: number;
  body?: unknown;
}

type Handler = MockResponse | ((body: unknown) => MockResponse);

/**
 * Simula a API: chave "MÉTODO /caminho" → resposta (ou fila de respostas).
 * Devolve o mock para conferir chamadas.
 */
export function mockApi(routes: Record<string, Handler | Handler[]>) {
  const queues = new Map(
    Object.entries(routes).map(([k, v]) => [k, Array.isArray(v) ? [...v] : [v]]),
  );
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const key = `${init?.method ?? 'GET'} ${url.replace(/^\/api/, '')}`;
    const queue = queues.get(key);
    if (!queue || queue.length === 0) throw new Error(`Rota não simulada: ${key}`);
    const handler = queue.length > 1 ? queue.shift()! : queue[0]!;
    const body = parseBody(init?.body);
    const response = typeof handler === 'function' ? handler(body) : handler;
    const status = response.status ?? 200;
    return new Response(status === 204 ? null : JSON.stringify(response.body ?? {}), {
      status,
      headers: { 'Content-Type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

export function lastBody(fetchMock: ReturnType<typeof mockApi>, key: string): unknown {
  const call = [...fetchMock.mock.calls].reverse().find(([input, init]) => {
    return `${init?.method ?? 'GET'} ${String(input).replace(/^\/api/, '')}` === key;
  });
  return parseBody(call?.[1]?.body);
}

/** JSON vira objeto; FormData (upload) segue como está. */
function parseBody(body: BodyInit | null | undefined): unknown {
  if (!body) return undefined;
  return body instanceof FormData ? body : JSON.parse(body as string);
}

export const sampleUser = {
  id: 'u1',
  name: 'Mariana Costa',
  email: 'mariana@osiris.test',
  phone: null,
  role: 'ANALYST' as const,
  status: 'ACTIVE',
  clientId: null,
  allClients: true,
  mfaEnabled: false,
  mfaRequired: false,
};
