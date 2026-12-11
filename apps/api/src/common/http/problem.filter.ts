import {
  ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

export interface ProblemField {
  field: string;
  message: string;
}

export interface Problem {
  status: number;
  code: string;
  message: string;
  fields?: ProblemField[];
  /** Itens que impedem a exclusão (ex.: H22), já em texto para exibir. */
  usedBy?: string[];
}

const DEFAULT_CODES: Record<number, string> = {
  400: 'VALIDATION_ERROR',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  422: 'BUSINESS_RULE',
  429: 'TOO_MANY_REQUESTS',
};

/** Converte qualquer erro no formato único da API (application/problem+json). */
export function toProblem(exception: unknown): Problem {
  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const body = exception.getResponse();
    const data = typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};
    const rawMessage = typeof body === 'string' ? body : data.message;
    const message = Array.isArray(rawMessage)
      ? rawMessage.join('; ')
      : typeof rawMessage === 'string'
        ? rawMessage
        : exception.message;
    const problem: Problem = {
      status,
      code: typeof data.code === 'string' ? data.code : (DEFAULT_CODES[status] ?? 'HTTP_ERROR'),
      message,
    };
    if (Array.isArray(data.fields)) problem.fields = data.fields as ProblemField[];
    if (Array.isArray(data.usedBy)) problem.usedBy = data.usedBy as string[];
    return problem;
  }
  return {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    code: 'INTERNAL_ERROR',
    message: 'Erro interno. Tente novamente em instantes.',
  };
}

@Catch()
export class ProblemFilter implements ExceptionFilter {
  private readonly logger = new Logger('ProblemFilter');

  catch(exception: unknown, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const problem = toProblem(exception);
    if (problem.status >= 500) this.logger.error(exception);
    response.status(problem.status).type('application/problem+json').json(problem);
  }
}
