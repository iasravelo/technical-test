# Prueba técnica — Desarrollador de Software (front-end) — DS-FE-20261119-65t7

## 1. Antes de empezar

- Tienes 120 minutos desde que abres este documento. Registra en DECISIONES.md la hora de inicio, la hora en que terminaste la Parte 1 y la hora de fin.
- Lee todo el enunciado antes de empezar. Las tres partes son obligatorias.
- Tiempo sugerido: Parte 1 30 min · Parte 2 25 min · Parte 3 20 min · DECISIONES.md 12 min.
- Si el tiempo no alcanza, trabaja en este orden: Parte 1, Parte 2, Parte 3. Entrega lo que tengas y explica en DECISIONES.md qué faltó y cómo lo resolverías.
- No se espera: back-end real; diseño visual propio de alta fidelidad; despliegue en la nube; integración con proveedores reales de autenticación; más endpoints, pantallas o entidades de los indicados.
- Si algo es ambiguo, no preguntes: decide, documenta el supuesto en DECISIONES.md y sigue.
- Se valora la solución más adecuada para el contexto descrito: rendimiento, seguridad, mantenibilidad y buenas prácticas. Que funcione no basta.

## 2. Contexto de negocio

Banco Cordillera atiende a 4.200 empresas medianas a través de su portal web Cordillera Empresas. Los tesoreros lo usan a diario para consultar movimientos y transferir a terceros en otros bancos. El banco va a reemplazar el cliente web actual (versión 3.8) por uno nuevo. La API ya está definida y no cambia; la sesión del usuario la gestiona la pasarela de seguridad del banco, que está delante del portal y de la API, en el mismo dominio. Varias empresas cliente, como las comercializadoras de café con recaudo diario por PSE, reciben más de 50.000 movimientos al mes en una sola cuenta, y trabajan en los equipos de oficina de la sección 6. La gerente del canal empresarial pide que el nuevo cliente sea rápido en esos equipos, que cumpla la política de seguridad del banco y que no repita el incidente que hoy tiene la versión 3.8, descrito en la sección 4.1.

## 3. Objetivo

Construir la primera versión del nuevo cliente web con dos pantallas, Movimientos de cuenta y Transferencia a terceros, contra una API simulada que respete el contrato de la sección 4.2, y dejar al equipo del canal la documentación necesaria para que siga creciendo sin depender de ti.

## 4. Datos iniciales y glosario

Estos son los únicos insumos de la prueba. No necesitas buscar información externa.

### 4.1 Datos de ejemplo

Usuario de la sesión simulada: Laura Marcela Ospina, tesorera de Cafés de la Cordillera S.A.S. (NIT 900.451.778-3).

Cuentas del usuario (respuesta de GET /api/v1/cuentas):

| numero | tipo | moneda | saldoDisponible | movimientos en noviembre de 2026 |
|---|---|---|---|---|
| 0012-4587-21 | CORRIENTE | COP | "184532900.50" | 50000 (cuenta de recaudo) |
| 0012-4587-38 | AHORROS | COP | "23450000.00" | 37 |
| 0012-9001-05 | COMPENSACION | USD | "48210.75" | 12 |
| 0012-4587-46 | AHORROS | COP | "0.00" | 0 |

Movimientos de ejemplo (el orden de la API es del más reciente al más antiguo):

| id | cuenta | fecha | descripcion | referencia | valor | saldo |
|---|---|---|---|---|---|---|
| 7700412 | 0012-4587-21 | 2026-11-18T16:42:10-05:00 | RECAUDO PSE | 4471029 | "385000.00" | "184532900.50" |
| 7700398 | 0012-4587-21 | 2026-11-18T16:40:55-05:00 | PAGO NOMINA QUINCENA | NOM-2211 | "-41250000.00" | "184147900.50" |
| 7700391 | 0012-4587-21 | 2026-11-18T16:38:02-05:00 | COMISION TRANSFERENCIA ACH | ACH-99812 | "-7854.30" | "225397900.50" |
| 6100077 | 0012-9001-05 | 2026-11-17T10:05:00-05:00 | GIRO EXPORTACION CAFE | EXP-0457 | "12500.00" | "48210.75" |
| 6100071 | 0012-9001-05 | 2026-11-14T09:12:33-05:00 | COMISION BANCO CORRESPONSAL | SWF-1182 | "-1520.40" | "35710.75" |

Regla para generar los 50.000 movimientos de la cuenta 0012-4587-21 en tu simulación: fechas repartidas entre el 1 y el 30 de noviembre de 2026; 85 % RECAUDO PSE con referencia numérica de 7 dígitos y valor entre "20000.00" y "2500000.00"; el resto con las descripciones de la tabla y valores negativos. Ids únicos y descendentes con la fecha.

Bancos destino (código y nombre): 1007 Bancolombia; 1051 Davivienda; 1001 Banco de Bogotá; 1013 BBVA Colombia; 1023 Banco de Occidente; 1052 AV Villas; 1040 Banco Agrario; 1507 Nequi.

Registro del incidente de la versión 3.8 (extraído del monitoreo de usuarios reales, de la consola y de la mesa de soporte; un solo usuario, 12 de noviembre de 2026):

```text
01 [RUM] 09:14:01.902 sesion=ux-7731 portal=3.8.0 navegador=Firefox 128.4 ESR memoria-equipo=4GB
02 [UI] 09:14:02.415 selector-cuenta cambio a=0012-4587-21
03 [NET] 09:14:02.421 req#481 GET /api/v1/cuentas/0012-4587-21/movimientos?desde=2026-11-01&hasta=2026-11-30&limite=200
04 [NET] 09:14:04.388 req#481 200 1967ms x-cache=MISS cache-control=no-store cuenta=0012-4587-21 filas=200 siguienteCursor=c2
05 [UI] 09:14:04.402 lista-movimientos render filas=200 encabezado=0012-4587-21
06 [NET] 09:14:04.405 req#482 GET /api/v1/cuentas/0012-4587-21/movimientos?...&cursor=c2&limite=200
07 [NET] 09:14:04.721 req#482 200 316ms x-cache=MISS cuenta=0012-4587-21 filas=200 siguienteCursor=c3
08 [UI] 09:14:04.889 lista-movimientos render filas=400 encabezado=0012-4587-21 tarea-larga=161ms
09 [NET] 09:14:04.892 req#483 GET /api/v1/cuentas/0012-4587-21/movimientos?...&cursor=c3&limite=200
10 [NET] 09:14:05.214 req#483 200 322ms x-cache=MISS cuenta=0012-4587-21 filas=200 siguienteCursor=c4
11 [UI] 09:14:05.458 lista-movimientos render filas=600 encabezado=0012-4587-21 tarea-larga=244ms
12 [UI] 09:14:05.630 selector-cuenta cambio a=0012-4587-38
13 [NET] 09:14:05.633 req#484 GET /api/v1/cuentas/0012-4587-38/movimientos?desde=2026-11-01&hasta=2026-11-30&limite=200
14 [NET] 09:14:05.640 req#485 GET /api/v1/cuentas/0012-4587-21/movimientos?...&cursor=c4&limite=200
15 [NET] 09:14:05.842 req#484 200 209ms x-cache=MISS cuenta=0012-4587-38 filas=37 siguienteCursor=null
16 [UI] 09:14:05.850 lista-movimientos reinicio; render filas=37 encabezado=0012-4587-38
17 [NET] 09:14:05.981 req#485 200 341ms x-cache=MISS cuenta=0012-4587-21 filas=200 siguienteCursor=c5
18 [UI] 09:14:06.233 lista-movimientos render filas=237 encabezado=0012-4587-38 tarea-larga=252ms
19 [NET] 09:14:06.236 req#486 GET /api/v1/cuentas/0012-4587-21/movimientos?...&cursor=c5&limite=200
20 [NET] 09:14:06.570 req#486 200 334ms x-cache=MISS cuenta=0012-4587-21 filas=200 siguienteCursor=c6
21 [UI] 09:14:06.947 lista-movimientos render filas=437 encabezado=0012-4587-38 tarea-larga=377ms
22 [SOPORTE] 09:15:10 ticket 88213: "en la cuenta de ahorros me aparecen recaudos PSE que no son de esa cuenta"
23 [SOPORTE] 09:16:44 hipótesis de la mesa de soporte: la caché del CDN mezcla respuestas de distintas cuentas
24 [CDN] 09:16:50 consulta: 0 aciertos de caché para /api/v1/* en las últimas 24 h; regla vigente cache-control=no-store
25 [NET] 09:17:30.402 req#530 GET /api/v1/cuentas/0012-4587-21/movimientos?...&cursor=c48&limite=200 (encabezado=0012-4587-38)
26 [NET] 09:17:30.905 req#530 503 Retry-After=2
27 [NET] 09:17:30.912 req#531 reintento inmediato cursor=c48
28 [NET] 09:17:31.240 req#531 200 328ms cuenta=0012-4587-21 filas=200 siguienteCursor=c49
29 [UI] 09:17:33.380 lista-movimientos render filas=9837 encabezado=0012-4587-38 tarea-larga=2140ms
30 [RUM] 09:17:33.900 heap=612MB nodos-DOM=118402 INP=2310ms
31 [UI] 09:18:02.114 busqueda texto="nomi" filtro-en-cliente filas=9837 tarea-larga=1890ms
32 [UI] 09:18:02.301 busqueda texto="nomin" filtro-en-cliente filas=9837 tarea-larga=1920ms
33 [CONSOLA] 09:19:40.022 Warning: actualización de estado en componente desmontado (lista-movimientos, cuenta=0012-4587-21)
34 [NET] 09:21:05.118 req#612 GET /api/v1/cuentas/0012-4587-21/movimientos?...&cursor=c130&limite=200
35 [RUM] 09:21:06.004 heap=1.38GB nodos-DOM=301877 INP=4870ms
36 [CONSOLA] 09:22:41.550 Firefox: una página web está ralentizando el navegador
37 [UI] 09:22:55.010 el usuario recarga la página
38 [RUM] 09:22:58.770 heap=74MB nodos-DOM=1210
39 [RUM] agregado 7 días: 92 % de los tickets de movimientos ajenos son de usuarios con una cuenta de más de 20.000 movimientos al mes
40 [RUM] agregado 7 días: usuarios con cuentas de menos de 500 movimientos al mes: 0 tickets; INP p75=140ms
```

### 4.2 Contrato de API o sistema bajo prueba

Base: /api/v1, en el mismo origen que el portal (detrás de la pasarela de seguridad). Todas las respuestas son JSON en UTF-8. Los valores monetarios viajan como texto decimal con dos decimales y signo (negativo = débito).

Sesión. La pasarela autentica al usuario antes de cargar el portal y mantiene la sesión en la cookie CE_SESION (HttpOnly, Secure, SameSite=Strict), que el navegador envía solo. La pasarela también fija la cookie CE_XSRF, legible desde JavaScript; su valor debe ir en el encabezado X-CE-XSRF en toda petición POST. Cada respuesta trae el encabezado X-CE-Inactividad-Restante (segundos que faltan para que expire la sesión; cualquier petición a la API la renueva). Al expirar, todo endpoint responde 401 {"codigo":"SESION_EXPIRADA"} y el usuario debe volver a /ingreso, la página de la pasarela.

1) GET /api/v1/cuentas
200: [{"numero":"0012-4587-21","tipo":"CORRIENTE","moneda":"COP","saldoDisponible":"184532900.50"}]

2) GET /api/v1/cuentas/{numero}/movimientos?desde=AAAA-MM-DD&hasta=AAAA-MM-DD&texto=&cursor=&limite=
- limite: por defecto 50, máximo 200. cursor: el siguienteCursor de la respuesta anterior; no se puede saltar a una página arbitraria.
- texto: filtra por descripción o referencia; mínimo 3 caracteres.
- 200: {"cuenta":"0012-4587-21","total":50000,"siguienteCursor":"c2","movimientos":[{"id":7700412,"fecha":"2026-11-18T16:42:10-05:00","descripcion":"RECAUDO PSE","referencia":"4471029","valor":"385000.00","saldo":"184532900.50"}]}
- siguienteCursor es null en la última página.
- Latencia observada: 150 a 400 ms; en la primera página sin texto de una cuenta de recaudo, 1,5 a 2,5 s.
- Errores: 400 {"codigo":"PARAMETRO_INVALIDO","campo":"..."}; 401; 404 {"codigo":"CUENTA_NO_ENCONTRADA"}; 503 intermitente con encabezado Retry-After (segundos).

3) POST /api/v1/transferencias
- Encabezados: X-CE-XSRF (obligatorio) e Idempotency-Key (UUID único por intento de transferencia; si se repite, la API devuelve el resultado del primer intento sin transferir de nuevo).
- Cuerpo: {"cuentaOrigen":"0012-4587-38","bancoDestino":"1007","tipoCuentaDestino":"AHORROS","numeroCuentaDestino":"30012345678","tipoDocumentoTitular":"NIT","numeroDocumentoTitular":"8001234567","valor":"1250000.00","descripcion":"Pago factura 2231","claveDinamica":"482913"}
- 201: {"comprobante":"TRF-20261119-000731","estado":"EN_PROCESO"}
- 400: {"errores":[{"campo":"numeroCuentaDestino","mensaje":"..."}]}; 401; 403 {"codigo":"XSRF_INVALIDO"}; 409 {"codigo":"CLAVE_DINAMICA_USADA"}; 422 {"codigo":"FONDOS_INSUFICIENTES"}; 503 con Retry-After.

### 4.3 Glosario del dominio

- Movimiento: débito (valor negativo) o crédito (valor positivo) registrado en una cuenta, con el saldo resultante.
- Saldo disponible: dinero que la empresa puede usar en este momento.
- Cuenta de recaudo: cuenta que recibe los pagos de los clientes de la empresa; concentra la mayor parte de los movimientos.
- Transferencia a terceros: envío de dinero a una cuenta de otra persona o empresa en otro banco por ACH Colombia, que opera solo en pesos colombianos.
- Clave dinámica: código de 6 dígitos que genera la aplicación Cordillera Token; vale 60 segundos y sirve para una sola operación.
- Documento del titular: CC (cédula, 6 a 10 dígitos) o NIT (9 dígitos más dígito de verificación). Número de cuenta destino: 6 a 17 dígitos.
- Límites por transferencia: mínimo $ 1.000 y máximo $ 50.000.000.
- Formato de valores del banco: COP sin decimales, con punto de miles y prefijo $ ($ 1.250.000); USD con dos decimales, coma decimal y prefijo US$ (US$ 1.520,40). Un débito se distingue de un crédito por el signo, no solo por el color.
- Fechas y horas: siempre en hora de Colombia (UTC-5).


## 5. Lo que debes resolver

### 5.1 Parte 1: Aplicación y flujo de datos (30 min)

Construir desde cero la aplicación cliente, simular la API a partir del contrato de 3 endpoints y la pantalla de consulta con sus estados de carga, vacío y error, con pruebas de componentes.

La pantalla Movimientos de cuenta tiene un selector con las cuentas del usuario, muestra el saldo disponible de la cuenta seleccionada y lista sus movimientos del periodo en curso con fecha, descripción, referencia, valor y saldo. Permite filtrar por rango de fechas y por texto. Simula la API con los datos de 4.1 y los errores del contrato.

Entregables de esta parte: código de la aplicación, API simulada, pruebas de componentes, README.md.

### 5.2 Parte 2: Formulario seguro y accesible (25 min)

Construir el formulario descrito, con datos sensibles, validación, manejo de la sesión, accesibilidad WCAG 2.2 AA y funcionamiento en Google Chrome, Microsoft Edge y Mozilla Firefox.

La pantalla Transferencia a terceros pide la cuenta origen, el banco destino, el tipo y número de la cuenta destino, el tipo y número de documento del titular, el valor, una descripción y la clave dinámica, y muestra un resumen para confirmar antes de enviar. Al terminar muestra el comprobante. Cada error del contrato se explica al tesorero de forma comprensible.

Entregables de esta parte: código del formulario, pruebas del formulario.

### 5.3 Parte 3: Rendimiento, incidente y extensión (20 min)

Mostrar los 50000 registros descritos sin degradar la experiencia, controlar las búsquedas concurrentes, analizar el incidente descrito, registrar los riesgos técnicos y dejar una guía para que un desarrollador junior agregue una pantalla.

La lista de movimientos debe funcionar con la cuenta 0012-4587-21 completa y con búsquedas escritas rápido o cambios de cuenta mientras hay peticiones en curso. En INCIDENTE.md analiza el registro de la versión 3.8 de la sección 4.1: hipótesis consideradas y descartadas con las líneas que lo prueban, causa raíz y cómo tu solución lo previene. En RIESGOS.md registra los riesgos técnicos de tu solución con su mitigación. GUIA-EXTENSION.md debe permitir a un desarrollador que acaba de llegar al equipo agregar una tercera pantalla, Comprobantes de transferencias, sin tu ayuda.

Entregables de esta parte: INCIDENTE.md, RIESGOS.md, GUIA-EXTENSION.md.


## 6. Requisitos no funcionales y restricciones

Framework: Angular, React o Vue, con TypeScript o JavaScript. Navegadores: Chrome, Edge y Firefox vigentes, incluido Firefox 128 ESR. Accesibilidad: WCAG 2.2 nivel AA. Equipos de los tesoreros: portátiles de oficina con 4 GB de RAM y procesador de gama baja. Rendimiento: la primera página de movimientos visible en máximo 3 s con la latencia del contrato; INP p75 de máximo 200 ms al desplazarse, escribir en la búsqueda o cambiar de cuenta. Política de seguridad del banco: ningún dato de sesión, credencial, clave dinámica ni dato del formulario se guarda en localStorage, sessionStorage o IndexedDB ni se escribe en la consola; la política de seguridad de contenido no permite scripts en línea. La sesión expira tras 5 minutos de inactividad y el usuario debe ser avisado antes y poder extenderla.

## 7. Verificación y calidad

Tu entrega debe incluir pruebas automatizadas que se ejecuten con un solo comando documentado en el README, y al menos una verificación no funcional: una revisión automática de accesibilidad y una medición de rendimiento de la vista con más registros. Indica en DECISIONES.md qué probaste, qué no y por qué.

## 8. Registro de decisiones

DECISIONES.md es obligatorio y se evalúa tanto como la solución. Registra cada decisión que tomes, no solo las grandes: tecnología, arquitectura, patrones, diseño, datos, seguridad, rendimiento, pruebas y lo que decidiste no hacer. Para cada una explica qué alternativas consideraste y por qué elegiste la tuya en este contexto. En la sustentación tendrás que defender cada decisión registrada.

```markdown
# Registro de decisiones — DS-FE-20261119-65t7
Inicio: <hora> · Fin de la Parte 1: <hora> · Fin: <hora>

## Supuestos
| # | Supuesto | Por qué lo asumí | Qué cambiaría si es falso |
|---|---|---|---|

## Decisiones
### D-01 <Título corto>
- **Tema:** stack | arquitectura | patrón | diseño | datos | seguridad | rendimiento | pruebas | operación | proceso | otro
- **Contexto:** qué problema o restricción obliga a decidir.
- **Alternativas consideradas:** al menos dos, con pros y contras en este contexto.
- **Decisión:** qué elegí.
- **Por qué:** la razón determinante, con datos del enunciado si aplica.
- **Consecuencias y trade-offs:** qué gano, qué sacrifico, qué deuda acepto.
- **Dónde se ve:** archivo, componente, commit o artefacto.

(Una entrada por cada decisión: no solo las grandes. Incluye lo que decidiste no hacer.)

## Lo que dejé fuera y por qué

## Si tuviera más tiempo
```

## 9. Uso de IA

Puedes usar asistentes de IA durante la prueba. No necesitas entregar tus conversaciones con la IA.
Ten presente que la evaluación no termina con la entrega. En una sustentación de 30 minutos, sin asistencia de IA, tendrás que:
- explicar tu solución de memoria y recorrerla sin ayuda;
- defender cada decisión de DECISIONES.md y las alternativas que descartaste;
- adaptar tu solución en vivo a un cambio que se te planteará;
- responder por cualquier parte de lo que entregaste.

Lo que no puedas explicar o defender en la sustentación no cuenta como evidencia, aunque esté en la entrega. Usa la IA como apoyo, pero toma tú cada decisión y asegúrate de entender todo lo que entregas.

## 10. Criterio de completitud

Tu prueba está completa cuando se cumple todo lo siguiente:
- Parte 1: La pantalla de consulta funciona contra la API simulada en sus tres estados y las pruebas de componentes pasan con un solo comando.
- Parte 2: El formulario valida, protege los datos sensibles y la sesión, y pasa la revisión automática de accesibilidad.
- Parte 3: La vista maneja el volumen sin bloquear la interfaz, INCIDENTE.md tiene causa raíz con evidencia y GUIA-EXTENSION.md permite agregar una pantalla sin ayuda.
- DECISIONES.md registra cada decisión con sus alternativas y las tres horas.

Una parte incompleta se evalúa por lo que muestra; lo que no alcanzaste a hacer se explorará en la sustentación.

## 11. Entrega

Entrega un repositorio Git con commits pequeños y descriptivos (la historia de commits se revisa) y un README con los comandos para instalar, ejecutar y probar.

Archivos obligatorios:
- `README.md`
- `DECISIONES.md`
- `INCIDENTE.md`
- `RIESGOS.md`
- `GUIA-EXTENSION.md`
