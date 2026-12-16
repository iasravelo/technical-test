import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Clock3, LogOut, RefreshCw } from 'lucide-react';
import { api, errorMessage, observeSession } from '../../services/api';

const redirectToLogin = () => window.location.replace('/ingreso');

export function SessionBoundary({
  children,
  onExpired = redirectToLogin,
}: {
  children: ReactNode;
  onExpired?: () => void;
}) {
  const deadline = useRef(Date.now() + 300000);
  const ended = useRef(false);
  const [remaining, setRemaining] = useState(300);
  const [expired, setExpired] = useState(false);
  const [extending, setExtending] = useState(false);
  const [error, setError] = useState('');
  const extendController = useRef<AbortController | null>(null);
  useEffect(() => {
    function check() {
      const seconds = Math.max(0, Math.ceil((deadline.current - Date.now()) / 1000));
      setRemaining(seconds);
      if (seconds === 0 || ended.current) {
        ended.current = true;
        setExpired(true);
      }
    }
    const unsubscribe = observeSession((event) => {
      if (ended.current) return;
      if (event.type === 'expired') {
        ended.current = true;
        setExpired(true);
      } else {
        deadline.current = Date.now() + event.seconds * 1000;
        check();
      }
    });
    const timer = setInterval(check, 1000);
    document.addEventListener('visibilitychange', check);
    window.addEventListener('focus', check);
    return () => {
      unsubscribe();
      clearInterval(timer);
      extendController.current?.abort();
      document.removeEventListener('visibilitychange', check);
      window.removeEventListener('focus', check);
    };
  }, []);
  useEffect(() => {
    if (expired) onExpired();
  }, [expired, onExpired]);
  async function extend() {
    if (extending) return;
    setExtending(true);
    setError('');
    const controller = new AbortController();
    extendController.current = controller;
    try {
      await api.accounts(controller.signal);
    } catch (cause) {
      if (!controller.signal.aborted) setError(errorMessage(cause));
    } finally {
      if (!controller.signal.aborted) setExtending(false);
    }
  }
  if (expired)
    return (
      <main>
        <h1>Tu sesión terminó</h1>
        <p>Estamos volviendo al ingreso seguro.</p>
        <a href="/ingreso">Volver a ingresar</a>
      </main>
    );
  return (
    <>
      {children}
      {remaining <= 60 && (
        <section className="session-warning" aria-labelledby="session-warning-title">
          <div>
            <h2 id="session-warning-title" role="alert">
              <Clock3 size={20} />
              Tu sesión está por terminar
            </h2>
            <p>Tiempo restante: {remaining} segundos.</p>
            {error && <p role="alert">{error}</p>}
          </div>
          <div className="actions">
            <a href="/ingreso">
              <LogOut size={17} />
              Salir
            </a>
            <button type="button" className="primary" disabled={extending} onClick={extend}>
              <RefreshCw size={17} />
              {extending ? 'Extendiendo…' : 'Extender sesión'}
            </button>
          </div>
        </section>
      )}
    </>
  );
}
