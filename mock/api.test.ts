import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createServer, type Server } from 'node:http';
import { randomUUID } from 'node:crypto';
import { createGateway, getPage } from './api';
import { movements } from './data';
import { pageSchema } from '../src/domain/contracts';

const query = () => new URLSearchParams({ desde: '2026-11-01', hasta: '2026-11-30', limite: '50' });

describe('API simulada de movimientos', () => {
  it('genera 50.000 ids únicos y descendentes, con 85% de recaudos', () => {
    const rows = movements['0012-4587-21'];
    expect(rows).toHaveLength(50000);
    expect(new Set(rows.map((row) => row.id)).size).toBe(50000);
    expect(rows.filter((row) => row.descripcion === 'RECAUDO PSE')).toHaveLength(42500);
    expect(
      rows.every(
        (row, index) =>
          !index ||
          (row.id < rows[index - 1].id &&
            Date.parse(row.fecha) < Date.parse(rows[index - 1].fecha)),
      ),
    ).toBe(true);
    expect(
      rows
        .filter((row) => row.descripcion === 'RECAUDO PSE')
        .every(
          (row) =>
            /^\d{7}$/.test(row.referencia) &&
            Number(row.valor) >= 20000 &&
            Number(row.valor) <= 2500000,
        ),
    ).toBe(true);
    expect(rows.find((row) => row.id === 7700398)?.saldo).toBe('184147900.50');
  });
  it('sirve páginas limitadas y vincula el cursor a cuenta y filtros', () => {
    const first = pageSchema.parse(getPage('0012-4587-21', query()).body);
    expect(first.movimientos).toHaveLength(50);
    expect(first.total).toBe(50000);
    const nextQuery = query();
    nextQuery.set('cursor', first.siguienteCursor!);
    const second = pageSchema.parse(getPage('0012-4587-21', nextQuery).body);
    expect(second.movimientos[0].id).toBeLessThan(first.movimientos[49].id);
    expect(getPage('0012-4587-38', nextQuery).status).toBe(400);
    nextQuery.set('texto', 'NOMINA');
    expect(getPage('0012-4587-21', nextQuery).status).toBe(400);
  });
  it('filtra en servidor y reconoce vacío, fechas inválidas y cuenta inexistente', () => {
    const params = query();
    params.set('texto', '4471029');
    expect(pageSchema.parse(getPage('0012-4587-21', params).body).movimientos[0].id).toBe(7700412);
    expect(pageSchema.parse(getPage('0012-4587-46', query()).body).movimientos).toEqual([]);
    params.set('desde', '2026-02-30');
    expect(getPage('0012-4587-21', params).status).toBe(400);
    expect(getPage('no-existe', query()).status).toBe(404);
  });
  it('recorre las 1.000 páginas sin perder ni repetir movimientos', () => {
    const params = query();
    const ids = new Set<number>();
    let pages = 0;
    for (;;) {
      const page = pageSchema.parse(getPage('0012-4587-21', params).body);
      page.movimientos.forEach((row) => ids.add(row.id));
      pages += 1;
      if (page.siguienteCursor === null) break;
      params.set('cursor', page.siguienteCursor);
    }
    expect(pages).toBe(1000);
    expect(ids.size).toBe(50000);
  }, 60000);
});

describe('Pasarela y transferencias por HTTP', () => {
  let server: Server;
  let origin: string;
  beforeAll(async () => {
    const gateway = createGateway();
    server = createServer((request, response) => {
      void gateway(request, response, () => {
        response.end('Portal simulado');
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  });
  afterAll(async () => {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });
  const transfer = {
    cuentaOrigen: '0012-4587-38',
    bancoDestino: '1007',
    tipoCuentaDestino: 'AHORROS',
    numeroCuentaDestino: '30012345678',
    tipoDocumentoTitular: 'NIT',
    numeroDocumentoTitular: '8001234567',
    valor: '1250000.00',
    descripcion: 'Pago factura 2231',
    claveDinamica: '482913',
  };
  async function headers() {
    const response = await fetch(origin);
    const cookies = response.headers.getSetCookie().map((cookie) => cookie.split(';')[0]);
    await response.text();
    return {
      Cookie: cookies.join('; '),
      'X-CE-XSRF': cookies.find((cookie) => cookie.startsWith('CE_XSRF='))!.split('=')[1],
      'Content-Type': 'application/json',
      'Idempotency-Key': randomUUID(),
    };
  }
  it('exige sesión y XSRF', async () => {
    const anonymous = await fetch(`${origin}/api/v1/cuentas`);
    expect(anonymous.status).toBe(401);
    const auth = await headers();
    const response = await fetch(`${origin}/api/v1/transferencias`, {
      method: 'POST',
      headers: { ...auth, 'X-CE-XSRF': 'incorrecto' },
      body: JSON.stringify(transfer),
    });
    expect(response.status).toBe(403);
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.headers.get('x-ce-inactividad-restante')).toBe('300');
  });
  it('dos POST simultáneos con el mismo UUID producen un solo débito', async () => {
    const auth = await headers();
    const send = () =>
      fetch(`${origin}/api/v1/transferencias`, {
        method: 'POST',
        headers: auth,
        body: JSON.stringify(transfer),
      });
    const [first, second] = await Promise.all([send(), send()]);
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    expect(await first.json()).toEqual(await second.json());
    const accounts = await (await fetch(`${origin}/api/v1/cuentas`, { headers: auth })).json();
    expect(
      accounts.find((account: { numero: string }) => account.numero === transfer.cuentaOrigen)
        .saldoDisponible,
    ).toBe('22200000.00');
    const usedToken = await fetch(`${origin}/api/v1/transferencias`, {
      method: 'POST',
      headers: { ...auth, 'Idempotency-Key': randomUUID() },
      body: JSON.stringify(transfer),
    });
    expect(usedToken.status).toBe(409);
  });
  it('valida datos del servidor y fondos independientemente del formulario', async () => {
    const auth = await headers();
    const invalid = await fetch(`${origin}/api/v1/transferencias`, {
      method: 'POST',
      headers: auth,
      body: JSON.stringify({ ...transfer, numeroCuentaDestino: '123' }),
    });
    expect(invalid.status).toBe(400);
    const insufficient = await fetch(`${origin}/api/v1/transferencias`, {
      method: 'POST',
      headers: { ...auth, 'Idempotency-Key': randomUUID() },
      body: JSON.stringify({ ...transfer, valor: '50000000.00' }),
    });
    expect(insufficient.status).toBe(422);
  });
});
