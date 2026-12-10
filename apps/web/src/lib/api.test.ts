import { afterEach, describe, expect, it, vi } from 'vitest';
import { lastBody, mockApi } from '@/test/utils';
import { ApiError, apiGet, apiPatch, apiPost, readCsrfToken } from './api';

describe('cliente da API', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    document.cookie = 'osiris_csrf=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
  });

  it('lê o token CSRF do cookie', () => {
    expect(readCsrfToken('a=1; osiris_csrf=abc%3D; b=2')).toBe('abc=');
    expect(readCsrfToken('a=1')).toBe('');
  });

  it('envia o CSRF e JSON nas escritas; GET sem CSRF', async () => {
    document.cookie = 'osiris_csrf=token-123';
    const fetchMock = mockApi({
      'POST /v1/x': { body: { ok: true } },
      'GET /v1/y': { body: { y: 1 } },
      'PATCH /v1/z': { status: 204 },
    });
    expect(await apiPost('/v1/x', { a: 1 })).toEqual({ ok: true });
    const [, init] = fetchMock.mock.calls[0]!;
    expect(init?.headers).toMatchObject({
      'X-CSRF-Token': 'token-123',
      'Content-Type': 'application/json',
    });
    expect(lastBody(fetchMock, 'POST /v1/x')).toEqual({ a: 1 });
    expect(await apiGet('/v1/y')).toEqual({ y: 1 });
    expect(fetchMock.mock.calls[1]![1]?.headers).not.toHaveProperty('X-CSRF-Token');
    expect(await apiPatch('/v1/z', {})).toBeUndefined();
  });

  it('converte o erro da API com campos', async () => {
    mockApi({
      'POST /v1/x': {
        status: 422,
        body: {
          code: 'PASSWORD_POLICY',
          message: 'Curta',
          fields: [{ field: 'password', message: 'Curta' }],
        },
      },
    });
    const error = await apiPost('/v1/x').catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 422,
      code: 'PASSWORD_POLICY',
      message: 'Curta',
      fields: [{ field: 'password' }],
    });
  });

  it('erro sem corpo e falha de rede', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('x', { status: 500 })));
    await expect(apiGet('/v1/x')).rejects.toMatchObject({
      code: 'HTTP_ERROR',
      message: 'Erro 500',
    });
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    await expect(apiGet('/v1/x')).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });
});
