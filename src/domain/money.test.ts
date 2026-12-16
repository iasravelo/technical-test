import { describe, expect, it } from 'vitest';
import { cents, colombiaDate, decimal, money } from './money';

describe('Dinero y fecha del banco', () => {
  it('opera en centavos exactos, incluso fuera de Number.MAX_SAFE_INTEGER', () => {
    expect(decimal(cents('9007199254740993.50') - cents('0.01'))).toBe('9007199254740993.49');
  });
  it('presenta COP sin decimales, USD con dos y debitos con signo', () => {
    expect(money('1250000.00', 'COP')).toBe('$ 1.250.000');
    expect(money('-1520.40', 'USD')).toBe('-US$ 1.520,40');
    expect(money('-7854.30', 'COP')).toBe('-$ 7.854');
    expect(() => cents('1e3')).toThrow();
  });
  it('usa Colombia y no la zona horaria del equipo', () => {
    expect(colombiaDate('2026-11-19T02:30:00Z')).toContain('18/11/2026');
    expect(colombiaDate('2026-11-19T02:30:00Z')).toContain('21:30');
  });
});
