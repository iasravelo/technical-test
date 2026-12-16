# Incidente de movimientos ajenos en el portal 3.8

## Conclusión

La evidencia apunta al cliente, no al CDN. La cadena de paginación de la cuenta de recaudo siguió activa después de cambiar a ahorros. Sus respuestas se añadieron a la lista que ya mostraba el encabezado de la nueva cuenta. Al mismo tiempo, la descarga automática y la acumulación de filas hicieron crecer el trabajo del navegador hasta volverlo prácticamente inutilizable.

Son dos problemas relacionados, pero distintos: **aislamiento incorrecto del estado de la consulta** y **trabajo sin límite en red, memoria y DOM**. Virtualizar por sí solo habría reducido nodos, pero no habría evitado mostrar movimientos de otra cuenta.

## Hipótesis y evidencia

Los números de línea de esta sección corresponden al registro incluido en el enunciado, no a este archivo.

| Hipótesis | Evidencia | Conclusión |
|---|---|---|
| El CDN mezcla cuentas. | 03-04 muestran la cuenta correcta y `x-cache=MISS`, con `no-store`. La línea 24 confirma cero aciertos de caché en 24 horas. | Descartada para este incidente. La afirmación de soporte en 23 es una hipótesis, no una prueba. |
| La API devuelve movimientos de otra cuenta en la respuesta de ahorros. | 13 pide ahorros; 15 devuelve ahorros con 37 filas; 16 muestra correctamente esas 37 filas. La respuesta de 17 pertenece a una solicitud de recaudo, no a la solicitud de ahorros. | No está respaldada por el registro. No prueba que la API nunca falle, pero sí que esta secuencia se explica sin atribuirle mezcla de cuentas. |
| Una respuesta anterior se incorpora a la consulta nueva. | Cambio en 12, solicitud nueva en 13, solicitud vieja adicional en 14. La respuesta vieja de 17 termina en 18 como 237 filas bajo ahorros: exactamente 37 + 200. En 19-21 vuelve a ocurrir: 437 filas. | Confirmada por la secuencia y las cantidades. Falta cancelación efectiva y/o comprobación de identidad antes de actualizar la vista. |
| Solo quedó una solicitud vieja en vuelo. | Después del cambio siguen 19 y 25; la línea 34 todavía pide cursor c130 de recaudo. En 33 hay actualización de un componente desmontado. | Insuficiente. También quedó vivo el proceso que encadena páginas o sus callbacks. |
| La lentitud se debe únicamente a la primera respuesta del servidor. | La primera tarda 1967 ms en 04; las siguientes tardan 316 y 322 ms en 07 y 10. En cambio, el render pasa de 161 a 244 ms en 08 y 11; llega a 2140 ms en 29. | Descartada como explicación principal. La latencia inicial es compatible con el contrato; el costo creciente aparece en el cliente. |
| Se acumulan datos y nodos sin límite. | 05, 08 y 11 muestran 200, 400 y 600 filas. En 29 hay 9837. En 30 se registran 612 MB y 118402 nodos; en 35, 1,38 GB y 301877 nodos. Tras recargar, 38 baja a 74 MB y 1210 nodos. | Fuertemente respaldada. Hay retención y crecimiento no acotado; sin heap snapshot no afirmo qué objeto concreto produce una fuga de memoria. |
| La búsqueda bloquea el hilo principal. | 31 y 32 ejecutan filtros locales de 1890 y 1920 ms por cambios consecutivos del texto. | Confirmada. Se vuelve a recorrer una colección cada vez más grande durante la escritura. |
| Los reintentos empeoran la presión sobre el servicio. | 26 devuelve 503 con Retry-After=2; 27 reintenta solo 7 ms después. | Confirmada. Ignora el plazo pedido por el banco. No explica la mezcla por sí sola, pero añade carga. |

## Cadena causal

1. Se abre recaudo y la aplicación empieza a traer páginas sucesivas sin acción del usuario.
2. Cada respuesta se agrega a la colección renderizada. El trabajo por actualización aumenta.
3. El usuario cambia a ahorros. Se reinicia la lista, pero no se invalida la cadena anterior.
4. La respuesta correcta de ahorros deja 37 filas; una respuesta de recaudo suma 200 sobre ese estado nuevo.
5. La cadena antigua continúa. El encabezado y el contenido ya no describen la misma consulta.
6. Render y búsqueda local compiten por el hilo principal. El usuario termina recargando.

La correlación de 39-40 encaja con esta explicación: una cuenta grande mantiene más tiempo la cadena activa y aumenta la probabilidad de que coincida con una interacción. No demuestra por sí sola la causa; la prueba decisiva está en 12-21. Que una cuenta pequeña no produzca tickets no convierte el código anterior en correcto.

## Prevención en esta entrega

| Problema | Medida implementada | Prueba o evidencia |
|---|---|---|
| Respuesta de otra consulta | Identidad formada por cuenta, fechas, texto, cursor y revisión; guardia de efecto activo y comprobación de `data.cuenta`. | `Movements.test.tsx`: la promesa anterior resuelve después de cambiar de cuenta y se ignora, incluso sin respetar abort. |
| Proceso viejo activo | AbortController al cambiar consulta o desmontar; la espera entre reintentos también es cancelable. | `api.test.ts` del cliente y prueba E2E de cambio durante la consulta lenta. |
| Descarga ilimitada | Una página de 50 por acción. No hay precarga ni bucle automático en el navegador. | E2E comprueba una sola solicitud inicial; la API se recorre aparte por sus 1000 páginas. |
| DOM y memoria crecientes | Se reemplaza la página; solo se conserva un historial de cursores, no las filas anteriores. | Prueba de rendimiento compara nodos antes y después de ocho avances y una búsqueda. |
| Filtro local costoso | Debounce de 300 ms, mínimo tres caracteres y filtro en la API. | Prueba de escritura rápida comprueba una sola consulta final. |
| Reintento agresivo | GET: máximo dos reintentos, con Retry-After y jitter. POST: reintento explícito con el mismo UUID y cuerpo. | Pruebas de reloj del cliente, 503 real y comprobante incompleto. |

La última página se identifica con `siguienteCursor=null`. Los cursores de la simulación están vinculados a cuenta, rango, texto y límite; reutilizarlos con otro filtro devuelve 400.

## Qué observaría al desplegar

- INP p75 por versión de navegador y clase de dispositivo, primera página visible y tareas largas.
- Número de solicitudes por acción y de filas/nodos mantenidos, con métricas agregadas sin cuenta, referencia, documento ni descripción.
- Respuestas descartadas por identidad y cancelaciones, sin registrar el cuerpo ni claves.
- Reintentos 503 y respeto del plazo, junto con errores por código HTTP.

La medición local y sus límites están en `DECISIONES.md`. No agregué un endpoint de telemetría ni envié información a terceros. El evento local `ce:inp` contiene únicamente una duración numérica.