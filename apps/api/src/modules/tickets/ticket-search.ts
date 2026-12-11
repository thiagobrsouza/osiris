import type { Prisma } from '../../generated/prisma/client';

/** Busca por assunto ou protocolo ("INC-12", "12"). */
export function ticketSearchWhere(search: string | undefined): Prisma.TicketWhereInput {
  if (!search) return {};
  const number = /^(?:inc-?)?(\d{1,9})$/i.exec(search)?.[1];
  return {
    OR: [
      { subject: { contains: search, mode: 'insensitive' } },
      ...(number ? [{ number: Number(number) }] : []),
    ],
  };
}
