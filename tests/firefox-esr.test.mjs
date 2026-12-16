import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';
import { stripVTControlCharacters } from 'node:util';
import { Builder, By, until } from 'selenium-webdriver';
import firefox from 'selenium-webdriver/firefox.js';

process.env.SE_AVOID_STATS = 'true';

test(
  'Firefox 128.4 ESR: consulta, transferencia y accesibilidad',
  { timeout: 240000 },
  async () => {
    const server = spawn(
      process.execPath,
      [
        resolve('node_modules/vite/bin/vite.js'),
        'preview',
        '--host',
        'localhost',
        '--port',
        '4175',
        '--strictPort',
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] },
    );
    let driver;
    try {
      await new Promise((accept, reject) => {
        const timer = setTimeout(
          () => reject(new Error('Preview no inició en el puerto 4175.')),
          30000,
        );
        server.stdout.on('data', (data) => {
          if (stripVTControlCharacters(data.toString()).includes('localhost:4175')) {
            clearTimeout(timer);
            accept();
          }
        });
        server.once('error', (error) => {
          clearTimeout(timer);
          reject(error);
        });
        server.once('exit', (code) => {
          clearTimeout(timer);
          reject(new Error(`Preview terminó con código ${code}.`));
        });
      });
      const options = new firefox.Options()
        .setBrowserVersion('128.4.0esr')
        .addArguments('-headless')
        .setPreference('app.update.auto', false)
        .setPreference('datareporting.healthreport.uploadEnabled', false)
        .setPreference('toolkit.telemetry.enabled', false);
      driver = await new Builder().forBrowser('firefox').setFirefoxOptions(options).build();
      await driver.manage().window().setRect({ width: 1440, height: 1000 });
      assert.match((await driver.getCapabilities()).get('browserVersion'), /^128\.4/);
      await driver.get('http://localhost:4175');
      await driver.wait(until.elementLocated(By.css('tbody tr')), 10000);
      assert.equal((await driver.findElements(By.css('tbody tr'))).length, 50);
      await driver.findElement(By.css('select option[value="0012-4587-38"]')).click();
      await driver.wait(
        async () => (await driver.findElements(By.css('tbody tr'))).length === 37,
        10000,
      );
      await driver.findElement(By.css('input[type="search"]')).sendKeys('nomina');
      await driver.wait(
        async () => (await driver.findElements(By.css('tbody tr'))).length === 18,
        10000,
      );
      const axe = await readFile(resolve('node_modules/axe-core/axe.min.js'), 'utf8');
      async function checkAccessibility() {
        await driver.executeScript(axe);
        const violations = await driver.executeAsyncScript(
          "const done = arguments[arguments.length - 1]; axe.run(document, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] } }).then(result => done(result.violations.map(item => item.id))).catch(() => done(['axe-error']));",
        );
        assert.deepEqual(violations, []);
      }
      await checkAccessibility();
      await driver.findElement(By.xpath("//button[normalize-space(.)='Transferir']")).click();
      await driver.wait(until.elementLocated(By.id('bancoDestino')), 5000);
      await checkAccessibility();
      await driver.findElement(By.css('#bancoDestino option[value="1007"]')).click();
      for (const [name, value] of [
        ['numeroCuentaDestino', '30012345678'],
        ['numeroDocumentoTitular', '12345678'],
        ['valor', '1250000'],
        ['descripcion', 'Pago factura 2231'],
        ['claveDinamica', '482913'],
      ]) {
        await driver.findElement(By.id(name)).sendKeys(value);
      }
      await driver.findElement(By.xpath("//button[contains(., 'Revisar transferencia')]")).click();
      await driver.wait(until.elementLocated(By.css('.review')), 5000);
      await checkAccessibility();
      await driver.findElement(By.xpath("//button[contains(., 'Confirmar y transferir')]")).click();
      await driver.wait(until.elementLocated(By.css('.receipt')), 10000);
      assert.match(await driver.findElement(By.css('.receipt')).getText(), /TRF-20261119-/);
      assert.deepEqual(
        await driver.executeScript('return [localStorage.length, sessionStorage.length]'),
        [0, 0],
      );
      await checkAccessibility();
    } finally {
      await driver?.quit();
      server.kill();
    }
  },
);
