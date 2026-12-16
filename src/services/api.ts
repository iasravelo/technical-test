import type { z } from 'zod';
import { accountsSchema, pageSchema, receiptSchema, type Transfer } from '../domain/contracts';

type SessionEvent = { type: 'renew'; seconds: number } | { type: 'expired' };
const listeners = new Set<(event: SessionEvent) => void>();
export function observeSession(listener: (event: SessionEvent) => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function publish(event: SessionEvent) {
  listeners.forEach((listener) => listener(event));
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public fields: Record<string, string> = {},
    public retryAfter = 0,
  ) {
    super(code);
  }
}

export function retryDelay(header: string | null): number {
  if (!header) return 1000;
  const seconds = Number(header);
  return Number.isFinite(seconds)
    ? Math.max(0, seconds * 1000)
    : Math.max(0, Date.parse(header) - Date.now()) || 1000;
}

function wait(duration: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Cancelado', 'AbortError'));
    const cancel = () => {
      clearTimeout(timer);
      reject(new DOMException('Cancelado', 'AbortError'));
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', cancel);
      resolve();
    }, duration);
    signal?.addEventListener('abort', cancel, { once: true });
  });
}

async function request<Schema extends z.ZodType>(
  path: string,
  schema: Schema,
  init: RequestInit = {},
): Promise<z.output<Schema>> {
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (init.signal?.aborted) controller.abort();
  init.signal?.addEventListener('abort', cancel, { once: true });
  const timeout = setTimeout(cancel, 12000);
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');
  const scenario = new URLSearchParams(window.location.search).get('escenario');
  if (scenario) headers.set('X-CE-Simulacion', scenario);
  try {
    const response = await fetch(`/api/v1${path}`, {
      ...init,
      headers,
      signal: controller.signal,
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (response.status === 401) {
      publish({ type: 'expired' });
      throw new ApiError(401, 'SESION_EXPIRADA');
    }
    const remaining = response.headers.get('X-CE-Inactividad-Restante');
    if (remaining !== null && Number.isFinite(Number(remaining)))
      publish({ type: 'renew', seconds: Math.max(0, Number(remaining)) });
    let data: unknown;
    try {
      data = await response.json();
    } catch {
      throw new ApiError(response.ok ? 0 : response.status, 'RESPUESTA_INVALIDA');
    }
    if (!response.ok) {
      const body = data as {
        codigo?: string;
        errores?: { campo: string; mensaje: string }[];
        campo?: string;
      };
      const fields = Array.isArray(body.errores)
        ? Object.fromEntries(body.errores.map((item) => [item.campo, item.mensaje]))
        : {};
      throw new ApiError(
        response.status,
        body.codigo ?? 'SOLICITUD_INVALIDA',
        fields,
        retryDelay(response.headers.get('Retry-After')),
      );
    }
    const parsed = schema.safeParse(data);
    if (!parsed.success) throw new ApiError(0, 'RESPUESTA_INVALIDA');
    return parsed.data;
  } catch (error) {
    if (init.signal?.aborted) throw new DOMException('Cancelado', 'AbortError');
    if (error instanceof ApiError) throw error;
    throw new ApiError(0, 'SIN_CONEXION');
  } finally {
    clearTimeout(timeout);
    init.signal?.removeEventListener('abort', cancel);
  }
}

async function get<Schema extends z.ZodType>(path: string, schema: Schema, signal?: AbortSignal) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await request(path, schema, { signal });
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 503) throw error;
      await wait(Math.max(error.retryAfter, 500 * 2 ** attempt) + Math.random() * 150, signal);
      if (attempt >= 2) throw error;
    }
  }
}

export const api = {
  accounts: (signal?: AbortSignal) => get('/cuentas', accountsSchema, signal),
  movements: (account: string, params: URLSearchParams, signal?: AbortSignal) =>
    get(`/cuentas/${encodeURIComponent(account)}/movimientos?${params}`, pageSchema, signal),
  transfer: (value: Transfer, key: string, signal?: AbortSignal) => {
    const xsrf = document.cookie
      .split('; ')
      .find((cookie) => cookie.startsWith('CE_XSRF='))
      ?.slice('CE_XSRF='.length);
    if (!xsrf) return Promise.reject(new ApiError(403, 'XSRF_INVALIDO'));
    return request('/transferencias', receiptSchema, {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        'X-CE-XSRF': decodeURIComponent(xsrf),
        'Idempotency-Key': key,
      },
      body: JSON.stringify(value),
    });
  },
};

export function errorMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return 'No pudimos completar la solicitud. Intenta de nuevo.';
  switch (error.status) {
    case 400:
      return 'Revisa los datos indicados antes de continuar.';
    case 401:
      return 'Tu sesión terminó. Debes volver a ingresar.';
    case 403:
      return 'No pudimos verificar la seguridad de la solicitud. Vuelve a ingresar antes de transferir.';
    case 404:
      return 'Esta cuenta ya no está disponible. Selecciona otra cuenta.';
    case 409:
      return 'La clave dinámica ya fue usada. Genera una nueva clave y vuelve a revisar la transferencia.';
    case 422:
      return 'El saldo disponible cambió y no alcanza para esta transferencia. Revisa el valor.';
    case 503:
      return 'El banco no está disponible por el momento. Espera antes de reintentar.';
    default:
      return 'No recibimos una respuesta válida del banco. Revisa tu conexión e intenta de nuevo.';
  }
}
