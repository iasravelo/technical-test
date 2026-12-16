# Agregar Comprobantes de transferencias

## Punto de partida

Primero ejecuta `npm ci`, `npx playwright install chromium firefox` y `npm test`. Para trabajar usa `npm run dev`. El README explica descargas, puertos y escenarios de error.

Lee en este orden:

1. `src/App.tsx`: navegación entre las dos pantallas y estado de cuentas.
2. `src/domain/contracts.ts`: tipos que se validan en ejecución. `Receipt` solo tiene `comprobante` y `estado`.
3. `src/features/transfer/TransferForm.tsx`: el bloque posterior a `await api.transfer(...)` recibe el comprobante.
4. `src/services/api.ts`: sesión, XSRF, errores y cancelación. No dupliques fetch en una pantalla.
5. `src/features/session/SessionBoundary.tsx`: al expirar desmonta toda la aplicación.

## Alcance que permite el contrato actual

No existe un GET de comprobantes. Por tanto, la tercera pantalla puede mostrar **los comprobantes recibidos durante esta sesión de la aplicación**, no un historial bancario completo. Después de recargar quedará vacía. Dilo en el título del listado como “Comprobantes de esta sesión”; no inventes datos que la API no entrega.

Si el producto necesita histórico, detalle, descarga o conciliación tras una recarga, primero debe acordar un contrato con la API. No reutilices movimientos para inferir transferencias ni agregues endpoints por tu cuenta. En la entrega actual no se implementa esta tercera pantalla: esta guía describe la extensión.

## Pasos

### 1. Crear el componente

Crea `src/features/receipts/Receipts.tsx` con este punto de partida:

```tsx
import type { Receipt } from '../../domain/contracts';

export function Receipts({ receipts }: { receipts: readonly Receipt[] }) {
  return (
    <section aria-labelledby="receipts-title">
      <div className="section-heading">
        <h1 id="receipts-title" tabIndex={-1}>Comprobantes de esta sesión</h1>
      </div>
      {receipts.length === 0 ? (
        <div className="empty-state">
          <h2>No hay comprobantes</h2>
        </div>
      ) : (
        <div className="table-scroll" tabIndex={0} role="region" aria-label="Comprobantes">
          <table>
            <caption className="sr-only">Comprobantes recibidos en esta sesión</caption>
            <thead>
              <tr><th scope="col">Comprobante</th><th scope="col">Estado</th></tr>
            </thead>
            <tbody>
              {receipts.map(receipt => (
                <tr key={receipt.comprobante}>
                  <td>{receipt.comprobante}</td><td>En proceso</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
```

No muestres “Transferencia exitosa”: `EN_PROCESO` significa solicitud recibida, no abono confirmado. Tampoco añadas fecha, valor o beneficiario al tipo sin una fuente autoritativa.

### 2. Elevar solo el comprobante al estado de App

En `App.tsx`, importa `Receipt` junto con `Account` y añade:

```tsx
const [receipts, setReceipts] = useState<Receipt[]>([]);

function receiveReceipt(receipt: Receipt) {
  setReceipts(current => [
    receipt,
    ...current.filter(item => item.comprobante !== receipt.comprobante),
  ].slice(0, 100));
}
```

El límite de 100 es para este listado de sesión, no un histórico completo. Si se necesita conservar más, exige un listado paginado de servidor. No sustituyas esta memoria por localStorage, sessionStorage, IndexedDB o un service worker.

### 3. Separar el evento de comprobante de la actualización de cuentas

El callback actual `onReceipt: () => void` refresca cuentas tanto después de éxito como después de un 422. No lo conviertas directamente en un callback que espera un comprobante en todos los casos.

En las props de `TransferForm` reemplázalo por dos callbacks:

```tsx
onReceipt: (receipt: Receipt) => void;
onAccountsChanged: () => void;
```

En el éxito, después de `setPhase('done')`, llama a `onReceipt(result)` y `onAccountsChanged()`. En el bloque de 422 llama solo a `onAccountsChanged()`. Actualiza también el destructuring de las props y los montajes de `TransferForm.test.tsx`.

Desde App pasa `onReceipt={receiveReceipt}` y `onAccountsChanged={() => setRetry(value => value + 1)}`. No subas `draft`, `attempt`, la clave, la cuenta destino ni el cuerpo del POST al estado compartido.

### 4. Registrar la pantalla

- Amplía el tipo de `view` a `'movements' | 'transfer' | 'receipts'`.
- Importa `Receipts` y un icono `ReceiptText` de `lucide-react`.
- Añade un botón en `nav[aria-label="Principal"]` con las mismas clases `nav-item`, `aria-current` y `disabled={locked}` que los existentes. Su acción será `setView('receipts')`.
- En el contenido de `main`, añade una rama anterior a movimientos: cuando `view === 'receipts'`, renderiza `<Receipts receipts={receipts} />`.
- Mantén un solo h1 por pantalla. Al cambiar de pantalla, mueve el foco al h1 correspondiente con un efecto que dependa de `view`; no lo hagas en cada render.

No montes las tres pantallas ocultándolas con CSS: conservarías formulario, efectos y peticiones cuando ya no se usan. El desmontaje es parte de la limpieza de datos sensibles.

### 5. Pruebas que debes añadir

En `src/features/receipts/Receipts.test.tsx`, usa los mismos imports de Testing Library y Vitest que en las pruebas de movimientos. Cubre:

- Array vacío: aparece “No hay comprobantes”.
- Dos comprobantes: dos filas de datos, encabezados semánticos y estado “En proceso”.
- Comprobante con texto que parece HTML: se muestra como texto, nunca se ejecuta.

En `tests/portal.spec.ts`, reutiliza `openTransfer`, `fillTransfer` y `accessibility`:

1. Envía una transferencia, abre Comprobantes y verifica el identificador recibido.
2. En el escenario de respuesta perdida, reintenta y verifica que aparece una sola fila.
3. Provoca un 422 y comprueba que no se agrega un comprobante ficticio.
4. Recarga: la lista debe quedar vacía; storage debe seguir vacío.
5. Expira la sesión con el reloj de Playwright: se vuelve a `/ingreso` y los comprobantes ya no están montados.
6. Ejecuta axe y navega con Tab; comprueba 390 y 320 px de ancho.

Si introduces un endpoint aprobado en otra iteración, define primero su esquema en `contracts.ts`, agrega el método a `api`, implementa su simulación y sus pruebas HTTP. Usa AbortController y la guardia de identidad del patrón de Movimientos; nunca copies un bucle que descargue todas las páginas.

## Cierre del cambio

Ejecuta `npm run format` y `npm test`. Agrega la decisión a `DECISIONES.md`, especialmente el alcance de sesión y la retención de 100 comprobantes. Actualiza riesgos si cambia la persistencia o el contrato. Haz un commit para el componente y pruebas, y otro para la integración y documentación. No subas `dist`, perfiles de navegador ni reportes con datos.