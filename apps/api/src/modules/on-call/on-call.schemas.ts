import { z } from 'zod';

const dateTime = z.iso.datetime({ offset: true, error: 'Informe data e hora.' });
const MAX_HOURS = 96;

const shiftFields = {
  startsAt: dateTime,
  endsAt: dateTime,
  memberIds: z
    .array(z.uuid('Analista inválido.'))
    .min(1, 'Escolha pelo menos um analista.')
    .max(20, 'Até 20 analistas por plantão.')
    .transform((ids) => [...new Set(ids)]),
  notes: z
    .string()
    .trim()
    .max(500, 'Use até 500 caracteres.')
    .transform((v) => (v === '' ? null : v))
    .nullable()
    .optional(),
};

function checkWindow(v: { startsAt: string; endsAt: string }, ctx: z.RefinementCtx) {
  const hours = (Date.parse(v.endsAt) - Date.parse(v.startsAt)) / 3_600_000;
  if (hours <= 0) {
    ctx.addIssue({
      code: 'custom',
      path: ['endsAt'],
      message: 'O fim precisa ser depois do início.',
    });
  } else if (hours > MAX_HOURS) {
    ctx.addIssue({
      code: 'custom',
      path: ['endsAt'],
      message: `Um plantão dura no máximo ${MAX_HOURS} horas.`,
    });
  }
}

/** H29: janela de plantão com os analistas escalados. */
export const shiftSchema = z.object(shiftFields).strict().superRefine(checkWindow);
export type ShiftInput = z.infer<typeof shiftSchema>;

export const listShiftsSchema = z
  .object({ from: dateTime.optional(), to: dateTime.optional() })
  .strict();
export type ListShiftsInput = z.infer<typeof listShiftsSchema>;
