# Cordillera Empresas

Cliente React y TypeScript para la prueba DS-FE-20261119-65t7. API y pasarela simuladas en el mismo origen; no se conecta a un banco real.

## Requisitos y ejecución

Node.js 22.12 o superior y npm. Se verificó con Node 22.24 en Windows. Ejecutar desde esta carpeta:

```sh
npm ci
npx playwright install chromium firefox
npm run dev
```

Abrir la dirección localhost que imprime Vite. Usar **localhost**, no una IP: las cookies de la simulación llevan Secure y los navegadores permiten probarlas en localhost. No ingresar datos reales.

```sh
npm test
```

Este comando ejecuta formato, pruebas unitarias y de componentes, compilación, Playwright (accesibilidad, seguridad y rendimiento) y una prueba aislada en Firefox 128.4 ESR. Tarda aproximadamente cuatro minutos, más las descargas de la primera ejecución.

Selenium Manager descarga Firefox 128.4.0 ESR y geckodriver en su caché de usuario la primera vez; no reemplaza Firefox instalado ni usa su perfil. Se necesita acceso a las descargas de Mozilla/GitHub. ESR se usa solo con los datos ficticios locales. En Linux pueden hacer falta bibliotecas del sistema: `npx playwright install --with-deps chromium firefox` prepara las de Playwright; la instalación del navegador ESR también requiere las bibliotecas habituales de Firefox.

Playwright usa los puertos **4174** y la prueba ESR el **4175**, ambos deben estar libres. Se inician y apagan automáticamente. Si un puerto está ocupado la prueba falla explícitamente, no reutiliza un servidor ajeno.

| Comando | Uso |
|---|---|
| `npm run test:unit` | Reglas, componentes, API HTTP y recorrido de las 1000 páginas. |
| `npm run test:e2e` | Navegadores sobre `dist`; ejecutar `npm run build` antes si cambió el código. |
| `npm run test:esr` | Flujo de consulta/transferencia y axe en Firefox 128.4 ESR, sobre `dist`. |
| `npm run typecheck` | TypeScript estricto sin generar archivos. |
| `npm run format` | Aplicar formato a código y configuración; no modifica el enunciado. |
| `npm run format:check` | Comprobar formato. |
| `npm audit` | Revisar avisos conocidos de dependencias. |
| `npx playwright show-report` | Abrir el reporte de la última ejecución. |

Chromium y Firefox se ejecutan siempre. En Windows se detectan Chrome y Edge en sus rutas habituales y también se prueban. En otros entornos se pueden activar con `TEST_CHROME=1` y `TEST_EDGE=1`, teniendo esos navegadores instalados. En PowerShell: `$env:TEST_CHROME='1'` y `$env:TEST_EDGE='1'` antes de `npm test`.

```sh
npm run build
npm run preview
```

Preview también incluye la simulación. `dist/` contiene solo el cliente; en un despliegue real la pasarela y la API deben existir por separado.

## Datos y consulta

La demostración abre noviembre de 2026 de forma deliberada. Hay 50.000, 37, 12 y 0 movimientos en las cuatro cuentas del enunciado. El selector cambia la cuenta; las fechas y la búsqueda se consultan en el servidor. Se muestran 50 filas por página, sin precargar el mes completo. Se puede avanzar hasta la última página y volver con los cursores visitados.

El middleware genera los datos una vez, fuera del navegador. La primera consulta sin texto de recaudo tarda entre 1,5 y 2,5 segundos; las demás entre 150 y 400 ms. Las fechas se muestran en Colombia. Los débitos conservan su signo. Las operaciones monetarias usan centavos enteros.

## Escenarios reproducibles

Agregar `?escenario=movimientos-503` a la URL inicial. El error ocurre una vez por sesión y el cliente espera Retry-After antes de volver a consultar. También existen `movimientos-400`, `movimientos-404`, `sesion-401`, `transferencia-400`, `transferencia-403`, `transferencia-409`, `transferencia-422`, `transferencia-503` y `transferencia-respuesta-perdida`. Una nueva sesión de demostración reinicia los fallos. No se agregaron endpoints de control.

Para reiniciar una sesión, abre `/ingreso` y pulsa “Iniciar sesión de demostración”. Después vuelve a añadir el escenario deseado a la URL. Los fallos se consumen una sola vez, salvo `sesion-401`, que siempre expira la sesión.

| Escenario | Resultado esperado |
|---|---|
| `movimientos-400` / `movimientos-404` | Error comprensible y posibilidad de consultar nuevamente. |
| `movimientos-503` | Espera de al menos 2 s antes del reintento, sin descargar páginas adicionales. |
| `sesion-401` | Desmontaje de las pantallas y redirección a `/ingreso`. |
| `transferencia-400` | Error asociado a cuenta destino, con foco en el resumen. |
| `transferencia-403` | Mensaje de seguridad y enlace al ingreso. |
| `transferencia-409` | Solicitud de una clave dinámica nueva. |
| `transferencia-422` | Fondos insuficientes y actualización de cuentas. |
| `transferencia-503` | Botón de reintento bloqueado durante Retry-After; se conserva el UUID. |
| `transferencia-respuesta-perdida` | El débito se acepta, pero el JSON llega truncado. Reintentar recupera el mismo comprobante y no debita dos veces. |

Ejemplo de formulario: origen 0012-4587-38, Bancolombia, ahorros, cuenta 30012345678, NIT 8001234567, valor `1250000`, descripción “Pago factura 2231”, clave `482913`. Cualquier clave de seis dígitos no usada funciona en la simulación; no hay integración con Cordillera Token. El valor se captura sin separadores y se envía como `"1250000.00"`.

## Seguridad y sesión

La sesión vive en `CE_SESION`, HttpOnly, Secure y SameSite=Strict. El cliente no puede leerla. `CE_XSRF` es una cookie separada y se copia al encabezado `X-CE-XSRF` al enviar una transferencia. Cada POST lleva un UUID de idempotencia. El aviso de sesión aparece con 60 segundos restantes; “Extender sesión” realiza un GET de cuentas. No hay peticiones periódicas para mantenerla abierta.

No se usan localStorage, sessionStorage ni IndexedDB. No se registran datos del formulario en consola. La clave nunca aparece en la revisión. Tras un éxito se limpia el formulario; cambiar de pantalla lo desmonta. Mientras un envío tiene resultado incierto solo se permite reintentar el mismo intento. Una recarga forzada pierde ese estado: ver `RIESGOS.md` antes de integrar una API real.

La CSP impide scripts inline en desarrollo y preview. Preview también restringe estilos a archivos externos. Desarrollo permite estilos inline exclusivamente por la inyección de CSS de Vite. No se cargan fuentes, imágenes ni scripts de terceros. El símbolo de marca usa Lucide y las fuentes están en el bundle.

## Evidencia de calidad

Playwright guarda el informe en `playwright-report/` y el resultado estructurado en `test-results/results.json`. La prueba de rendimiento adjunta `rendimiento.json`: primera página pintada, INP oficial de Web Vitals, Event Timing, nodos y heap aproximado. Las capturas de escritorio/móvil quedan en `test-results/`; no se versionan ni contienen claves.

La prueba de volumen recorre los 1000 cursores y valida 50.000 ids. La prueba de navegador mantiene 50 filas mientras avanza páginas y busca, con CPU emulada x4. La simulación mantiene la latencia especificada. La primera consulta es de noviembre de 2026 aunque el reloj del equipo marque otro mes.

Las cifras y versiones observadas están en `DECISIONES.md`. Cero infracciones de axe no equivale a una certificación WCAG completa; tampoco un INP de laboratorio certifica p75 de usuarios reales. Las verificaciones manuales pendientes están en `RIESGOS.md`.

## Estructura

- `src/domain`: contratos y dinero.
- `src/services`: HTTP, errores y eventos de sesión.
- `src/features`: pantallas y pruebas cercanas al componente.
- `mock`: fixtures, API y pasarela locales; no se empaqueta en el cliente.
- `tests`: verificaciones con navegador.

Documentos de entrega: [DECISIONES.md](DECISIONES.md), [INCIDENTE.md](INCIDENTE.md), [RIESGOS.md](RIESGOS.md) y [GUIA-EXTENSION.md](GUIA-EXTENSION.md).

## Antes de sustentar

Recorre la consulta desde `Movements` hasta `api.movements` y `getPage`. Después sigue un POST desde `send` hasta el resultado idempotente del mock. Debes poder explicar por qué abortar no basta, por qué no se descargan las 50.000 filas, por qué un reintento conserva UUID y cuerpo, y por qué el frontend no puede garantizar la vigencia real de una clave ni recuperar una operación después de perder su estado en memoria.