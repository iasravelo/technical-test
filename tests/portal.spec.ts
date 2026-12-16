import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

async function openTransfer(page: Page) {
  await page.getByRole('button', { name: 'Transferir', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Transferencia a terceros' })).toBeVisible();
}
async function fillTransfer(page: Page) {
  await page.getByLabel('Cuenta origen', { exact: true }).selectOption('0012-4587-38');
  await page.getByLabel('Banco destino', { exact: true }).selectOption('1007');
  await page.getByLabel('Número de cuenta destino', { exact: true }).fill('30012345678');
  await page.getByLabel('Tipo de documento del titular', { exact: true }).selectOption('NIT');
  await page.getByLabel('Número de documento del titular', { exact: true }).fill('8001234567');
  await page.getByLabel('Valor en pesos colombianos', { exact: true }).fill('1250000');
  await page.getByLabel('Descripción', { exact: true }).fill('Pago factura 2231');
  await page.getByLabel('Clave dinámica', { exact: true }).fill('482913');
  await page.getByRole('button', { name: 'Revisar transferencia' }).click();
}
async function accessibility(page: Page) {
  const result = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(
    result.violations.map((item) => ({
      id: item.id,
      description: item.description,
      nodes: item.nodes.map((node) => node.target),
    })),
  ).toEqual([]);
}

test('consulta, cursores, búsqueda y estados vacío y USD', async ({ page }) => {
  const counts: string[] = [];
  page.on('request', (request) => {
    if (request.url().includes('/movimientos?')) counts.push(request.url());
  });
  await page.goto('/');
  await expect(page.locator('tbody tr')).toHaveCount(50);
  await expect(page.getByText('50.000 movimientos', { exact: true })).toBeVisible();
  expect(counts).toHaveLength(1);
  const first = await page.locator('tbody tr').first().textContent();
  await page.getByRole('button', { name: 'Página siguiente' }).click();
  await expect(page.getByText('Página 2', { exact: true })).toBeVisible();
  await expect(page.locator('tbody tr')).toHaveCount(50);
  expect(await page.locator('tbody tr').first().textContent()).not.toBe(first);
  await page.getByRole('button', { name: 'Página anterior' }).click();
  await expect(page.getByText('Página 1', { exact: true })).toBeVisible();
  await page.getByRole('searchbox').fill('nomina');
  await expect(page.locator('tbody tr').first()).toContainText('PAGO NOMINA QUINCENA');
  await page.getByLabel('Cuenta seleccionada').selectOption('0012-4587-46');
  await expect(page.getByRole('heading', { name: 'No hay movimientos' })).toBeVisible();
  await page.getByLabel('Cuenta seleccionada').selectOption('0012-9001-05');
  await expect(page.locator('tbody tr')).toHaveCount(12);
  await expect(page.getByText('-US$ 1.520,40', { exact: true })).toBeVisible();
});

test('cambio de cuenta durante consulta lenta no mezcla movimientos', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByLabel('Cuenta seleccionada')).toBeVisible();
  await page.getByLabel('Cuenta seleccionada').selectOption('0012-4587-38');
  await expect(page.locator('tbody tr')).toHaveCount(37);
  await expect(page.locator('tbody tr').first()).toContainText('AHO-');
  await page.getByRole('searchbox').pressSequentially('nomina', { delay: 25 });
  await expect(page.locator('tbody tr').first()).toContainText('PAGO NOMINA QUINCENA');
  await expect(page.locator('.account-number')).toHaveText('0012-4587-38');
});

test('transferencia, cabeceras y seguridad del navegador', async ({ page, context }) => {
  const consoleMessages: string[] = [];
  const cspErrors: string[] = [];
  page.on('console', (message) => {
    consoleMessages.push(message.text());
    if (/Content Security Policy|Refused to/.test(message.text())) cspErrors.push(message.text());
  });
  await page.goto('/');
  await expect(page.getByLabel('Cuenta seleccionada')).toBeVisible();
  const cookies = await context.cookies();
  expect(cookies.find((cookie) => cookie.name === 'CE_SESION')).toMatchObject({
    httpOnly: true,
    secure: true,
    sameSite: 'Strict',
  });
  expect(await page.evaluate(() => document.cookie)).not.toContain('CE_SESION');
  await openTransfer(page);
  await fillTransfer(page);
  const requestPromise = page.waitForRequest(
    (request) => request.method() === 'POST' && request.url().endsWith('/transferencias'),
  );
  await page.getByRole('button', { name: 'Confirmar y transferir' }).click();
  const request = await requestPromise;
  const headers = await request.allHeaders();
  expect(headers['x-ce-xsrf']).toBe(cookies.find((cookie) => cookie.name === 'CE_XSRF')?.value);
  expect(headers['idempotency-key']).toMatch(/^[\da-f-]{36}$/);
  expect(request.postDataJSON().valor).toBe('1250000.00');
  await expect(page.getByRole('heading', { name: 'Tu solicitud está en proceso' })).toBeVisible();
  expect(await page.evaluate(() => [localStorage.length, sessionStorage.length])).toEqual([0, 0]);
  expect(await page.evaluate(async () => (await indexedDB.databases()).length)).toBe(0);
  expect(consoleMessages.join('\n')).not.toMatch(/482913|30012345678|8001234567|Pago factura 2231/);
  expect(cspErrors).toEqual([]);
  await page.getByRole('button', { name: 'Nueva transferencia' }).click();
  await expect(page.getByLabel('Clave dinámica', { exact: true })).toHaveValue('');
});

test('respuesta perdida conserva UUID y recupera un único comprobante', async ({ page }) => {
  const attempts: { key: string; body: string | null }[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.url().endsWith('/transferencias'))
      attempts.push({ key: request.headers()['idempotency-key'], body: request.postData() });
  });
  await page.goto('/?escenario=transferencia-respuesta-perdida');
  await expect(page.getByLabel('Cuenta seleccionada')).toBeVisible();
  await openTransfer(page);
  await fillTransfer(page);
  await page.getByRole('button', { name: 'Confirmar y transferir' }).click();
  await expect(
    page.getByRole('button', { name: 'Reintentar la misma transferencia' }),
  ).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Movimientos', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Reintentar la misma transferencia' }).click();
  await expect(page.getByText('TRF-20261119-000731', { exact: true })).toBeVisible();
  expect(attempts).toHaveLength(2);
  expect(attempts[0]).toEqual(attempts[1]);
  await page.getByRole('button', { name: 'Nueva transferencia' }).click();
  await page.getByLabel('Cuenta origen', { exact: true }).selectOption('0012-4587-38');
  await expect(page.locator('.available')).toContainText('$ 22.200.000');
});

test('503 respeta Retry-After y 401 vuelve a la pasarela', async ({ page }) => {
  const starts: number[] = [];
  let failedAt = 0;
  page.on('request', (request) => {
    if (request.url().includes('/movimientos?')) starts.push(Date.now());
  });
  page.on('response', (response) => {
    if (response.status() === 503) failedAt = Date.now();
  });
  await page.goto('/?escenario=movimientos-503');
  await expect(page.locator('tbody tr')).toHaveCount(50);
  expect(starts).toHaveLength(2);
  expect(starts[1] - failedAt).toBeGreaterThanOrEqual(1950);
  await page.goto('/?escenario=sesion-401');
  await expect(page).toHaveURL(/\/ingreso$/);
  await expect(page.getByRole('heading', { name: 'Sesión finalizada' })).toBeVisible();
  await page.getByRole('button', { name: 'Iniciar sesión de demostración' }).click();
  await expect(page.getByLabel('Cuenta seleccionada')).toBeVisible();
});

test('WCAG automática: consulta, formulario, errores, revisión y comprobante', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('tbody tr')).toHaveCount(50);
  await accessibility(page);
  await openTransfer(page);
  await accessibility(page);
  await page.getByRole('button', { name: 'Revisar transferencia' }).click();
  await expect(page.getByRole('alert')).toBeFocused();
  await accessibility(page);
  await fillTransfer(page);
  await accessibility(page);
  await page.getByRole('button', { name: 'Confirmar y transferir' }).click();
  await expect(page.getByText('TRF-20261119-000731')).toBeVisible();
  await accessibility(page);
});

test('móvil y teclado: sin desbordamiento del documento', async ({ page }, info) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Saltar al contenido' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#contenido')).toBeFocused();
  await expect(page.locator('tbody tr')).toHaveCount(50);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await accessibility(page);
  await page.screenshot({ path: info.outputPath('movimientos-mobile.png'), fullPage: false });
  await openTransfer(page);
  await accessibility(page);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.screenshot({ path: info.outputPath('transferencia-mobile.png'), fullPage: true });
  await page.setViewportSize({ width: 320, height: 720 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('sesión: aviso accesible, extensión voluntaria y expiración', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('tbody tr')).toHaveCount(50);
  await page.clock.install();
  await page.clock.fastForward(241000);
  await expect(page.getByRole('button', { name: 'Extender sesión' })).toBeVisible();
  await accessibility(page);
  const renewal = page.waitForResponse((response) => response.url().endsWith('/api/v1/cuentas'));
  await page.getByRole('button', { name: 'Extender sesión' }).click();
  await renewal;
  await expect(page.getByRole('button', { name: 'Extender sesión' })).not.toBeVisible();
  await page.clock.fastForward(301000);
  await expect(page).toHaveURL(/\/ingreso$/);
});

test('rendimiento: 50.000 registros, DOM acotado y eventos con CPU x4', async ({
  page,
  context,
}, info) => {
  test.skip(
    info.project.name !== 'chromium',
    'La emulación de CPU y Event Timing se miden en Chromium.',
  );
  const session = await context.newCDPSession(page);
  await session.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.addInitScript(() => {
    const timings: number[] = [];
    const longTasks: number[] = [];
    const inp: number[] = [];
    const firstPage = { requestAt: 0, paintedAt: 0 };
    Object.assign(window, {
      measuredEvents: timings,
      measuredLongTasks: longTasks,
      measuredINP: inp,
      measuredFirstPage: firstPage,
    });
    window.addEventListener('ce:inp', (event) => inp.push((event as CustomEvent<number>).detail));
    new PerformanceObserver((list) =>
      list.getEntries().forEach((entry) => {
        if (!firstPage.requestAt && entry.name.includes('/movimientos?'))
          firstPage.requestAt = entry.startTime;
      }),
    ).observe({ type: 'resource', buffered: true });
    const dom = new MutationObserver(() => {
      if (!document.querySelector('tbody tr')) return;
      dom.disconnect();
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          firstPage.paintedAt = performance.now();
        }),
      );
    });
    dom.observe(document, { childList: true, subtree: true });
    new PerformanceObserver((list) =>
      list.getEntries().forEach((entry) => timings.push(entry.duration)),
    ).observe({ type: 'event', buffered: true, durationThreshold: 16 } as PerformanceObserverInit);
    new PerformanceObserver((list) =>
      list.getEntries().forEach((entry) => longTasks.push(entry.duration)),
    ).observe({ type: 'longtask', buffered: true });
  });
  let requestedAt = 0;
  page.on('request', (request) => {
    if (!requestedAt && request.url().includes('/movimientos?')) requestedAt = Date.now();
  });
  const navigationAt = Date.now();
  await page.goto('/');
  await expect(page.locator('tbody tr')).toHaveCount(50);
  const visibleAt = Date.now();
  const firstNodes = await page.locator('*').count();
  for (let index = 0; index < 8; index += 1) {
    await page.getByRole('button', { name: 'Página siguiente' }).click();
    await expect(page.getByText(`Página ${index + 2}`, { exact: true })).toBeVisible();
    await expect(page.locator('tbody tr')).toHaveCount(50);
    await page.mouse.wheel(0, 900);
    await page.mouse.wheel(0, -900);
  }
  await page.getByRole('searchbox').pressSequentially('nomina', { delay: 35 });
  await expect(page.locator('tbody tr').first()).toContainText('PAGO NOMINA QUINCENA');
  const result = await page.evaluate(() => {
    const measured = window as typeof window & {
      measuredEvents: number[];
      measuredLongTasks: number[];
      measuredINP: number[];
      measuredFirstPage: { requestAt: number; paintedAt: number };
    };
    const durations = measured.measuredEvents.sort((left, right) => left - right);
    return {
      inpMs: measured.measuredINP.at(-1) ?? null,
      queryToVisibleMs: measured.measuredFirstPage.paintedAt - measured.measuredFirstPage.requestAt,
      eventCount: durations.length,
      eventDurationP75: durations[Math.floor(durations.length * 0.75)] ?? 0,
      maxEvent: Math.max(0, ...durations),
      longTasks: measured.measuredLongTasks,
      nodes: document.querySelectorAll('*').length,
      rows: document.querySelectorAll('tbody tr').length,
      heapBytes:
        (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory
          ?.usedJSHeapSize ?? null,
    };
  });
  const metrics = {
    dataset: 50000,
    cpuSlowdown: 4,
    automationObservedQueryMs: visibleAt - requestedAt,
    navigationToVisibleMs: visibleAt - navigationAt,
    initialNodes: firstNodes,
    ...result,
    note: 'INP con web-vitals en una navegación de laboratorio, no p75 de usuarios reales. Event Timing p75 describe eventos, no sesiones. Heap incluye instrumentación.',
  };
  await info.attach('rendimiento.json', {
    body: JSON.stringify(metrics, null, 2),
    contentType: 'application/json',
  });
  await page.screenshot({ path: info.outputPath('movimientos-desktop.png'), fullPage: false });
  expect(metrics.queryToVisibleMs).toBeLessThanOrEqual(3000);
  expect(metrics.queryToVisibleMs).toBeGreaterThan(1500);
  expect(result.inpMs).not.toBeNull();
  expect(result.inpMs!).toBeLessThanOrEqual(200);
  expect(result.rows).toBe(50);
  expect(result.nodes).toBeLessThan(1500);
  expect(result.nodes).toBeLessThanOrEqual(firstNodes + 20);
  expect(result.eventDurationP75).toBeLessThanOrEqual(200);
});
