import { Controller, Get, ServiceUnavailableException } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../../common/auth/decorators';
import { PrismaService } from '../../prisma/prisma.service';

@ApiTags('health')
@Public()
@SkipThrottle()
@Controller('health')
export class HealthController {
  constructor(private readonly prisma: PrismaService) {}

  /** Processo vivo (usado pelo healthcheck do contêiner). */
  @Get()
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  /** Pronto para atender: banco acessível. */
  @Get('ready')
  async ready(): Promise<{ status: 'ok' }> {
    if (!(await this.prisma.isReady())) {
      throw new ServiceUnavailableException({
        code: 'DATABASE_UNAVAILABLE',
        message: 'Banco de dados indisponível.',
      });
    }
    return { status: 'ok' };
  }
}
