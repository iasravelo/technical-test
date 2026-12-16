import { describe, expect, it } from 'vitest';
import { transferSchema, validateTransfer, type Transfer } from './contracts';

const valid: Transfer = {
  cuentaOrigen: '0012-4587-38',
  bancoDestino: '1007',
  tipoCuentaDestino: 'AHORROS',
  numeroCuentaDestino: '30012345678',
  tipoDocumentoTitular: 'NIT',
  numeroDocumentoTitular: '8001234567',
  valor: '1250000.00',
  descripcion: 'Pago factura 2231',
  claveDinamica: '482913',
};
describe('Reglas de transferencia', () => {
  it.each(['999.99', '50000000.01', '-1000.00', '1e6', 'NaN'])('rechaza el importe %s', (valor) => {
    expect(transferSchema.safeParse({ ...valid, valor }).success).toBe(false);
  });
  it.each(['1000.00', '50000000.00'])('acepta el límite %s', (valor) => {
    expect(transferSchema.safeParse({ ...valid, valor }).success).toBe(true);
  });
  it('valida NIT, CC, cuenta, banco, descripción y clave', () => {
    expect(transferSchema.safeParse(valid).success).toBe(true);
    for (const values of [
      { numeroDocumentoTitular: '800123456' },
      { numeroCuentaDestino: '12345' },
      { numeroCuentaDestino: '123456789012345678' },
      { bancoDestino: '9999' },
      { descripcion: ' ' },
      { claveDinamica: '12345x' },
      { tipoDocumentoTitular: 'CC', numeroDocumentoTitular: '12345' },
    ]) {
      expect(transferSchema.safeParse({ ...valid, ...values }).success).toBe(false);
    }
  });
  it('compara fondos sin redondear y excluye USD y saldo cero', () => {
    expect(
      validateTransfer(valid, [
        {
          numero: valid.cuentaOrigen,
          tipo: 'AHORROS',
          moneda: 'COP',
          saldoDisponible: '1249999.99',
        },
      ]).valor,
    ).toBeDefined();
    expect(
      validateTransfer(valid, [
        {
          numero: valid.cuentaOrigen,
          tipo: 'AHORROS',
          moneda: 'USD',
          saldoDisponible: '5000000.00',
        },
      ]).cuentaOrigen,
    ).toBeDefined();
    expect(
      validateTransfer(valid, [
        { numero: valid.cuentaOrigen, tipo: 'AHORROS', moneda: 'COP', saldoDisponible: '0.00' },
      ]).cuentaOrigen,
    ).toBeDefined();
  });
});
