# Cordillera Empresas

Cliente React y TypeScript para la prueba DS-FE-20261119-65t7. API y pasarela simuladas en el mismo origen; no se conecta a un banco real.

## Requisitos y ejecución

Node.js 22.12 o superior y npm. Ejecutar desde esta carpeta:

```sh
npm ci
npx playwright install chromium firefox
npm run dev
```

Abrir la dirección localhost que imprime Vite. Usar **localhost**, no una IP: las cookies de la simulación llevan Secure y los navegadores permiten probarlas en localhost. No ingresar datos reales.

```sh
npm test
```

Este es el comando de verificación completa: pruebas unitarias y de componentes, compilación y pruebas de navegador con accesibilidad y medición de rendimiento. Las pruebas de navegador se agregan al cerrar los flujos. Para trabajar en un componente: `npm run test:unit`. Para revisar tipos: `npm run typecheck`.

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

## Estructura

- `src/domain`: contratos y dinero.
- `src/services`: HTTP, errores y eventos de sesión.
- `src/features`: pantallas y pruebas cercanas al componente.
- `mock`: fixtures, API y pasarela locales; no se empaqueta en el cliente.
- `tests`: verificaciones con navegador.

Las decisiones, el análisis del incidente, los riesgos y la guía de extensión se documentan en los archivos de la raíz.