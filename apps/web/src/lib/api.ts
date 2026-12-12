/** Campo com erro devolvido pela API. */
export interface ApiFieldError {
  field: string;
  message: string;
}

/** Erro no formato único da API (application/problem+json). */
export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly fields: ApiFieldError[] = [],
    /** Itens que impedem a exclusão (H22). */
    public readonly usedBy: string[] = [],
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export const CSRF_COOKIE = 'osiris_csrf';

/** Lê o token CSRF do cookie (não é httpOnly de propósito: o site o devolve no cabeçalho). */
export function readCsrfToken(
  cookie: string = typeof document === 'undefined' ? '' : document.cookie,
): string {
  const entry = cookie.split('; ').find((part) => part.startsWith(`${CSRF_COOKIE}=`));
  return entry ? decodeURIComponent(entry.slice(CSRF_COOKIE.length + 1)) : '';
}

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';

/** Chamada à API pelo mesmo domínio (/api), com cookies de sessão e CSRF nas escritas. */
export async function apiRequest<T>(method: Method, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' };
  const form = body instanceof FormData;
  // FormData (upload): o navegador define o Content-Type com o boundary.
  if (body !== undefined && !form) headers['Content-Type'] = 'application/json';
  if (method !== 'GET') headers['X-CSRF-Token'] = readCsrfToken();

  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method,
      credentials: 'same-origin',
      headers,
      body: body === undefined ? undefined : form ? body : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(
      0,
      'NETWORK_ERROR',
      'Sem conexão com o servidor. Verifique a rede e tente de novo.',
    );
  }

  if (!response.ok) {
    const problem = (await response.json().catch(() => null)) as {
      code?: string;
      message?: string;
      fields?: ApiFieldError[];
      usedBy?: string[];
    } | null;
    throw new ApiError(
      response.status,
      problem?.code ?? 'HTTP_ERROR',
      problem?.message ?? `Erro ${response.status}`,
      problem?.fields ?? [],
      problem?.usedBy ?? [],
    );
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export function apiGet<T>(path: string): Promise<T> {
  return apiRequest<T>('GET', path);
}

export function apiPost<T>(path: string, body?: unknown): Promise<T> {
  return apiRequest<T>('POST', path, body ?? {});
}

export function apiPatch<T>(path: string, body: unknown): Promise<T> {
  return apiRequest<T>('PATCH', path, body);
}

export function apiPut<T>(path: string, body: unknown): Promise<T> {
  return apiRequest<T>('PUT', path, body);
}

export function apiDelete<T = void>(path: string): Promise<T> {
  return apiRequest<T>('DELETE', path);
}
