import { describe, expect, it } from 'vitest';
import { getPage } from './api';
import { movements } from './data';
import { pageSchema } from '../src/domain/contracts';

const query = () => new URLSearchParams({ desde: '2026-11-01', hasta: '2026-11-30', limite: '50' });

describe('API simulada de movimientos', () => {
  it('genera 50.000 ids únicos y descendentes, con 85% de recaudos', () => {
    const rows = movements['0012-4587-21'];
    expect(rows).toHaveLength(50000);
    expect(new Set(rows.map(row => row.id)).size).toBe(50000);
    expect(rows.filter(row => row.descripcion === 'RECAUDO PSE')).toHaveLength(42500);
    expect(rows.every((row, index) => !index || row.id < rows[index - 1].id && Date.parse(row.fecha) < Date.parse(rows[index - 1].fecha))).toBe(true);
    expect(rows.filter(row => row.descripcion === 'RECAUDO PSE').every(row => /^\d{7}$/.test(row.referencia) && Number(row.valor) >= 20000 && Number(row.valor) <= 2500000)).toBe(true);
    expect(rows.find(row => row.id === 7700398)?.saldo).toBe('184147900.50');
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
});