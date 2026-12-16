import { z } from 'zod';
import { cents } from './money';

const amount = z.string().regex(/^-?\d+\.\d{2}$/);
export const accountSchema = z.object({
  numero: z.string(),
  tipo: z.enum(['CORRIENTE', 'AHORROS', 'COMPENSACION']),
  moneda: z.enum(['COP', 'USD']),
  saldoDisponible: amount,
});
export const accountsSchema = z.array(accountSchema);
export type Account = z.infer<typeof accountSchema>;
export const movementSchema = z.object({
  id: z.number().int(),
  fecha: z.iso.datetime({ offset: true }),
  descripcion: z.string(),
  referencia: z.string(),
  valor: amount,
  saldo: amount,
});
export type Movement = z.infer<typeof movementSchema>;
export const pageSchema = z.object({
  cuenta: z.string(),
  total: z.number().int().nonnegative(),
  siguienteCursor: z.string().nullable(),
  movimientos: z.array(movementSchema).max(200),
});
export type MovementPage = z.infer<typeof pageSchema>;

export const banks = [
  ['1007', 'Bancolombia'],
  ['1051', 'Davivienda'],
  ['1001', 'Banco de Bogotá'],
  ['1013', 'BBVA Colombia'],
  ['1023', 'Banco de Occidente'],
  ['1052', 'AV Villas'],
  ['1040', 'Banco Agrario'],
  ['1507', 'Nequi'],
] as const;

export const transferSchema = z
  .object({
    cuentaOrigen: z.string().min(1, 'Selecciona una cuenta origen.'),
    bancoDestino: z
      .string()
      .refine((value) => banks.some(([code]) => code === value), 'Selecciona un banco destino.'),
    tipoCuentaDestino: z.enum(['AHORROS', 'CORRIENTE']),
    numeroCuentaDestino: z
      .string()
      .regex(/^\d{6,17}$/, 'La cuenta debe tener entre 6 y 17 dígitos.'),
    tipoDocumentoTitular: z.enum(['CC', 'NIT']),
    numeroDocumentoTitular: z.string(),
    valor: z
      .string()
      .regex(/^\d+\.\d{2}$/, 'Ingresa un valor válido.')
      .refine((value) => {
        if (!/^\d+\.\d{2}$/.test(value)) return false;
        const total = cents(value);
        return total >= 100000n && total <= 5000000000n;
      }, 'El valor debe estar entre $ 1.000 y $ 50.000.000.'),
    descripcion: z
      .string()
      .trim()
      .min(1, 'Escribe una descripción.')
      .max(140, 'Usa máximo 140 caracteres.'),
    claveDinamica: z.string().regex(/^\d{6}$/, 'Ingresa los 6 dígitos de tu clave dinámica.'),
  })
  .superRefine((value, context) => {
    const pattern = value.tipoDocumentoTitular === 'CC' ? /^\d{6,10}$/ : /^\d{10}$/;
    if (!pattern.test(value.numeroDocumentoTitular))
      context.addIssue({
        code: 'custom',
        path: ['numeroDocumentoTitular'],
        message:
          value.tipoDocumentoTitular === 'CC'
            ? 'La cédula debe tener entre 6 y 10 dígitos.'
            : 'El NIT debe tener 10 dígitos, incluido el de verificación, sin guion.',
      });
  });
export type Transfer = z.infer<typeof transferSchema>;
export const receiptSchema = z.object({ comprobante: z.string(), estado: z.literal('EN_PROCESO') });
export type Receipt = z.infer<typeof receiptSchema>;

export function validateTransfer(
  value: Transfer,
  accounts: Account[],
): Partial<Record<keyof Transfer, string>> {
  const parsed = transferSchema.safeParse(value);
  const errors: Partial<Record<keyof Transfer, string>> = {};
  if (!parsed.success)
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as keyof Transfer;
      errors[field] ??= issue.message;
    }
  const account = accounts.find((item) => item.numero === value.cuentaOrigen);
  if (!account || account.moneda !== 'COP' || cents(account.saldoDisponible) <= 0n) {
    errors.cuentaOrigen = 'Selecciona una cuenta en pesos con saldo disponible.';
  } else if (!errors.valor && cents(value.valor) > cents(account.saldoDisponible)) {
    errors.valor = 'El valor supera el saldo disponible.';
  }
  return errors;
}
