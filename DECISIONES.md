# Registro de decisiones - DS-FE-20261119-65t7

Inicio: 2026-12-16 06:35:20 -05:00 · Fin de la Parte 1: pendiente · Fin: pendiente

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

## Lo que dejé fuera y por qué

Pendiente de cerrar con el resultado real de la ejecución.

## Si tuviera más tiempo

Pendiente de cerrar tras verificar la entrega.