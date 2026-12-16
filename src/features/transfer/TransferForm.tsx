import { useEffect, useRef, useState, type SyntheticEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleCheck,
  LockKeyhole,
  RefreshCw,
  Send,
} from 'lucide-react';
import {
  banks,
  validateTransfer,
  type Account,
  type Receipt,
  type Transfer,
} from '../../domain/contracts';
import { cents, money } from '../../domain/money';
import { api, ApiError, errorMessage } from '../../services/api';

type Errors = Partial<Record<keyof Transfer, string>>;
type Attempt = { key: string; payload: Transfer };
type Phase = 'edit' | 'review' | 'sending' | 'uncertain' | 'done';
const phaseTitles: Record<Phase, string> = {
  edit: 'Transferencia a terceros',
  review: 'Confirma tu transferencia',
  sending: 'Confirma tu transferencia',
  uncertain: 'Confirma tu transferencia',
  done: 'Transferencia recibida',
};
const phaseSteps: Record<Phase, number> = { edit: 0, review: 1, sending: 1, uncertain: 1, done: 2 };
const blank: Transfer = {
  cuentaOrigen: '',
  bancoDestino: '',
  tipoCuentaDestino: 'AHORROS',
  numeroCuentaDestino: '',
  tipoDocumentoTitular: 'CC',
  numeroDocumentoTitular: '',
  valor: '',
  descripcion: '',
  claveDinamica: '',
};

export function TransferForm({
  accounts,
  onReceipt,
  onLockChange,
}: Readonly<{
  accounts: Account[];
  onReceipt: () => void;
  onLockChange: (locked: boolean) => void;
}>) {
  const eligible = accounts.filter(
    (account) => account.moneda === 'COP' && cents(account.saldoDisponible) > 0n,
  );
  const [draft, setDraft] = useState<Transfer>(() => ({
    ...blank,
    cuentaOrigen: eligible[0]?.numero ?? '',
  }));
  const [phase, setPhase] = useState<Phase>('edit');
  const [errors, setErrors] = useState<Errors>({});
  const [message, setMessage] = useState('');
  const [receipt, setReceipt] = useState<Receipt>();
  const [now, setNow] = useState(Date.now());
  const [tokenAt, setTokenAt] = useState<number | null>(null);
  const [retryAt, setRetryAt] = useState(0);
  const attempt = useRef<Attempt | null>(null);
  const submitting = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const title = useRef<HTMLHeadingElement>(null);
  const errorSummary = useRef<HTMLDivElement>(null);
  const previousPhase = useRef<Phase>('edit');
  const locked = phase === 'sending' || phase === 'uncertain';
  const tokenSeconds =
    tokenAt === null ? 0 : Math.max(0, Math.ceil((tokenAt + 60000 - now) / 1000));
  const retrySeconds = Math.max(0, Math.ceil((retryAt - now) / 1000));
  const source = accounts.find((account) => account.numero === draft.cuentaOrigen);
  const payload = (): Transfer => ({
    ...draft,
    descripcion: draft.descripcion.trim(),
    valor: /^\d{1,9}$/.test(draft.valor) ? `${draft.valor}.00` : draft.valor,
  });
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => {
      clearInterval(timer);
      controller.current?.abort();
      attempt.current = null;
    };
  }, []);
  useEffect(() => {
    onLockChange(locked);
    return () => onLockChange(false);
  }, [locked, onLockChange]);
  useEffect(() => {
    if (!locked) return;
    const prevent = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', prevent);
    return () => window.removeEventListener('beforeunload', prevent);
  }, [locked]);
  useEffect(() => {
    if (previousPhase.current !== phase) {
      title.current?.focus();
      previousPhase.current = phase;
    }
  }, [phase]);
  useEffect(() => {
    if (Object.keys(errors).length) errorSummary.current?.focus();
  }, [errors]);
  useEffect(() => {
    if (tokenAt !== null && tokenSeconds === 0 && !locked && phase !== 'done') {
      setDraft((current) => ({ ...current, claveDinamica: '' }));
      setTokenAt(null);
      attempt.current = null;
      setPhase('edit');
      setErrors({ claveDinamica: 'La clave venció. Genera una nueva clave dinámica.' });
    }
  }, [tokenAt, tokenSeconds, locked, phase]);

  function change(name: keyof Transfer, value: string) {
    setDraft((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
    setMessage('');
    if (name === 'claveDinamica') {
      setNow(Date.now());
      setTokenAt(/^\d{6}$/.test(value) ? Date.now() : null);
    }
  }
  function review(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextErrors = validateTransfer(payload(), accounts);
    if (tokenAt === null || Date.now() >= tokenAt + 60000)
      nextErrors.claveDinamica = 'Ingresa una clave dinámica vigente de 6 dígitos.';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) return;
    setMessage('');
    setPhase('review');
  }
  function handleFailure(cause: unknown) {
    const apiError = cause instanceof ApiError ? cause : new ApiError(0, 'SIN_CONEXION');
    setMessage(errorMessage(apiError));
    if (apiError.status === 0 || apiError.status === 503) {
      setRetryAt(Date.now() + (apiError.status === 503 ? apiError.retryAfter : 1000));
      setNow(Date.now());
      setPhase('uncertain');
      return;
    }
    attempt.current = null;
    setDraft((current) => ({ ...current, claveDinamica: '' }));
    setTokenAt(null);
    setPhase('edit');
    const nextErrors: Errors = {};
    for (const [field, text] of Object.entries(apiError.fields))
      if (field in blank) nextErrors[field as keyof Transfer] = text;
    if (apiError.status === 409)
      nextErrors.claveDinamica = 'Genera una clave nueva; la anterior ya se utilizó.';
    if (apiError.status === 422) {
      nextErrors.valor = 'Fondos insuficientes. Revisa el valor y tu saldo.';
      onReceipt();
    }
    setErrors(nextErrors);
  }
  async function send() {
    if (submitting.current || Date.now() < retryAt) return;
    if (!attempt.current) {
      const nextErrors = validateTransfer(payload(), accounts);
      if (tokenAt === null || Date.now() >= tokenAt + 60000)
        nextErrors.claveDinamica = 'La clave venció. Genera una nueva clave dinámica.';
      if (Object.keys(nextErrors).length) {
        setErrors(nextErrors);
        setPhase('edit');
        return;
      }
      attempt.current = { key: crypto.randomUUID(), payload: payload() };
    }
    submitting.current = true;
    setPhase('sending');
    setMessage('');
    controller.current = new AbortController();
    const signal = controller.current.signal;
    try {
      const result = await api.transfer(attempt.current.payload, attempt.current.key, signal);
      if (signal.aborted) return;
      setReceipt(result);
      setDraft({ ...blank });
      setTokenAt(null);
      attempt.current = null;
      setPhase('done');
      onReceipt();
    } catch (cause) {
      if (signal.aborted) return;
      handleFailure(cause);
    } finally {
      submitting.current = false;
    }
  }
  function field(
    name: keyof Transfer,
    label: string,
    options: { maxLength?: number; type?: string; numeric?: boolean; hint?: string } = {},
  ) {
    return (
      <div className="form-field">
        <label htmlFor={name}>{label}</label>
        <input
          id={name}
          name={name}
          value={draft[name]}
          onChange={(event) => change(name, event.target.value)}
          type={options.type ?? 'text'}
          maxLength={options.maxLength}
          inputMode={options.numeric ? 'numeric' : undefined}
          autoComplete={name === 'claveDinamica' ? 'one-time-code' : 'off'}
          spellCheck={false}
          required
          aria-invalid={!!errors[name]}
          aria-describedby={
            [errors[name] ? `${name}-error` : '', options.hint ? `${name}-hint` : '']
              .filter(Boolean)
              .join(' ') || undefined
          }
        />
        {options.hint && (
          <span className="field-hint" id={`${name}-hint`}>
            {options.hint}
          </span>
        )}
        {errors[name] && (
          <span id={`${name}-error`} className="field-error">
            {errors[name]}
          </span>
        )}
      </div>
    );
  }
  function select(
    name: keyof Transfer,
    label: string,
    options: readonly (readonly [string, string])[],
  ) {
    return (
      <div className="form-field">
        <label htmlFor={name}>{label}</label>
        <select
          id={name}
          name={name}
          value={draft[name]}
          onChange={(event) => change(name, event.target.value)}
          required
          aria-invalid={!!errors[name]}
          aria-describedby={errors[name] ? `${name}-error` : undefined}
        >
          {options.map(([value, text]) => (
            <option key={value} value={value}>
              {text}
            </option>
          ))}
        </select>
        {errors[name] && (
          <span id={`${name}-error`} className="field-error">
            {errors[name]}
          </span>
        )}
      </div>
    );
  }
  return (
    <section className="transfer" aria-labelledby="transfer-title">
      <div className="section-heading">
        <div>
          <p className="eyebrow">PAGOS / TRANSFERENCIAS</p>
          <h1 id="transfer-title" ref={title} tabIndex={-1}>
            {phaseTitles[phase]}
          </h1>
        </div>
        <span className="period-badge">ACH · Pesos colombianos</span>
      </div>
      <ol className="steps" aria-label="Etapas de transferencia">
        {['Datos', 'Confirmación', 'Comprobante'].map((label, index) => (
          <li key={label} aria-current={phaseSteps[phase] === index ? 'step' : undefined}>
            <span>
              {phaseSteps[phase] > index ? <Check size={14} aria-hidden="true" /> : index + 1}
            </span>
            {label}
          </li>
        ))}
      </ol>
      {message && (
        <div role="alert" className="notice">
          <p>{message}</p>
          {message.includes('seguridad') && <a href="/ingreso">Volver al ingreso seguro</a>}
        </div>
      )}
      {phase === 'edit' && (
        <form noValidate autoComplete="off" onSubmit={review}>
          {Object.values(errors).some(Boolean) && (
            <div role="alert" tabIndex={-1} ref={errorSummary} className="error-summary">
              <h2>Revisa estos datos</h2>
              <ul>
                {Object.entries(errors)
                  .filter(([, error]) => error)
                  .map(([name, error]) => (
                    <li key={name}>
                      <a
                        href={`#${name}`}
                        onClick={(event) => {
                          event.preventDefault();
                          document.getElementById(name)?.focus();
                        }}
                      >
                        {error}
                      </a>
                    </li>
                  ))}
              </ul>
            </div>
          )}
          <fieldset>
            <legend>Cuenta de origen</legend>
            <div className="form-grid">
              {select('cuentaOrigen', 'Cuenta origen', [
                ['', 'Selecciona una cuenta'],
                ...eligible.map(
                  (account) => [account.numero, `${account.numero} · ${account.tipo}`] as const,
                ),
              ])}
              <div className="available">
                <span>Saldo disponible</span>
                <strong>{source ? money(source.saldoDisponible, 'COP') : '$ 0'}</strong>
              </div>
            </div>
            {!eligible.length && (
              <p role="alert" className="field-error">
                No tienes cuentas en pesos con saldo disponible.
              </p>
            )}
          </fieldset>
          <fieldset>
            <legend>Destino de la transferencia</legend>
            <div className="form-grid">
              {select('bancoDestino', 'Banco destino', [['', 'Selecciona un banco'], ...banks])}
              {select('tipoCuentaDestino', 'Tipo de cuenta destino', [
                ['AHORROS', 'Ahorros'],
                ['CORRIENTE', 'Corriente'],
              ])}
              {field('numeroCuentaDestino', 'Número de cuenta destino', {
                numeric: true,
                maxLength: 17,
                hint: 'Entre 6 y 17 dígitos.',
              })}
              {select('tipoDocumentoTitular', 'Tipo de documento del titular', [
                ['CC', 'Cédula de ciudadanía'],
                ['NIT', 'NIT'],
              ])}
              {field('numeroDocumentoTitular', 'Número de documento del titular', {
                numeric: true,
                maxLength: 10,
                hint:
                  draft.tipoDocumentoTitular === 'NIT'
                    ? 'Incluye el dígito de verificación, sin guion.'
                    : 'Entre 6 y 10 dígitos.',
              })}
            </div>
          </fieldset>
          <fieldset>
            <legend>Detalle del pago</legend>
            <div className="form-grid">
              {field('valor', 'Valor en pesos colombianos', {
                numeric: true,
                maxLength: 9,
                hint: 'De $ 1.000 a $ 50.000.000, sin puntos ni decimales.',
              })}
              {field('descripcion', 'Descripción', {
                maxLength: 140,
                hint: 'Máximo 140 caracteres.',
              })}
            </div>
          </fieldset>
          <fieldset>
            <legend>
              <LockKeyhole size={17} aria-hidden="true" />
              Autorización
            </legend>
            <div className="token-field">
              {field('claveDinamica', 'Clave dinámica', {
                numeric: true,
                maxLength: 6,
                type: 'password',
                hint: 'Código de 6 dígitos de Cordillera Token.',
              })}
              {tokenAt !== null && (
                <p className="field-hint">Vigencia de esta captura: {tokenSeconds} s</p>
              )}
            </div>
          </fieldset>
          <div className="form-actions">
            <span>
              <LockKeyhole size={15} />
              Operación protegida
            </span>
            <button className="primary" type="submit" disabled={!eligible.length}>
              Revisar transferencia
              <ArrowRight size={18} />
            </button>
          </div>
        </form>
      )}
      {(phase === 'review' || locked) && (
        <div className="review">
          <h2>Resumen de la operación</h2>
          <dl className="review-details">
            <div>
              <dt>Cuenta origen</dt>
              <dd>{draft.cuentaOrigen}</dd>
            </div>
            <div>
              <dt>Banco destino</dt>
              <dd>{banks.find(([code]) => code === draft.bancoDestino)?.[1]}</dd>
            </div>
            <div>
              <dt>Cuenta destino</dt>
              <dd>
                {draft.tipoCuentaDestino} · {draft.numeroCuentaDestino}
              </dd>
            </div>
            <div>
              <dt>Documento del titular</dt>
              <dd>
                {draft.tipoDocumentoTitular} · {draft.numeroDocumentoTitular}
              </dd>
            </div>
            <div>
              <dt>Descripción</dt>
              <dd>{draft.descripcion}</dd>
            </div>
            <div className="review-amount">
              <dt>Valor a transferir</dt>
              <dd>{money(payload().valor, 'COP')}</dd>
            </div>
          </dl>
          {phase === 'review' && (
            <>
              <p className="field-hint">Clave dinámica vigente durante {tokenSeconds} s.</p>
              <div className="form-actions">
                <button type="button" onClick={() => setPhase('edit')}>
                  <ArrowLeft size={18} />
                  Corregir datos
                </button>
                <button type="button" className="primary" onClick={send}>
                  <Send size={18} />
                  Confirmar y transferir
                </button>
              </div>
            </>
          )}
          {phase === 'sending' && (
            <p className="sending" role="status">
              <span className="spinner" aria-hidden="true" />
              Enviando transferencia…
            </p>
          )}
          {phase === 'uncertain' && (
            <div className="uncertain">
              <p>
                No conocemos el resultado final. Reintenta esta misma operación para recuperar su
                comprobante sin duplicarla. No la crees nuevamente.
              </p>
              <button type="button" className="primary" disabled={retrySeconds > 0} onClick={send}>
                <RefreshCw size={18} />
                {retrySeconds
                  ? `Reintentar en ${retrySeconds} s`
                  : 'Reintentar la misma transferencia'}
              </button>
            </div>
          )}
        </div>
      )}
      {phase === 'done' && receipt && (
        <div className="receipt">
          <CircleCheck size={48} aria-hidden="true" />
          <h2>Tu solicitud está en proceso</h2>
          <p>
            El banco recibió la transferencia. Esto no confirma todavía el abono en el banco
            destino.
          </p>
          <dl>
            <dt>Comprobante</dt>
            <dd>{receipt.comprobante}</dd>
            <dt>Estado</dt>
            <dd>EN PROCESO</dd>
          </dl>
          <button
            type="button"
            className="primary"
            onClick={() => {
              setDraft({ ...blank, cuentaOrigen: eligible[0]?.numero ?? '' });
              setReceipt(undefined);
              setErrors({});
              setPhase('edit');
            }}
          >
            <ArrowRight size={18} />
            Nueva transferencia
          </button>
        </div>
      )}
    </section>
  );
}
