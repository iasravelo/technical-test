import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, ApiError, retryDelay } from './api';

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});
describe('Cliente HTTP', () => {
  it('interpreta Retry-After en segundos o fecha', () => {
    expect(retryDelay('2')).toBe(2000);
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-19T10:00:00Z'));
    expect(retryDelay('Thu, 19 Nov 2026 10:00:03 GMT')).toBe(3000);
  });
  it('espera Retry-After y nunca reintenta antes del plazo', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response('{"codigo":"NO_DISPONIBLE"}', {
          status: 503,
          headers: { 'Retry-After': '2' },
        }),
      )
      .mockResolvedValueOnce(new Response('[]', { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const result = api.accounts();
    await vi.advanceTimersByTimeAsync(1999);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    await expect(result).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
  it('cancela también la espera entre reintentos', async () => {
    vi.useFakeTimers();
    const fetchMock = vi.fn().mockResolvedValue(
      new Response('{"codigo":"NO_DISPONIBLE"}', {
        status: 503,
        headers: { 'Retry-After': '2' },
      }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const controller = new AbortController();
    const result = api.accounts(controller.signal);
    const assertion = expect(result).rejects.toMatchObject({ name: 'AbortError' });
    await vi.advanceTimersByTimeAsync(10);
    controller.abort();
    await assertion;
    await vi.advanceTimersByTimeAsync(10000);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
  it('rechaza un JSON de éxito que incumple el contrato', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(new Response('{"cuentas":[]}', { status: 200 })),
    );
    await expect(api.accounts()).rejects.toEqual(new ApiError(0, 'RESPUESTA_INVALIDA'));
  });
  it('limita los reintentos y respeta la última espera antes del botón manual', async () => {
    vi.useFakeTimers();
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const fetchMock = vi.fn().mockImplementation(
      async () =>
        new Response('{"codigo":"NO_DISPONIBLE"}', {
          status: 503,
          headers: { 'Retry-After': '2' },
        }),
    );
    vi.stubGlobal('fetch', fetchMock);
    const result = api.accounts();
    const assertion = expect(result).rejects.toMatchObject({ status: 503 });
    await vi.advanceTimersByTimeAsync(5999);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    await vi.advanceTimersByTimeAsync(1);
    await assertion;
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
