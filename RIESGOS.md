# Riesgos técnicos

La entrega es un cliente con una simulación local, no un sistema bancario listo para producción. Esta lista distingue mitigaciones ya implementadas de tareas que necesitan al equipo del canal o a la API.

| Prioridad | Riesgo y efecto | Mitigación actual | Pendiente / responsable |
|---|---|---|---|
| Alta | Recarga forzada, cierre o sesión vencida durante un POST incierto: se pierde el UUID que vive en memoria. Crear otra transferencia podría duplicar la intención del usuario. | Mismo UUID y cuerpo en cada reintento; bloqueo de navegación interna y aviso de salida mientras el resultado es incierto. No se persiste ningún dato del formulario. | El equipo de API y operaciones debe ofrecer conciliación o consulta segura de estado, con idempotencia durable. El contrato actual no permite resolver esto después de perder la memoria del cliente. |
| Alta | La simulación se confunde con una pasarela real. | Código de simulación separado en `mock/`, cookies de atributos correctos y cliente con rutas relativas. El bundle no incluye fixtures ni middleware. | Plataforma: retirar el plugin y desplegar detrás de la pasarela real con HTTPS, CSP y no-store. Nunca publicar el servidor de demostración. |
| Alta | Validación o autorización solo en frontend. Un usuario puede modificar cualquier control. | La simulación vuelve a validar esquema, moneda, fondos, sesión, XSRF y uso del token; pruebas HTTP envían solicitudes fuera del formulario. | API real: autorización por empresa/cuenta, límites, antifraude, validación de titular y auditoría. La UI no es una barrera de autorización. |
| Alta | La clave dinámica real pudo generarse antes de comenzar la captura. | Campo enmascarado, 60 s desde captura completa, limpieza y uso único simulado. Nunca aparece en el resumen. | Seguridad: verificar vigencia real y pertenencia con Cordillera Token. El temporizador del cliente no puede certificarla. |
| Media | Una pestaña inactiva tiene timers suspendidos o otra pestaña renueva la sesión. | Deadline absoluto, comprobación al volver a estar visible, aviso con 60 s y tratamiento global de 401. Sin keep-alive automático. | Canal: acordar coordinación entre pestañas si se necesita. La versión actual puede cerrar conservadoramente una pestaña aunque otra haya renovado la sesión. |
| Media | La política de sesión del banco difiere de localhost. | HTTP real, CE_SESION HttpOnly/Secure/Strict, CE_XSRF separado y pruebas en navegadores. | Plataforma: probar HTTPS y políticas corporativas. La excepción Secure de localhost no sustituye TLS. |
| Media | El INP del equipo de desarrollo no representa equipos de 4 GB ni usuarios reales. | DOM acotado, búsqueda remota, prueba con CPU x4 y Web Vitals; se registran resultados y condiciones. | Calidad: medir en un portátil de referencia de 4 GB y luego INP p75 de visitas reales, sin datos bancarios en telemetría. |
| Media | CSP incompleta o dependencias vulnerables introducen XSS o exposición de datos. | Sin HTML arbitrario, sin scripts inline, fuentes locales, validación de JSON y auditoría npm. Preview usa estilos externos. | Seguridad: actualizar dependencias y probar CSP de la infraestructura final. `npm audit` no detecta toda vulnerabilidad. |
| Media | axe no detecta todos los problemas de WCAG 2.2 AA. | Labels, ayudas y errores asociados; foco en cambios de etapa; tabla semántica; contraste, teclado y axe en múltiples estados. | Accesibilidad: recorrido con NVDA y usuarios, zoom 200/400 %, alto contraste y revisión de foco no oculto en tamaños extremos. No se declara una certificación completa por tener cero alertas automáticas. |
| Media | Un cambio en el contrato rompe silenciosamente una pantalla. | Esquemas de respuesta y errores controlados, contratos y validación de dominio compartidos con la simulación. | API: pruebas de contrato contra el servicio real y versionado coordinado. La simulación no sustituye al servicio. |
| Media | El saldo cambia entre consulta y confirmación. | Comparación exacta en revisión y servidor; explicación de 422 y actualización de cuentas. | API: transacción atómica y saldo autoritativo. La disponibilidad mostrada no reserva fondos. |
| Media | La memoria del mock crece si se usa como servidor multiusuario. | Fixtures únicos por proceso, sesiones que vencen y limpieza al crear nuevas sesiones; no se ejecuta en el navegador. | No usarlo como backend. Idempotencia y claves usadas duran la sesión y se pierden al reiniciar. |
| Baja | Fechas o dinero dependen de la configuración regional del equipo. | Importes en centavos BigInt; formatos explícitos y hora America/Bogota. | Validar nuevos tipos de moneda antes de extender. La fecha del input nativo se presenta según el navegador, pero su valor enviado es AAAA-MM-DD. |
| Baja | Los saldos sintéticos se interpretan como un libro contable reconciliado. | Ejemplos preservados; generación reproducible y distinción entre saldo disponible y saldo histórico. | Los fixtures son una carga de prueba, no una conciliación real. No usarlos para demostrar contabilidad ni límites de sobregiro. |
| Baja | Instalación de pruebas depende de descargas y puertos disponibles. | Lockfile; Chromium/Firefox instalables; ESR aislado con Selenium Manager; puertos de prueba fijos con fallo explícito. | Mantener cachés en CI y liberar 4174/4175. Los navegadores corporativos pueden necesitar instalación previa. |

## Límites de la protección de datos

El cliente no escribe sesión, formulario ni clave en localStorage, sessionStorage, IndexedDB o consola. El formulario vive en memoria mientras está activo. Tras un comprobante se conserva únicamente el identificador y el estado; al salir de la pantalla se descarta su estado local.

Eso no impide que el propio usuario capture la pantalla, que una extensión maliciosa lea el DOM o que un equipo comprometido inspeccione memoria. Tampoco se puede limpiar de forma fiable la memoria física desde JavaScript. La mitigación del cliente es minimizar el tiempo de retención, no prometer borrado criptográfico.

No hay videos ni trazas de Playwright. Las capturas explícitas usan fixtures y pantallas vacías de clave. Los reportes de pruebas se ignoran en Git. Las pruebas no deben ejecutarse con datos reales.

## Criterios antes de producción

1. Sustituir la simulación y verificar cookies, CSP, CORS, XSRF y expiración con la pasarela real.
2. Acordar la recuperación de operaciones inciertas con el equipo de API y soporte.
3. Revisar accesibilidad manual y medir rendimiento en el equipo objetivo.
4. Confirmar reglas no especificadas: longitud de descripción, tratamiento de centavos COP y validación adicional de NIT.
5. Ejecutar la batería con datos de prueba autorizados y revisar que ningún reporte o log capture información sensible.