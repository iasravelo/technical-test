import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, RefreshCw, Search, Inbox } from 'lucide-react';
import type { Account, MovementPage } from '../../domain/contracts';
import { colombiaDate, money } from '../../domain/money';
import { api, errorMessage } from '../../services/api';

type Query = {
  from: string;
  to: string;
  text: string;
  cursor: string | null;
  previous: (string | null)[];
};
export function Movements({ account }: { account: Account }) {
  const [query, setQuery] = useState<Query>({
    from: '2026-11-01',
    to: '2026-11-30',
    text: '',
    cursor: null,
    previous: [],
  });
  const [search, setSearch] = useState('');
  const [refresh, setRefresh] = useState(0);
  const [result, setResult] = useState<{ key: string; data?: MovementPage; error?: string }>();
  const [loading, setLoading] = useState(true);
  const heading = useRef<HTMLHeadingElement>(null);
  const focusPage = useRef(false);
  const key = JSON.stringify([
    account.numero,
    query.from,
    query.to,
    query.text,
    query.cursor,
    refresh,
  ]);
  const shortSearch = search.trim().length > 0 && search.trim().length < 3;
  const invalidDates = !query.from || !query.to || query.from > query.to;
  const waitingSearch = search.trim() !== query.text;
  useEffect(() => {
    const timer = setTimeout(
      () =>
        setQuery((current) => ({ ...current, text: search.trim(), cursor: null, previous: [] })),
      300,
    );
    return () => clearTimeout(timer);
  }, [search]);
  useEffect(() => {
    if (invalidDates || shortSearch || waitingSearch) return;
    const controller = new AbortController();
    let active = true;
    setLoading(true);
    const params = new URLSearchParams({ desde: query.from, hasta: query.to, limite: '50' });
    if (query.text) params.set('texto', query.text);
    if (query.cursor) params.set('cursor', query.cursor);
    api
      .movements(account.numero, params, controller.signal)
      .then((data) => {
        if (!active) return;
        if (data.cuenta !== account.numero) throw new Error('Respuesta de otra cuenta');
        setResult({ key, data });
        setLoading(false);
        if (focusPage.current) {
          heading.current?.focus();
          focusPage.current = false;
        }
      })
      .catch((error) => {
        if (!active) return;
        setResult({ key, error: errorMessage(error) });
        setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [
    key,
    account.numero,
    query.from,
    query.to,
    query.text,
    query.cursor,
    invalidDates,
    shortSearch,
    waitingSearch,
  ]);
  const data =
    result?.key === key && !waitingSearch && !shortSearch && !invalidDates
      ? result.data
      : undefined;
  const error = result?.key === key ? result.error : undefined;
  const busy = !invalidDates && !shortSearch && (loading || waitingSearch || result?.key !== key);
  const start = query.previous.length * 50 + 1;

  return (
    <section aria-labelledby="movements-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">CONSULTAS / CUENTAS</p>
          <h1 id="movements-title">Movimientos de cuenta</h1>
        </div>
        <span className="period-badge">Noviembre 2026</span>
      </div>
      <div className="account-summary">
        <div>
          <span>Saldo disponible</span>
          <strong>{money(account.saldoDisponible, account.moneda)}</strong>
        </div>
        <div>
          <span>Cuenta {account.tipo.toLowerCase()}</span>
          <strong className="account-number">{account.numero}</strong>
        </div>
        <span className="currency-badge">{account.moneda}</span>
      </div>
      <div className="filters">
        <label>
          Desde
          <input
            type="date"
            value={query.from}
            onChange={(event) =>
              setQuery((current) => ({
                ...current,
                from: event.target.value,
                cursor: null,
                previous: [],
              }))
            }
            aria-invalid={invalidDates}
            aria-describedby={invalidDates ? 'date-error' : undefined}
          />
        </label>
        <label>
          Hasta
          <input
            type="date"
            value={query.to}
            onChange={(event) =>
              setQuery((current) => ({
                ...current,
                to: event.target.value,
                cursor: null,
                previous: [],
              }))
            }
            aria-invalid={invalidDates}
            aria-describedby={invalidDates ? 'date-error' : undefined}
          />
        </label>
        <label className="search-field">
          Descripción o referencia
          <div className="input-icon">
            <Search size={18} aria-hidden="true" />
            <input
              type="search"
              value={search}
              maxLength={140}
              onChange={(event) => setSearch(event.target.value)}
              aria-describedby={shortSearch ? 'search-hint' : undefined}
            />
          </div>
        </label>
        <button
          className="icon-button"
          type="button"
          title="Actualizar movimientos"
          aria-label="Actualizar movimientos"
          disabled={busy || invalidDates || shortSearch}
          onClick={() => setRefresh((value) => value + 1)}
        >
          <RefreshCw size={19} />
        </button>
      </div>
      {invalidDates && (
        <p id="date-error" role="alert" className="field-error">
          Selecciona un rango de fechas válido: desde no puede ser posterior a hasta.
        </p>
      )}
      {shortSearch && (
        <p id="search-hint" role="status" className="notice">
          Ingresa al menos 3 caracteres para buscar.
        </p>
      )}
      <div className="list-heading">
        <h2 ref={heading} tabIndex={-1}>
          Historial de movimientos
        </h2>
        <span role="status" aria-live="polite">
          {data
            ? `${data.total.toLocaleString('es-CO')} movimientos`
            : busy
              ? 'Consultando movimientos…'
              : ''}
        </span>
      </div>
      <div className="results" aria-busy={busy}>
        {busy && (
          <div className="loading-state" role="status">
            <span className="spinner" aria-hidden="true" />
            Consultando el banco…
          </div>
        )}
        {!busy && error && (
          <div className="error-state" role="alert">
            <p>{error}</p>
            <button type="button" onClick={() => setRefresh((value) => value + 1)}>
              <RefreshCw size={16} />
              Reintentar consulta
            </button>
          </div>
        )}
        {!busy && data?.total === 0 && (
          <div className="empty-state">
            <Inbox size={32} aria-hidden="true" />
            <h3>No hay movimientos</h3>
            <p>No encontramos registros para esta cuenta y estos filtros.</p>
          </div>
        )}
        {!busy && !!data?.movimientos.length && (
          <>
            <div
              className="table-scroll"
              tabIndex={0}
              role="region"
              aria-label="Tabla de movimientos"
            >
              <table>
                <caption className="sr-only">
                  Movimientos de la cuenta {account.numero}. Fechas y horas de Colombia.
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Fecha y hora</th>
                    <th scope="col">Descripción</th>
                    <th scope="col">Referencia</th>
                    <th scope="col" className="numeric">
                      Valor
                    </th>
                    <th scope="col" className="numeric">
                      Saldo
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.movimientos.map((row) => (
                    <tr key={row.id}>
                      <td className="date-cell">{colombiaDate(row.fecha)}</td>
                      <td>{row.descripcion}</td>
                      <td className="reference">{row.referencia}</td>
                      <td className={`numeric ${row.valor.startsWith('-') ? 'debit' : 'credit'}`}>
                        {money(row.valor, account.moneda)}
                      </td>
                      <td className="numeric">{money(row.saldo, account.moneda)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <nav className="pagination" aria-label="Páginas de movimientos">
              <span>
                {start.toLocaleString('es-CO')}–
                {(start + data.movimientos.length - 1).toLocaleString('es-CO')} de{' '}
                {data.total.toLocaleString('es-CO')}
              </span>
              <div>
                <button
                  type="button"
                  aria-label="Página anterior"
                  title="Página anterior"
                  className="icon-button"
                  disabled={!query.previous.length}
                  onClick={() => {
                    focusPage.current = true;
                    setQuery((current) => ({
                      ...current,
                      cursor: current.previous.at(-1) ?? null,
                      previous: current.previous.slice(0, -1),
                    }));
                  }}
                >
                  <ArrowLeft size={19} />
                </button>
                <span>Página {query.previous.length + 1}</span>
                <button
                  type="button"
                  aria-label="Página siguiente"
                  title="Página siguiente"
                  className="icon-button"
                  disabled={!data.siguienteCursor}
                  onClick={() => {
                    focusPage.current = true;
                    setQuery((current) => ({
                      ...current,
                      cursor: data.siguienteCursor,
                      previous: [...current.previous, current.cursor],
                    }));
                  }}
                >
                  <ArrowRight size={19} />
                </button>
              </div>
            </nav>
          </>
        )}
      </div>
    </section>
  );
}
