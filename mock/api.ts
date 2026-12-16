import { createHash, randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';
import { transferSchema, type Account } from '../src/domain/contracts';
import { cents, decimal } from '../src/domain/money';
import { initialAccounts, movements } from './data';

type Result = { status: number; body: unknown; headers?: Record<string, string> };
type Session = {
  xsrf: string;
  expires: number;
  accounts: Account[];
  attempts: Map<string, Result>;
  usedTokens: Set<string>;
  faults: Set<string>;
};
export const scenarios = [
  'movimientos-400',
  'movimientos-404',
  'movimientos-503',
  'sesion-401',
  'transferencia-400',
  'transferencia-403',
  'transferencia-409',
  'transferencia-422',
  'transferencia-503',
  'transferencia-respuesta-perdida',
] as const;

function validDate(value: string): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    !Number.isNaN(Date.parse(value)) &&
    new Date(value).toISOString().startsWith(value)
  );
}

export function getPage(account: string, params: URLSearchParams): Result {
  if (!movements[account]) return { status: 404, body: { codigo: 'CUENTA_NO_ENCONTRADA' } };
  const from = params.get('desde') ?? '';
  const to = params.get('hasta') ?? '';
  const text = (params.get('texto') ?? '').trim().toLocaleLowerCase('es');
  const limitText = params.get('limite') ?? '50';
  const limit = Number(limitText);
  const invalid = !validDate(from)
    ? 'desde'
    : !validDate(to) || from > to
      ? 'hasta'
      : text.length > 0 && text.length < 3
        ? 'texto'
        : !/^\d+$/.test(limitText) || limit < 1 || limit > 200
          ? 'limite'
          : null;
  if (invalid) return { status: 400, body: { codigo: 'PARAMETRO_INVALIDO', campo: invalid } };
  const signature = createHash('sha256')
    .update(JSON.stringify([account, from, to, text, limit]))
    .digest('hex')
    .slice(0, 16);
  const cursor = params.get('cursor');
  let offset = 0;
  if (cursor) {
    const match = /^([a-f0-9]{16}):(\d+)$/.exec(Buffer.from(cursor, 'base64url').toString());
    if (!match || match[1] !== signature || Number(match[2]) % limit !== 0)
      return { status: 400, body: { codigo: 'PARAMETRO_INVALIDO', campo: 'cursor' } };
    offset = Number(match[2]);
  }
  const fromTime = Date.parse(`${from}T00:00:00-05:00`);
  const untilTime = Date.parse(`${to}T23:59:59.999-05:00`);
  const filtered = movements[account].filter((row) => {
    const timestamp = Date.parse(row.fecha);
    return (
      timestamp >= fromTime &&
      timestamp <= untilTime &&
      (!text || `${row.descripcion} ${row.referencia}`.toLocaleLowerCase('es').includes(text))
    );
  });
  if (offset > filtered.length)
    return { status: 400, body: { codigo: 'PARAMETRO_INVALIDO', campo: 'cursor' } };
  return {
    status: 200,
    body: {
      cuenta: account,
      total: filtered.length,
      siguienteCursor:
        offset + limit < filtered.length
          ? Buffer.from(`${signature}:${offset + limit}`).toString('base64url')
          : null,
      movimientos: filtered.slice(offset, offset + limit),
    },
  };
}

export function createGateway(development = false) {
  const sessions = new Map<string, Session>();
  function openSession(response: ServerResponse) {
    const id = randomUUID();
    const xsrf = randomUUID();
    for (const [key, session] of sessions) if (session.expires <= Date.now()) sessions.delete(key);
    sessions.set(id, {
      xsrf,
      expires: Date.now() + 300000,
      accounts: structuredClone(initialAccounts),
      attempts: new Map(),
      usedTokens: new Set(),
      faults: new Set(),
    });
    response.setHeader('Set-Cookie', [
      `CE_SESION=${id}; Path=/; HttpOnly; Secure; SameSite=Strict`,
      `CE_XSRF=${xsrf}; Path=/; Secure; SameSite=Strict`,
    ]);
  }
  function json(response: ServerResponse, result: Result) {
    if (response.destroyed) return;
    response.writeHead(result.status, {
      'Content-Type': 'application/json; charset=utf-8',
      ...result.headers,
    });
    response.end(JSON.stringify(result.body));
  }
  return async function middleware(
    request: IncomingMessage,
    response: ServerResponse,
    next: () => void,
  ) {
    response.setHeader(
      'Content-Security-Policy',
      `default-src 'self'; script-src 'self'; style-src 'self'${development ? " 'unsafe-inline'" : ''}; img-src 'self' data:; font-src 'self'; connect-src 'self'${development ? ' ws://localhost:*' : ''}; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'`,
    );
    response.setHeader('X-Content-Type-Options', 'nosniff');
    response.setHeader('Referrer-Policy', 'same-origin');
    response.setHeader('Cache-Control', 'no-store');
    const url = new URL(request.url ?? '/', 'http://localhost');
    const cookies = Object.fromEntries(
      (request.headers.cookie ?? '').split(';').map((cookie) => cookie.trim().split('=')),
    );
    if (url.pathname === '/ingreso') {
      const previousSession = sessions.get(cookies.CE_SESION);
      if (previousSession) previousSession.expires = 0;
      if (request.method === 'POST') {
        if (
          request.headers.origin !== `http://${request.headers.host}` &&
          request.headers.origin !== `https://${request.headers.host}`
        ) {
          return json(response, { status: 403, body: { codigo: 'ORIGEN_INVALIDO' } });
        }
        openSession(response);
        response.writeHead(303, { Location: '/' });
        response.end();
      } else {
        response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        response.end(
          '<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ingreso | Cordillera Empresas</title><body><main><h1>Sesión finalizada</h1><p>Vuelve a ingresar para continuar en Cordillera Empresas.</p><form method="post" action="/ingreso"><button>Iniciar sesión de demostración</button></form></main></body></html>',
        );
      }
      return;
    }
    if (!url.pathname.startsWith('/api/')) {
      if (url.pathname === '/' && !cookies.CE_SESION) openSession(response);
      next();
      return;
    }
    const session = sessions.get(cookies.CE_SESION);
    const scenario = String(request.headers['x-ce-simulacion'] ?? '');
    const failOnce = (name: string) => {
      if (scenario !== name || session?.faults.has(name)) return false;
      session?.faults.add(name);
      return true;
    };
    if (!session || session.expires <= Date.now() || scenario === 'sesion-401') {
      if (session) session.expires = 0;
      response.setHeader('X-CE-Inactividad-Restante', '0');
      return json(response, { status: 401, body: { codigo: 'SESION_EXPIRADA' } });
    }
    session.expires = Date.now() + 300000;
    response.setHeader('X-CE-Inactividad-Restante', '300');
    const largeFirst =
      url.pathname.includes('0012-4587-21/movimientos') &&
      !url.searchParams.get('cursor') &&
      !url.searchParams.get('texto');
    await new Promise<void>((resolve) => {
      const timer = setTimeout(
        resolve,
        largeFirst ? 1500 + Math.random() * 1000 : 150 + Math.random() * 250,
      );
      response.once('close', () => {
        clearTimeout(timer);
        resolve();
      });
    });
    if (response.destroyed) return;
    response.setHeader(
      'X-CE-Inactividad-Restante',
      String(Math.max(0, Math.ceil((session.expires - Date.now()) / 1000))),
    );
    if (session.expires <= Date.now())
      return json(response, { status: 401, body: { codigo: 'SESION_EXPIRADA' } });
    if (request.method === 'GET' && url.pathname === '/api/v1/cuentas')
      return json(response, { status: 200, body: session.accounts });
    const route = /^\/api\/v1\/cuentas\/([^/]+)\/movimientos$/.exec(url.pathname);
    if (request.method === 'GET' && route) {
      if (failOnce('movimientos-503'))
        return json(response, {
          status: 503,
          headers: { 'Retry-After': '2' },
          body: { codigo: 'NO_DISPONIBLE' },
        });
      if (failOnce('movimientos-400'))
        return json(response, {
          status: 400,
          body: { codigo: 'PARAMETRO_INVALIDO', campo: 'desde' },
        });
      if (failOnce('movimientos-404'))
        return json(response, { status: 404, body: { codigo: 'CUENTA_NO_ENCONTRADA' } });
      return json(response, getPage(decodeURIComponent(route[1]), url.searchParams));
    }
    if (request.method === 'POST' && url.pathname === '/api/v1/transferencias') {
      if (request.headers['x-ce-xsrf'] !== session.xsrf || failOnce('transferencia-403'))
        return json(response, { status: 403, body: { codigo: 'XSRF_INVALIDO' } });
      const key = String(request.headers['idempotency-key'] ?? '');
      if (!/^[\da-f]{8}-[\da-f]{4}-4[\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}$/i.test(key)) {
        return json(response, {
          status: 400,
          body: {
            errores: [{ campo: 'general', mensaje: 'Falta la identificación del intento.' }],
          },
        });
      }
      const previous = session.attempts.get(key);
      if (previous) return json(response, previous);
      let body: unknown;
      try {
        let raw = '';
        for await (const chunk of request) {
          raw += chunk;
          if (Buffer.byteLength(raw) > 8192)
            return json(response, {
              status: 400,
              body: { errores: [{ campo: 'general', mensaje: 'Solicitud demasiado grande.' }] },
            });
        }
        body = JSON.parse(raw);
      } catch {
        return json(response, {
          status: 400,
          body: { errores: [{ campo: 'general', mensaje: 'Solicitud no válida.' }] },
        });
      }
      const concurrentResult = session.attempts.get(key);
      if (concurrentResult) return json(response, concurrentResult);
      const parsed = transferSchema.safeParse(body);
      if (!parsed.success)
        return json(response, {
          status: 400,
          body: {
            errores: parsed.error.issues.map((issue) => ({
              campo: issue.path[0],
              mensaje: issue.message,
            })),
          },
        });
      if (failOnce('transferencia-503'))
        return json(response, {
          status: 503,
          headers: { 'Retry-After': '2' },
          body: { codigo: 'NO_DISPONIBLE' },
        });
      const transfer = parsed.data;
      const account = session.accounts.find((item) => item.numero === transfer.cuentaOrigen);
      let result: Result;
      if (failOnce('transferencia-400') || !account || account.moneda !== 'COP') {
        result = {
          status: 400,
          body: {
            errores: [
              { campo: 'numeroCuentaDestino', mensaje: 'Revisa el número de la cuenta destino.' },
            ],
          },
        };
      } else if (session.usedTokens.has(transfer.claveDinamica) || failOnce('transferencia-409')) {
        result = { status: 409, body: { codigo: 'CLAVE_DINAMICA_USADA' } };
      } else if (
        cents(transfer.valor) > cents(account.saldoDisponible) ||
        failOnce('transferencia-422')
      ) {
        result = { status: 422, body: { codigo: 'FONDOS_INSUFICIENTES' } };
      } else {
        account.saldoDisponible = decimal(cents(account.saldoDisponible) - cents(transfer.valor));
        session.usedTokens.add(transfer.claveDinamica);
        result = {
          status: 201,
          body: {
            comprobante: `TRF-20261119-${String(session.attempts.size + 731).padStart(6, '0')}`,
            estado: 'EN_PROCESO',
          },
        };
      }
      session.attempts.set(key, result);
      if (result.status === 201 && failOnce('transferencia-respuesta-perdida')) {
        response.writeHead(201, { 'Content-Type': 'application/json; charset=utf-8' });
        response.end('{"comprobante":');
        return;
      }
      return json(response, result);
    }
    json(response, { status: 404, body: { codigo: 'RECURSO_NO_ENCONTRADO' } });
  };
}

export function mockApi(): Plugin {
  return {
    name: 'cordillera-api-simulada',
    configureServer(server) {
      server.middlewares.use(createGateway(true));
    },
    configurePreviewServer(server) {
      server.middlewares.use(createGateway());
    },
  };
}
