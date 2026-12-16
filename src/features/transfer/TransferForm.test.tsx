import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { TransferForm } from './TransferForm';
import { api, ApiError } from '../../services/api';
import type { Account, Receipt } from '../../domain/contracts';

vi.mock('../../services/api', async (original) => ({
  ...(await original<typeof import('../../services/api')>()),
  api: { transfer: vi.fn() },
}));
const accounts: Account[] = [
  { numero: '0012-4587-38', tipo: 'AHORROS', moneda: 'COP', saldoDisponible: '23450000.00' },
  { numero: '0012-9001-05', tipo: 'COMPENSACION', moneda: 'USD', saldoDisponible: '48210.75' },
  { numero: '0012-4587-46', tipo: 'AHORROS', moneda: 'COP', saldoDisponible: '0.00' },
];
const receipt: Receipt = { comprobante: 'TRF-20261119-000731', estado: 'EN_PROCESO' };
function mount() {
  return render(<TransferForm accounts={accounts} onReceipt={vi.fn()} onLockChange={vi.fn()} />);
}
function fill() {
  fireEvent.change(screen.getByLabelText('Banco destino'), { target: { value: '1007' } });
  for (const [label, value] of [
    ['Número de cuenta destino', '30012345678'],
    ['Número de documento del titular', '12345678'],
    ['Valor en pesos colombianos', '1250000'],
    ['Descripción', 'Pago factura 2231'],
    ['Clave dinámica', '482913'],
  ]) {
    fireEvent.change(screen.getByLabelText(label), { target: { value } });
  }
}
beforeEach(() => {
  vi.mocked(api.transfer).mockReset();
});

describe('Transferencia', () => {
  it('excluye USD y saldo cero, valida y enfoca el resumen de errores', () => {
    mount();
    expect(screen.queryByRole('option', { name: /9001-05/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('option', { name: /4587-46/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Revisar transferencia' }));
    expect(screen.getByRole('alert')).toHaveFocus();
    expect(api.transfer).not.toHaveBeenCalled();
  });
  it('exige revisión, bloquea doble envío y borra los datos tras el comprobante', async () => {
    let resolve!: (value: Receipt) => void;
    vi.mocked(api.transfer).mockImplementation(
      () =>
        new Promise((done) => {
          resolve = done;
        }),
    );
    mount();
    fill();
    fireEvent.click(screen.getByRole('button', { name: 'Revisar transferencia' }));
    expect(screen.getByText('Pago factura 2231')).toBeInTheDocument();
    expect(screen.queryByDisplayValue('482913')).not.toBeInTheDocument();
    expect(api.transfer).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar y transferir' }));
    expect(screen.getByRole('status')).toHaveTextContent('Enviando');
    await act(async () => resolve(receipt));
    expect(screen.getByText(receipt.comprobante)).toBeInTheDocument();
    expect(api.transfer).toHaveBeenCalledTimes(1);
    expect(vi.mocked(api.transfer).mock.calls[0][0].valor).toBe('1250000.00');
    fireEvent.click(screen.getByRole('button', { name: 'Nueva transferencia' }));
    expect(screen.getByLabelText('Clave dinámica')).toHaveValue('');
    expect(screen.getByLabelText('Número de cuenta destino')).toHaveValue('');
  });
  it('reutiliza clave de idempotencia y cuerpo después de un resultado incierto', async () => {
    vi.mocked(api.transfer)
      .mockRejectedValueOnce(new ApiError(503, 'NO_DISPONIBLE', {}, 0))
      .mockResolvedValueOnce(receipt);
    mount();
    fill();
    fireEvent.click(screen.getByRole('button', { name: 'Revisar transferencia' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar y transferir' }));
    fireEvent.click(
      await screen.findByRole('button', { name: 'Reintentar la misma transferencia' }),
    );
    await screen.findByText(receipt.comprobante);
    const calls = vi.mocked(api.transfer).mock.calls;
    expect(calls).toHaveLength(2);
    expect(calls[0][1]).toBe(calls[1][1]);
    expect(calls[0][0]).toEqual(calls[1][0]);
  });
  it.each([400, 403, 409, 422])(
    'explica el error %i y limpia la clave dinámica',
    async (status) => {
      vi.mocked(api.transfer).mockRejectedValue(
        new ApiError(
          status,
          'ERROR',
          status === 400 ? { numeroCuentaDestino: 'Cuenta inválida en el banco destino.' } : {},
        ),
      );
      mount();
      fill();
      fireEvent.click(screen.getByRole('button', { name: 'Revisar transferencia' }));
      fireEvent.click(screen.getByRole('button', { name: 'Confirmar y transferir' }));
      await waitFor(() => expect(screen.getByLabelText('Clave dinámica')).toHaveValue(''));
      expect(screen.getAllByRole('alert').length).toBeGreaterThan(0);
    },
  );
  it('impide confirmar una clave capturada hace más de 60 segundos', async () => {
    vi.useFakeTimers();
    try {
      mount();
      fill();
      fireEvent.click(screen.getByRole('button', { name: 'Revisar transferencia' }));
      await act(async () => vi.advanceTimersByTime(61000));
      expect(screen.getByLabelText('Clave dinámica')).toHaveValue('');
      expect(screen.getByRole('alert')).toHaveTextContent('La clave venció');
      expect(api.transfer).not.toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });
});
