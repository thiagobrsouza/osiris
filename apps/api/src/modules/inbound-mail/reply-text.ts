/** Linhas que iniciam o trecho citado nos clientes de e-mail mais comuns. */
const QUOTE_HEADERS = [
  /^Em .+ escreveu:?\s*$/i,
  /^On .+ wrote:?\s*$/i,
  /^-{2,}\s*(Mensagem original|Original Message)\s*-{2,}/i,
  /^De:\s.+/i,
  /^From:\s.+/i,
  /^_{10,}$/,
];

/**
 * Tira o texto citado da resposta (H13): para no primeiro cabeçalho de citação
 * ("Em ... escreveu:") e descarta linhas iniciadas por ">".
 */
export function stripQuotedReply(text: string): string {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const kept: string[] = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i]!;
    const trimmed = line.trim();
    // Gmail quebra "Em ..., Fulano <x@y>\nescreveu:" em duas linhas.
    const joined = `${trimmed} ${(lines[i + 1] ?? '').trim()}`;
    if (QUOTE_HEADERS.some((re) => re.test(trimmed)) || /^Em .+ escreveu:?\s*$/i.test(joined))
      break;
    if (trimmed.startsWith('>')) continue;
    kept.push(line);
  }
  return kept.join('\n').trim();
}

/** Protocolo no assunto: "[INC-123]". */
export function protocolFromSubject(subject: string): number | null {
  const match = /\[INC-(\d{1,9})\]/i.exec(subject);
  return match ? Number(match[1]) : null;
}
