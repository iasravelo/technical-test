import type { Account, Movement } from '../src/domain/contracts';
import { cents, decimal } from '../src/domain/money';

export const initialAccounts: Account[] = [
  { numero: '0012-4587-21', tipo: 'CORRIENTE', moneda: 'COP', saldoDisponible: '184532900.50' },
  { numero: '0012-4587-38', tipo: 'AHORROS', moneda: 'COP', saldoDisponible: '23450000.00' },
  { numero: '0012-9001-05', tipo: 'COMPENSACION', moneda: 'USD', saldoDisponible: '48210.75' },
  { numero: '0012-4587-46', tipo: 'AHORROS', moneda: 'COP', saldoDisponible: '0.00' },
];

const examples: Movement[] = [
  {
    id: 7700412,
    fecha: '2026-11-18T16:42:10-05:00',
    descripcion: 'RECAUDO PSE',
    referencia: '4471029',
    valor: '385000.00',
    saldo: '184532900.50',
  },
  {
    id: 7700398,
    fecha: '2026-11-18T16:40:55-05:00',
    descripcion: 'PAGO NOMINA QUINCENA',
    referencia: 'NOM-2211',
    valor: '-41250000.00',
    saldo: '184147900.50',
  },
  {
    id: 7700391,
    fecha: '2026-11-18T16:38:02-05:00',
    descripcion: 'COMISION TRANSFERENCIA ACH',
    referencia: 'ACH-99812',
    valor: '-7854.30',
    saldo: '225397900.50',
  },
];

function generateCollection(): Movement[] {
  const start = Date.parse('2026-11-01T00:00:00-05:00');
  const end = Date.parse('2026-11-30T23:59:59-05:00');
  const gapStart = Date.parse(examples[2].fecha) - 1000;
  const gapEnd = Date.parse(examples[0].fecha) + 1000;
  const gap = gapEnd - gapStart;
  const generated = Array.from({ length: 49997 }, (_, index): Movement => {
    const credit = index < 42499;
    const shuffledIndex = (index * 7919) % 49997;
    const dateIndex = shuffledIndex;
    let distributed = start + Math.floor((dateIndex * (end - start - gap)) / 49996);
    if (distributed >= gapStart) distributed += gap;
    return {
      id: 0,
      fecha: new Date(distributed).toISOString(),
      descripcion: credit
        ? 'RECAUDO PSE'
        : index % 2
          ? 'PAGO NOMINA QUINCENA'
          : 'COMISION TRANSFERENCIA ACH',
      referencia: credit
        ? String(1000000 + ((index * 137) % 9000000))
        : `${index % 2 ? 'NOM' : 'ACH'}-${index}`,
      valor: credit
        ? decimal(BigInt(2000000 + ((index * 104729) % 248000001)))
        : index % 2
          ? '-41250000.00'
          : '-7854.30',
      saldo: '0.00',
    };
  });
  const rows = [...generated, ...examples.map((row) => ({ ...row }))].sort(
    (left, right) => Date.parse(right.fecha) - Date.parse(left.fecha),
  );
  const anchor = rows.findIndex((row) => row.id === 7700412);
  let nextId = 7700412 + anchor;
  for (const row of rows) {
    if (row.id) nextId = row.id;
    else row.id = nextId;
    nextId -= 1;
  }
  let balance = cents(examples[0].saldo);
  for (let index = anchor - 1; index >= 0; index -= 1) {
    balance += cents(rows[index].valor);
    rows[index].saldo = decimal(balance);
  }
  balance = cents(examples[0].saldo);
  for (let index = anchor; index < rows.length; index += 1) {
    rows[index].saldo = decimal(balance);
    balance -= cents(rows[index].valor);
  }
  return rows;
}

export const movements: Record<string, Movement[]> = {
  '0012-4587-21': generateCollection(),
  '0012-4587-38': Array.from({ length: 37 }, (_, index) => ({
    id: 7000100 - index,
    fecha: new Date(Date.parse('2026-11-30T15:00:00-05:00') - index * 60000000).toISOString(),
    descripcion: index % 2 ? 'PAGO NOMINA QUINCENA' : 'RECAUDO PSE',
    referencia: `AHO-${1000000 + index}`,
    valor: index % 2 ? '-150000.00' : '385000.00',
    saldo: decimal(2345000000n - BigInt(index) * 23500000n),
  })),
  '0012-9001-05': [
    {
      id: 6100077,
      fecha: '2026-11-17T10:05:00-05:00',
      descripcion: 'GIRO EXPORTACION CAFE',
      referencia: 'EXP-0457',
      valor: '12500.00',
      saldo: '48210.75',
    },
    {
      id: 6100071,
      fecha: '2026-11-14T09:12:33-05:00',
      descripcion: 'COMISION BANCO CORRESPONSAL',
      referencia: 'SWF-1182',
      valor: '-1520.40',
      saldo: '35710.75',
    },
    ...Array.from({ length: 10 }, (_, index) => ({
      id: 6100070 - index,
      fecha: `2026-11-${String(13 - index).padStart(2, '0')}T09:00:00-05:00`,
      descripcion: 'GIRO EXPORTACION CAFE',
      referencia: `EXP-${index + 460}`,
      valor: '1000.00',
      saldo: decimal(3723120n - BigInt(index) * 100000n),
    })),
  ],
  '0012-4587-46': [],
};
