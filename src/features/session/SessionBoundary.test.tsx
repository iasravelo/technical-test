import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SessionBoundary } from './SessionBoundary';
import { api, observeSession } from '../../services/api';

vi.mock('../../services/api', async (original) => ({
  ...(await original<typeof import('../../services/api')>()),
  api: { accounts: vi.fn() },
  observeSession: vi.fn(() => vi.fn()),
}));
afterEach(() => vi.useRealTimers());
describe('Sesión', () => {
  it('avisa antes de expirar, no hace polling y borra las pantallas al finalizar', async () => {
    vi.useFakeTimers();
    const redirect = vi.fn();
    render(
      <SessionBoundary onExpired={redirect}>
        <div>Datos privados</div>
      </SessionBoundary>,
    );
    await act(async () => vi.advanceTimersByTime(240000));
    expect(screen.getByRole('button', { name: 'Extender sesión' })).toBeInTheDocument();
    expect(api.accounts).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTime(60000));
    expect(screen.queryByText('Datos privados')).not.toBeInTheDocument();
    expect(redirect).toHaveBeenCalledTimes(1);
  });
  it('extiende con GET cuentas y no revive después de un 401 tardío', async () => {
    vi.useFakeTimers();
    const redirect = vi.fn();
    render(
      <SessionBoundary onExpired={redirect}>
        <div>Datos privados</div>
      </SessionBoundary>,
    );
    const listener = vi.mocked(observeSession).mock.calls.at(-1)![0];
    vi.mocked(api.accounts).mockImplementation(async () => {
      listener({ type: 'renew', seconds: 300 });
      return [];
    });
    await act(async () => listener({ type: 'renew', seconds: 40 }));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Extender sesión' })));
    expect(screen.queryByRole('button', { name: 'Extender sesión' })).not.toBeInTheDocument();
    await act(async () => {
      listener({ type: 'expired' });
      listener({ type: 'renew', seconds: 300 });
    });
    expect(screen.queryByText('Datos privados')).not.toBeInTheDocument();
    expect(redirect).toHaveBeenCalled();
  });
});
