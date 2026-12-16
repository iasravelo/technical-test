import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { Movements } from './Movements';
import { api, ApiError } from '../../services/api';
import type { Account, MovementPage } from '../../domain/contracts';

vi.mock('../../services/api', async (original) => ({
  ...(await original<typeof import('../../services/api')>()),
  api: { movements: vi.fn() },
}));
const account: Account = {
  numero: '0012-4587-21',
  tipo: 'CORRIENTE',
  moneda: 'COP',
  saldoDisponible: '184532900.50',
};
const page: MovementPage = {
  cuenta: account.numero,
  total: 50000,
  siguienteCursor: 'opaque',
  movimientos: [
    {
      id: 1,
      fecha: '2026-11-18T16:42:10-05:00',
      descripcion: 'RECAUDO PSE',
      referencia: '4471029',
      valor: '385000.00',
      saldo: '184532900.50',
    },
  ],
};
beforeEach(() => {
  vi.mocked(api.movements).mockReset();
});

describe('Movimientos', () => {
  it('muestra carga y datos sin descargar la página siguiente', async () => {
    vi.mocked(api.movements).mockResolvedValue(page);
    render(<Movements account={account} />);
    expect(screen.getByText('Consultando el banco…')).toBeInTheDocument();
    expect(await screen.findByText('RECAUDO PSE')).toBeInTheDocument();
    expect(api.movements).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Página siguiente' })).toBeEnabled();
  });
  it('muestra vacío y error recuperable', async () => {
    vi.mocked(api.movements)
      .mockRejectedValueOnce(new ApiError(404, 'CUENTA_NO_ENCONTRADA'))
      .mockResolvedValueOnce({ ...page, total: 0, siguienteCursor: null, movimientos: [] });
    render(<Movements account={account} />);
    expect(await screen.findByRole('alert')).toHaveTextContent('Esta cuenta ya no está disponible');
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar consulta' }));
    expect(await screen.findByText('No hay movimientos')).toBeInTheDocument();
  });
  it('ignora una respuesta anterior aunque el transporte no respete abort', async () => {
    let resolveOld!: (value: MovementPage) => void;
    vi.mocked(api.movements)
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveOld = resolve;
          }),
      )
      .mockResolvedValueOnce({
        ...page,
        cuenta: '0012-4587-38',
        movimientos: [{ ...page.movimientos[0], descripcion: 'AHORROS CORRECTOS' }],
      });
    const { rerender } = render(<Movements account={account} />);
    const oldSignal = vi.mocked(api.movements).mock.calls[0][2];
    rerender(<Movements account={{ ...account, numero: '0012-4587-38' }} />);
    expect(await screen.findByText('AHORROS CORRECTOS')).toBeInTheDocument();
    await act(async () => resolveOld(page));
    expect(oldSignal?.aborted).toBe(true);
    expect(screen.queryByText('RECAUDO PSE')).not.toBeInTheDocument();
  });
  it('agrupa escritura rápida y envía la búsqueda al servidor', async () => {
    vi.mocked(api.movements).mockResolvedValue(page);
    render(<Movements account={account} />);
    await screen.findByText('RECAUDO PSE');
    const input = screen.getByRole('searchbox');
    fireEvent.change(input, { target: { value: 'no' } });
    expect(screen.getByText('Ingresa al menos 3 caracteres para buscar.')).toBeInTheDocument();
    fireEvent.change(input, { target: { value: 'nomi' } });
    fireEvent.change(input, { target: { value: 'nomina' } });
    await waitFor(() => expect(api.movements).toHaveBeenCalledTimes(2));
    expect(vi.mocked(api.movements).mock.calls[1][1].get('texto')).toBe('nomina');
  });
});
