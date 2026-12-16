import { useEffect, useState } from 'react';
import { ArrowLeftRight, ChevronDown, List, Mountain, ShieldCheck } from 'lucide-react';
import type { Account } from './domain/contracts';
import { api, errorMessage } from './services/api';
import { Movements } from './features/movements/Movements';
import { TransferForm } from './features/transfer/TransferForm';

export function App() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [selected, setSelected] = useState('');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [view, setView] = useState<'movements' | 'transfer'>('movements');
  const [locked, setLocked] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    api
      .accounts(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) {
          setAccounts(data);
          setSelected((current) =>
            data.some((account) => account.numero === current) ? current : (data[0]?.numero ?? ''),
          );
        }
      })
      .catch((cause) => {
        if (!controller.signal.aborted) setError(errorMessage(cause));
      });
    return () => controller.abort();
  }, [retry]);
  const account = accounts.find((item) => item.numero === selected);
  return (
    <>
      <a className="skip-link" href="#contenido">
        Saltar al contenido
      </a>
      <header className="topbar">
        <a
          className="brand"
          href="/"
          aria-label="Cordillera Empresas, inicio"
          onClick={(event) => {
            event.preventDefault();
            if (!locked) setView('movements');
          }}
          aria-disabled={locked}
        >
          <Mountain size={32} strokeWidth={1.7} aria-hidden="true" />
          <span>
            CORDILLERA <small>EMPRESAS</small>
          </span>
        </a>
        <div className="company">
          <strong>Cafés de la Cordillera S.A.S.</strong>
          <span>NIT 900.451.778-3</span>
        </div>
        <div className="profile">
          <span className="avatar" aria-hidden="true">
            LO
          </span>
          <div>
            <strong>Laura Marcela Ospina</strong>
            <span>Tesorera</span>
          </div>
        </div>
      </header>
      <div className="app-layout">
        <aside className="sidebar">
          <p className="nav-label">BANCA EMPRESARIAL</p>
          <nav aria-label="Principal">
            <button
              type="button"
              className={`nav-item ${view === 'movements' ? 'active' : ''}`}
              aria-current={view === 'movements' ? 'page' : undefined}
              disabled={locked}
              onClick={() => setView('movements')}
            >
              <List size={20} />
              Movimientos
            </button>
            <button
              type="button"
              className={`nav-item ${view === 'transfer' ? 'active' : ''}`}
              aria-current={view === 'transfer' ? 'page' : undefined}
              disabled={locked}
              onClick={() => setView('transfer')}
            >
              <ArrowLeftRight size={20} />
              Transferir
            </button>
          </nav>
          <div className="sidebar-bottom">
            <ShieldCheck size={18} />
            <span>
              Conexión protegida
              <br />
              <strong>Sesión de demostración</strong>
            </span>
          </div>
        </aside>
        <main id="contenido" tabIndex={-1}>
          <div className="workspace-bar">
            <span>
              Mi empresa <span aria-hidden="true">/</span> Tesorería
            </span>
            <span className="session-label">
              <ShieldCheck size={15} />
              Sesión activa
            </span>
          </div>
          {view === 'transfer' && accounts.length > 0 ? (
            <TransferForm
              accounts={accounts}
              onReceipt={() => setRetry((value) => value + 1)}
              onLockChange={setLocked}
            />
          ) : error ? (
            <div role="alert" className="error-state">
              <p>{error}</p>
              <button onClick={() => setRetry((value) => value + 1)}>Reintentar</button>
            </div>
          ) : !account ? (
            <p role="status">
              {accounts.length ? 'Cargando cuentas…' : 'Consultando tus cuentas…'}
            </p>
          ) : (
            <>
              <label className="account-picker">
                Cuenta seleccionada
                <div>
                  <select value={selected} onChange={(event) => setSelected(event.target.value)}>
                    {accounts.map((item) => (
                      <option key={item.numero} value={item.numero}>
                        {item.numero} · {item.tipo} · {item.moneda}
                      </option>
                    ))}
                  </select>
                  <ChevronDown size={17} aria-hidden="true" />
                </div>
              </label>
              <Movements key={account.numero} account={account} />
            </>
          )}
          <footer>
            Banco Cordillera <span>Hora de Colombia (UTC-5)</span>
          </footer>
        </main>
      </div>
    </>
  );
}
