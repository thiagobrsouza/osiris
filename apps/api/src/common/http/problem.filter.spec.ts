import {
  BadRequestException,
  ConflictException,
  HttpException,
  NotFoundException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ProblemFilter, toProblem } from './problem.filter';

describe('toProblem', () => {
  it('usa o código padrão do status', () => {
    expect(toProblem(new NotFoundException('Chamado não encontrado'))).toEqual({
      status: 404,
      code: 'NOT_FOUND',
      message: 'Chamado não encontrado',
    });
  });

  it('preserva código e campos informados', () => {
    const problem = toProblem(
      new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: 'Dados inválidos',
        fields: [{ field: 'subject', message: 'Obrigatório' }],
      }),
    );
    expect(problem.fields).toEqual([{ field: 'subject', message: 'Obrigatório' }]);
    expect(problem.message).toBe('Dados inválidos');
  });

  it('junta mensagens em lista', () => {
    expect(toProblem(new BadRequestException(['a', 'b'])).message).toBe('a; b');
  });

  it('usa código genérico para status sem mapeamento', () => {
    expect(toProblem(new HttpException('Teapot', 418)).code).toBe('HTTP_ERROR');
    expect(toProblem(new ConflictException()).code).toBe('CONFLICT');
  });

  it('esconde detalhes de erros inesperados', () => {
    expect(toProblem(new Error('senha do banco: xyz'))).toEqual({
      status: 500,
      code: 'INTERNAL_ERROR',
      message: 'Erro interno. Tente novamente em instantes.',
    });
  });
});

describe('ProblemFilter', () => {
  it('responde em application/problem+json', () => {
    const json = vi.fn();
    const type = vi.fn(() => ({ json }));
    const status = vi.fn(() => ({ type }));
    const host = { switchToHttp: () => ({ getResponse: () => ({ status }) }) };
    new ProblemFilter().catch(new NotFoundException(), host as never);
    expect(status).toHaveBeenCalledWith(404);
    expect(type).toHaveBeenCalledWith('application/problem+json');
  });

  it('registra erros 500 no log', () => {
    const json = vi.fn();
    const host = {
      switchToHttp: () => ({
        getResponse: () => ({ status: () => ({ type: () => ({ json }) }) }),
      }),
    };
    const filter = new ProblemFilter();
    const spy = vi.spyOn(filter['logger'], 'error').mockImplementation(() => undefined);
    filter.catch(new Error('boom'), host as never);
    expect(spy).toHaveBeenCalled();
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ status: 500 }));
  });
});
