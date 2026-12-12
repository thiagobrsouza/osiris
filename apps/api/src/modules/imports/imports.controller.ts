import {
  Controller,
  HttpCode,
  Post,
  Req,
  UnprocessableEntityException,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthContext } from '../../common/auth/auth.types';
import { CurrentAuth } from '../../common/auth/decorators';
import { RequirePermission } from '../../common/auth/permission.guard';
import { type ImportKind, ImportsService } from './imports.service';
import { IMPORT_MAX_BYTES } from './spreadsheet';

/** O que o multer entrega (só o que usamos). */
interface UploadedSpreadsheet {
  buffer: Buffer;
  originalname: string;
}

const upload = FileInterceptor('file', { limits: { fileSize: IMPORT_MAX_BYTES, files: 1 } });

/** H31: importação por arquivo (multipart, campo `file`, .csv ou .xlsx até 2 MB). */
@ApiTags('Importação')
@Controller('v1/imports')
export class ImportsController {
  constructor(private readonly imports: ImportsService) {}

  @Post('clients')
  @HttpCode(200)
  @RequirePermission('clients:write')
  @UseInterceptors(upload)
  clients(
    @CurrentAuth() auth: AuthContext,
    @UploadedFile() file: UploadedSpreadsheet | undefined,
    @Req() req: Request,
  ) {
    return this.run(auth, 'clients', file, req);
  }

  @Post('requesters')
  @HttpCode(200)
  @RequirePermission('requesters:manage')
  @UseInterceptors(upload)
  requesters(
    @CurrentAuth() auth: AuthContext,
    @UploadedFile() file: UploadedSpreadsheet | undefined,
    @Req() req: Request,
  ) {
    return this.run(auth, 'requesters', file, req);
  }

  private run(
    auth: AuthContext,
    kind: ImportKind,
    file: UploadedSpreadsheet | undefined,
    req: Request,
  ) {
    if (!file) {
      throw new UnprocessableEntityException({
        code: 'IMPORT_INVALID_FILE',
        message: 'Escolha um arquivo .csv ou .xlsx.',
      });
    }
    return this.imports.import(
      auth.user,
      kind,
      { buffer: file.buffer, filename: file.originalname },
      req.ip,
    );
  }
}
