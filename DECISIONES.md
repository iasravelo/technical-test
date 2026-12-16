# Registro de decisiones - DS-FE-20261119-65t7

Inicio: 2026-12-16 06:35:20 -05:00 · Fin de la Parte 1: 2026-12-16 06:46:12 -05:00 · Fin: pendiente

## Supuestos

| # | Supuesto | Por qué lo asumí | Qué cambiaría si es falso |
|---|---|---|---|
| S-01 | El reloj de negocio de la demostración es noviembre de 2026. | Es el único mes con datos del enunciado; la fecha del equipo es diciembre. | Usar el mes actual calculado en Colombia al conectar la API real. |
| S-02 | Se puede recorrer el resultado por páginas de 50 registros. | El contrato ofrece cursores y no exige scroll infinito ni descargar todo. | Si exigen scroll continuo, usar virtualización con ventana de páginas limitada. |
| S-03 | El origen local simula también la pasarela. | No hay proveedor de autenticación ni backend real en esta prueba. | Retirar la simulación y mantener las peticiones relativas con cookies de la pasarela real. |

## Decisiones

### D-01 React con TypeScript y Vite
- **Tema:** stack
- **Contexto:** Hay dos pantallas, estados concurrentes y una entrega corta que debe poder explicar otro desarrollador.
- **Alternativas consideradas:** Angular aporta formularios y convenciones integradas, con más estructura inicial. React permite un cliente pequeño, pero exige definir los límites del estado. Vue también encaja; sumar otro enfoque no resuelve una necesidad del ejercicio.
- **Decisión:** React, TypeScript estricto y Vite, sin framework de servidor ni estado global de terceros.
- **Por qué:** El estado compartido se limita a cuentas y sesión; el resto pertenece a cada pantalla.
- **Consecuencias y trade-offs:** Menos dependencias de arquitectura; hay que probar explícitamente cancelación, sesión y formularios.
- **Dónde se ve:** package.json, tsconfig.json, src/.

### D-02 Dinero exacto y presentación separada
- **Tema:** datos
- **Contexto:** La API transporta decimales como texto y COP se presenta sin decimales.
- **Alternativas consideradas:** Number simplifica el código pero introduce errores binarios. Una biblioteca decimal sirve para operaciones complejas, pero aquí solo sumamos, restamos y comparamos centavos.
- **Decisión:** BigInt en centavos para calcular; texto decimal en JSON; formato explícito del banco al mostrar.
- **Por qué:** No perder precisión ni confundir el redondeo visual con el saldo real.
- **Consecuencias y trade-offs:** COP se redondea solo al presentar, a la unidad más próxima; USD conserva centavos. BigInt no se serializa directamente.
- **Dónde se ve:** src/domain/money.ts y sus pruebas.

### D-03 Páginas acotadas, no descarga automática
- **Tema:** rendimiento
- **Contexto:** La cuenta grande tiene 50.000 movimientos; el incidente acumula filas, solicitudes y nodos.
- **Alternativas consideradas:** Descargar todo y virtualizar limita DOM, pero no red ni memoria. Paginación explícita mantiene las tres acotadas, a cambio de navegar entre páginas.
- **Decisión:** Pedir 50 registros, reemplazar la página y conservar solo los cursores anteriores. Buscar en la API con debounce y cancelar solicitudes al cambiar los filtros.
- **Por qué:** En equipos de 4 GB evitar trabajo es más eficaz que hacerlo más rápido.
- **Consecuencias y trade-offs:** Sin salto arbitrario ni filtro local; volver atrás vuelve a consultar. Se añade una guardia de identidad para respuestas tardías aunque el transporte ignore abort.
- **Dónde se ve:** src/features/movements/ (se completa en la Parte 1).

### D-04 Simulación HTTP aislada del cliente
- **Tema:** arquitectura
- **Contexto:** Necesitamos comprobar cookies HttpOnly, cabeceras, latencias e idempotencia sin un backend real.
- **Alternativas consideradas:** Interceptar fetch en el navegador es sencillo, pero no reproduce una cookie HttpOnly. MSW ofrece buenos interceptores, aunque exige un service worker adicional. Un middleware local de Vite permite usar HTTP real sin añadir un servidor de producto.
- **Decisión:** Middleware exclusivo de desarrollo y preview. Tres endpoints del contrato y una página de ingreso que representa la pasarela.
- **Por qué:** El cliente sigue usando fetch y rutas relativas; no conoce dónde están los datos.
- **Consecuencias y trade-offs:** El proceso Node conserva fixtures y sesiones en memoria. No es un backend desplegable; al reiniciar se pierde la sesión. Los escenarios de fallo son explícitos para poder repetirlos.
- **Dónde se ve:** mock/api.ts, mock/data.ts, vite.config.ts.

### D-05 Datos reproducibles y reloj de negocio
- **Tema:** datos
- **Contexto:** El documento combina ejemplos del 18 de noviembre con datos de todo el mes.
- **Alternativas consideradas:** Aleatoriedad completa produce pruebas inestables. Un dataset fijo generado por fórmulas permite reproducir errores sin versionar 50.000 filas.
- **Decisión:** Generación determinista en Node, 42.500 recaudos y 7.500 débitos, ids y fechas descendentes, ejemplos preservados. Consultas iniciales del 1 al 30 de noviembre.
- **Por qué:** Las pruebas deben fallar por el código, no por cambiar la muestra.
- **Consecuencias y trade-offs:** Los saldos históricos sintéticos no pretenden reconciliarse con el saldo disponible del fixture: disponible y contable no son el mismo dato. La clave dinámica no se verifica contra un proveedor real.
- **Dónde se ve:** mock/data.ts, mock/api.test.ts.

### D-06 Validar el contrato y las dependencias
- **Tema:** seguridad
- **Contexto:** TypeScript no valida JSON en ejecución y la instalación inicial reportó dependencias vulnerables.
- **Alternativas consideradas:** Confiar en casts reduce código pero oculta respuestas inválidas. Esquemas Zod verifican límites y permiten compartir las reglas del formulario con la simulación.
- **Decisión:** Validación de respuestas y formulario con Zod; actualizar las versiones afectadas antes de avanzar.
- **Por qué:** Evitar estados bancarios construidos con datos incompletos o tipos incorrectos.
- **Consecuencias y trade-offs:** Se añade tamaño al cliente. npm audit quedó sin alertas después de la actualización inicial; no sustituye revisión de seguridad.
- **Dónde se ve:** src/domain/contracts.ts, package-lock.json.

### D-07 Interfaz de trabajo y recursos locales
- **Tema:** diseño
- **Contexto:** El usuario consulta cuentas a diario; no necesita una portada ni gráficos decorativos.
- **Alternativas consideradas:** Tarjetas grandes y scroll infinito dan protagonismo visual, pero consumen espacio y complican el recorrido. Una tabla semántica y filtros visibles favorecen comparar valores y usar teclado.
- **Decisión:** Navegación lateral, tipografía Public Sans servida localmente, verde institucional, débitos con signo y color, tabla desplazable en móvil e iconos Lucide con nombre accesible.
- **Por qué:** Priorizar lectura, densidad moderada y ausencia de dependencias de red externas.
- **Consecuencias y trade-offs:** La tabla conserva sus columnas en móvil mediante desplazamiento horizontal. La CSP permite estilos de desarrollo de Vite, pero nunca scripts inline; preview restringe también los estilos a archivos del origen.
- **Dónde se ve:** src/styles.css, src/App.tsx, src/main.tsx, mock/api.ts.

### D-08 Cancelación, identidad y reintentos acotados
- **Tema:** patrón
- **Contexto:** AbortController por sí solo no garantiza que una promesa ya resuelta deje de actualizar estado.
- **Alternativas consideradas:** Solo cancelar simplifica, pero deja una carrera. Una biblioteca de caché aporta deduplicación, aunque aquí no queremos almacenar páginas bancarias ni precargarlas.
- **Decisión:** AbortController más guardia de efecto activo y clave cuenta/fechas/texto/cursor. Ocultar resultados obsoletos inmediatamente. Debounce de 300 ms y mínimo de tres caracteres.
- **Por qué:** La respuesta tardía no puede incorporarse bajo otro encabezado, incluso si el transporte ignora abort.
- **Consecuencias y trade-offs:** GET reintenta 503 dos veces, respetando Retry-After y con pequeño jitter; otros errores necesitan acción del usuario. Cada solicitud tiene timeout de 12 segundos. No hay polling de sesión.
- **Dónde se ve:** src/services/api.ts, src/features/movements/Movements.tsx y sus pruebas.

### D-09 Formulario por estados y validación de dominio
- **Tema:** patrón
- **Contexto:** Una transferencia necesita revisión, errores por campo y protección frente al doble envío.
- **Alternativas consideradas:** Un único submit con confirm del navegador no muestra suficiente contexto. Una biblioteca de formularios reduce trabajo en formularios grandes, pero aquí son diez campos y reglas compartidas con la API.
- **Decisión:** Estado local explícito: edición, revisión, envío, resultado incierto y comprobante. Validación Zod y comprobación exacta del saldo; solo cuentas COP con saldo positivo.
- **Por qué:** Cada estado tiene acciones permitidas claras. Un ref bloquea doble envío incluso antes del siguiente render.
- **Consecuencias y trade-offs:** La descripción es obligatoria y se limita a 140 caracteres como supuesto de producto. Se admiten pesos enteros en captura; JSON lleva dos decimales. Se valida la longitud del NIT, no su algoritmo de verificación, que no está especificado.
- **Dónde se ve:** src/features/transfer/TransferForm.tsx, src/domain/contracts.ts.

### D-10 Un intento no es cada clic
- **Tema:** seguridad
- **Contexto:** Un timeout puede ocurrir después de que el banco haya aceptado el débito.
- **Alternativas consideradas:** Crear UUID nuevo en cada reintento podría duplicar la operación. Reintentar POST automáticamente oculta al usuario una operación sensible.
- **Decisión:** UUID y copia inmutable del cuerpo por intento confirmado. Ante 503, timeout o respuesta ilegible se conserva el mismo par y el usuario reintenta explícitamente, respetando Retry-After. Un rechazo definitivo permite corregir y crear un intento nuevo.
- **Por qué:** La idempotencia protege también cuando el comprobante se pierde en la red.
- **Consecuencias y trade-offs:** Durante la incertidumbre se bloquea la navegación interna y se advierte antes de cerrar. No se persiste el intento por política del banco; una recarga forzada pierde la posibilidad de recuperarlo y requiere conciliación operativa. La simulación recuerda resultados definitivos, no un 503 previo a aceptar la operación.
- **Dónde se ve:** TransferForm.tsx, mock/api.ts, pruebas de respuesta perdida.

### D-11 Sesión de la pasarela, no tokens del cliente
- **Tema:** seguridad
- **Contexto:** La sesión vence en cinco minutos y la cookie de autenticación es HttpOnly.
- **Alternativas consideradas:** Guardar tokens en storage contradice la política. Hacer keep-alive periódico impediría la expiración por inactividad.
- **Decisión:** Cookies del mismo origen, X-CE-XSRF leído solo al enviar POST, deadline basado en cada respuesta y aviso a 60 segundos. Extender consulta cuentas únicamente por acción del usuario. Un 401 desmonta las pantallas y redirige a /ingreso.
- **Por qué:** El servidor es autoridad de sesión; el navegador solo avisa y envía sus cookies.
- **Consecuencias y trade-offs:** No hay localStorage, sessionStorage, IndexedDB ni logs de datos. Al ocultar la pestaña se revalida el reloj al volver. La expiración del cliente es conservadora; no sincronizamos actividad entre pestañas.
- **Dónde se ve:** src/services/api.ts, src/features/session/SessionBoundary.tsx, mock/api.ts.

### D-12 Clave dinámica y accesibilidad
- **Tema:** seguridad
- **Contexto:** La clave dura 60 segundos y el formulario debe ser operable con teclado y lector de pantalla.
- **Alternativas consideradas:** Mostrar la clave en el resumen facilitaría exposición accidental. Un modal de confirmación exige gestionar atrapamiento de foco; una etapa dentro de la página mantiene el recorrido simple.
- **Decisión:** Clave tipo password, no se copia al resumen, temporizador conservador desde la captura completa y limpieza después de éxito o rechazo. Resumen de errores enfocable, enlaces al campo, labels separados de ayudas, aria-invalid y aria-describedby.
- **Por qué:** Reducir exposición sin impedir pegar o usar gestores/tecnología de asistencia.
- **Consecuencias y trade-offs:** El tiempo real de generación solo lo conoce el proveedor del token; el contador local no certifica vigencia. La simulación comprueba formato y uso único, no integra ese proveedor. Un reintento incierto conserva el cuerpo original aunque el contador haya vencido, para recuperar el resultado idempotente.
- **Dónde se ve:** TransferForm.tsx y sus pruebas, tests/portal.spec.ts.

### D-13 Verificación en capas, sin exponer datos en reportes
- **Tema:** pruebas
- **Contexto:** Un componente puede pasar con mocks y fallar al usar cookies, CSP o comportamiento real del navegador.
- **Alternativas consideradas:** Solo unitarias son rápidas, pero no prueban HTTP ni accesibilidad real. Solo E2E detecta integración, pero dificulta aislar reglas y carreras.
- **Decisión:** Vitest con Testing Library para estados y reglas; pruebas HTTP para idempotencia y validación del servidor; Playwright con axe para flujos de escritorio y móvil. Chromium y Firefox instalables; Chrome y Edge reales cuando están disponibles.
- **Por qué:** Cada riesgo tiene una comprobación barata y otra de integración cuando hace falta.
- **Consecuencias y trade-offs:** La batería completa tarda varios minutos. No se graban trazas ni videos; las capturas explícitas solo usan fixtures y pantallas sin clave. Se desactiva el paralelismo de navegadores para no distorsionar rendimiento.
- **Dónde se ve:** vitest.config.ts, playwright.config.ts, src/**/*.test.*, mock/api.test.ts, tests/portal.spec.ts.

### D-14 Medir sin afirmar más de lo observado
- **Tema:** rendimiento
- **Contexto:** INP p75 es una distribución de visitas reales, no el percentil de las duraciones de eventos de una sola prueba.
- **Alternativas consideradas:** Usar solo Lighthouse o promediar eventos da una señal parcial. Web Vitals calcula INP con el algoritmo oficial; Playwright permite repetir interacciones y observar DOM y memoria.
- **Decisión:** Medir una visita con CPU emulada x4, latencia del contrato, INP de web-vitals, tiempo desde solicitud hasta pintado, nodos y heap. Recorrer ocho páginas y buscar; aparte, comprobar los 50.000 ids recorriendo los 1.000 cursores en la API.
- **Por qué:** Combinar volumen completo con trabajo acotado en el cliente y evidencia que se pueda repetir.
- **Consecuencias y trade-offs:** La emulación no reproduce un portátil de 4 GB. El evento ce:inp solo contiene un número, no datos de negocio, y no se envía a ningún tercero. El p75 de usuarios queda como validación de despliegue, no como resultado inventado de esta prueba.
- **Dónde se ve:** src/main.tsx, tests/portal.spec.ts, mock/api.test.ts.

### D-15 Formato e historia de cambios
- **Tema:** proceso
- **Contexto:** La historia y la facilidad para recorrer el código forman parte de la evaluación.
- **Alternativas consideradas:** Un único commit final ahorra pasos, pero oculta las unidades de trabajo. Formato manual produce diferencias accidentales entre archivos.
- **Decisión:** Commits por base, simulación, consulta, transferencia, verificación y documentación. Prettier para un formato reproducible, sin reformatear el enunciado.
- **Por qué:** Facilitar revisión y permitir defender cada parte por separado.
- **Consecuencias y trade-offs:** La historia conserva trabajo real; no se alteran fechas ni se inventan hitos. Se incluyen lockfile y comandos de formato.
- **Dónde se ve:** git log, package.json, .prettierrc.json.

### D-16 Firefox ESR no se da por probado con Firefox actual
- **Tema:** pruebas
- **Contexto:** La restricción nombra Firefox 128 ESR; el Firefox distribuido por Playwright aquí es 162.
- **Alternativas consideradas:** Confiar solo en el target de compilación comprueba sintaxis, no comportamiento. Reemplazar el navegador instalado interferiría con el equipo. Selenium Manager permite descargar una versión exacta y usar un perfil temporal.
- **Decisión:** Prueba adicional con Firefox 128.4.0 ESR real, sin reemplazar la instalación habitual, incluida en npm test.
- **Por qué:** Verificar la versión mencionada en el incidente y no confundir compatibilidad supuesta con ejecutada.
- **Consecuencias y trade-offs:** La primera ejecución requiere internet para descargar navegador y driver. Es una versión antigua que se usa solo en la prueba aislada, nunca para ingresar a servicios reales. Selenium añade dependencias únicamente de desarrollo.
- **Dónde se ve:** tests/firefox-esr.test.mjs, package.json.

## Lo que dejé fuera y por qué

Pendiente de cerrar con el resultado real de la ejecución.

## Si tuviera más tiempo

Pendiente de cerrar tras verificar la entrega.