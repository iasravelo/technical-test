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

## Lo que dejé fuera y por qué

Pendiente de cerrar con el resultado real de la ejecución.

## Si tuviera más tiempo

Pendiente de cerrar tras verificar la entrega.