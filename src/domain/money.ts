export function cents(decimal: string): bigint {
  if (!/^-?\d+\.\d{2}$/.test(decimal)) throw new Error('Importe decimal no valido');
  return BigInt(decimal.replace('.', ''));
}

export function decimal(amount: bigint): string {
  const absolute = amount < 0n ? -amount : amount;
  return `${amount < 0n ? '-' : ''}${absolute / 100n}.${String(absolute % 100n).padStart(2, '0')}`;
}

export function money(value: string, currency: 'COP' | 'USD'): string {
  const amount = cents(value);
  const absolute = amount < 0n ? -amount : amount;
  const units = currency === 'COP' ? (absolute + 50n) / 100n : absolute / 100n;
  const formatted = units.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${amount < 0n ? '-' : ''}${currency === 'COP' ? '$' : 'US$'} ${formatted}${currency === 'USD' ? `,${String(absolute % 100n).padStart(2, '0')}` : ''}`;
}

const dateFormatter = new Intl.DateTimeFormat('es-CO', {
  timeZone: 'America/Bogota',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});

export function colombiaDate(value: string): string {
  return dateFormatter.format(new Date(value));
}
