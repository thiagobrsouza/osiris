import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

import { WELCOME_SETTING_KEY } from './system.constants';

export interface Hello {
  message: string;
  database: 'ok';
}

@Injectable()
export class SystemService {
  constructor(private readonly prisma: PrismaService) {}

  /** "Olá mundo" de ponta a ponta: lê a mensagem gravada no banco pelo seed. */
  async hello(): Promise<Hello> {
    const setting = await this.prisma.setting.findUnique({ where: { key: WELCOME_SETTING_KEY } });
    const value = setting?.value as { message?: unknown } | null | undefined;
    if (typeof value?.message !== 'string') {
      throw new NotFoundException({
        code: 'SEED_MISSING',
        message:
          'Mensagem inicial não encontrada. Rode `run setup` para aplicar os dados de exemplo.',
      });
    }
    return { message: value.message, database: 'ok' };
  }
}
