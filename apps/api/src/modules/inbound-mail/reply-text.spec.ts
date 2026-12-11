import { describe, expect, it } from 'vitest';
import { protocolFromSubject, stripQuotedReply } from './reply-text';

describe('H13: texto da resposta por e-mail', () => {
  it('remove o trecho citado (pt-BR, Gmail em duas linhas, inglês, Outlook e ">")', () => {
    expect(
      stripQuotedReply(
        'Funcionou, obrigado!\n\nEm qua., 10 de dez. de 2026 às 11:10, Osiris <c@x.test> escreveu:\n> Olá',
      ),
    ).toBe('Funcionou, obrigado!');
    expect(
      stripQuotedReply(
        'Ok\r\n\r\nEm qua., 10 de dez. de 2026 11:10, Osiris <c@x.test>\r\nescreveu:\r\n> texto',
      ),
    ).toBe('Ok');
    expect(stripQuotedReply('Thanks\nOn Wed, Dec 10, 2026 at 11:10 AM Osiris wrote:\n> hi')).toBe(
      'Thanks',
    );
    expect(stripQuotedReply('Segue print.\n\n-----Original Message-----\nFrom: Osiris')).toBe(
      'Segue print.',
    );
    expect(stripQuotedReply('Resposta\n> citado\nmais texto')).toBe('Resposta\nmais texto');
    expect(stripQuotedReply('> só citação')).toBe('');
  });

  it('lê o protocolo [INC-n] do assunto', () => {
    expect(protocolFromSubject('RE: [INC-42] Nova resposta: VPN')).toBe(42);
    expect(protocolFromSubject('Res: [inc-7] teste')).toBe(7);
    expect(protocolFromSubject('INC-42 sem colchetes')).toBeNull();
  });
});
