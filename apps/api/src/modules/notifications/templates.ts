/** Modelos de e-mail em pt-BR (texto e HTML). Todo valor dinâmico passa por escapeHtml. */

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface RenderedEmail {
  subject: string;
  text: string;
  html: string;
}

function layout(title: string, bodyHtml: string): string {
  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;background:#f8f9fb;font-family:'Segoe UI',Arial,sans-serif;color:#191c1e">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:32px 16px">
<table role="presentation" width="100%" style="max-width:560px;background:#ffffff;border:1px solid #bdc9c6;border-radius:12px">
<tr><td style="padding:24px 32px;border-bottom:1px solid #eceef0;font-weight:700;font-size:18px;color:#0e4e41">Osiris</td></tr>
<tr><td style="padding:24px 32px;font-size:14px;line-height:22px">${bodyHtml}</td></tr>
<tr><td style="padding:16px 32px;border-top:1px solid #eceef0;font-size:12px;color:#3e4947">Mensagem automática do Osiris. Se você não esperava este e-mail, ignore-o.</td></tr>
</table></td></tr></table></body></html>`;
}

function button(href: string, label: string): string {
  return `<p style="margin:24px 0"><a href="${escapeHtml(href)}" style="background:#0e4e41;color:#ffffff;text-decoration:none;padding:12px 20px;border-radius:8px;display:inline-block;font-weight:600">${escapeHtml(label)}</a></p>`;
}

/** H03: convite com link de ativação. */
export function inviteEmail(input: {
  name: string;
  link: string;
  expiresHours: number;
}): RenderedEmail {
  const subject = 'Seu acesso ao Osiris';
  const text = [
    `Olá, ${input.name}.`,
    '',
    'Você foi convidado para acessar o Osiris. Para ativar a conta e definir sua senha, abra o link:',
    input.link,
    '',
    `O link vale por ${input.expiresHours} horas. Se expirar, peça um novo convite a quem cadastrou você.`,
  ].join('\n');
  const html = layout(
    subject,
    `<p>Olá, ${escapeHtml(input.name)}.</p>
<p>Você foi convidado para acessar o Osiris. Para ativar a conta e definir sua senha, use o botão abaixo.</p>
${button(input.link, 'Ativar minha conta')}
<p style="font-size:12px;color:#3e4947">O link vale por ${input.expiresHours} horas. Se o botão não funcionar, copie este endereço no navegador:<br>${escapeHtml(input.link)}</p>`,
  );
  return { subject, text, html };
}

/** H02: código de recuperação de senha. */
export function passwordResetEmail(input: {
  name: string;
  code: string;
  minutes: number;
}): RenderedEmail {
  const subject = `Código para redefinir sua senha: ${input.code}`;
  const text = [
    `Olá, ${input.name}.`,
    '',
    `Seu código para redefinir a senha do Osiris é: ${input.code}`,
    '',
    `Ele vale por ${input.minutes} minutos e só pode ser usado uma vez.`,
    'Se não foi você que pediu, ignore este e-mail: sua senha continua a mesma.',
  ].join('\n');
  const html = layout(
    'Redefinir senha',
    `<p>Olá, ${escapeHtml(input.name)}.</p>
<p>Seu código para redefinir a senha do Osiris é:</p>
<p style="font-family:'Courier New',monospace;font-size:28px;letter-spacing:6px;font-weight:700;color:#0e4e41;margin:16px 0">${escapeHtml(input.code)}</p>
<p>Ele vale por ${input.minutes} minutos e só pode ser usado uma vez.</p>
<p style="font-size:12px;color:#3e4947">Se não foi você que pediu, ignore este e-mail: sua senha continua a mesma.</p>`,
  );
  return { subject, text, html };
}

/** Chamados (H13, H15): protocolo [INC-n] no assunto para a resposta por e-mail. */
export function ticketEmail(input: {
  protocol: string;
  ticketSubject: string;
  headline: string;
  name: string;
  intro: string;
  /** Mensagem citada (resposta, descrição ou motivo). */
  quote?: string | null;
  link: string;
  linkLabel: string;
}): RenderedEmail {
  const subject = `[${input.protocol}] ${input.headline}: ${input.ticketSubject}`;
  const text = [
    `Olá, ${input.name}.`,
    '',
    input.intro,
    ...(input.quote ? ['', ...input.quote.split('\n').map((line) => `> ${line}`)] : []),
    '',
    `${input.linkLabel}: ${input.link}`,
  ].join('\n');
  const quote = input.quote
    ? `<blockquote style="margin:16px 0;padding:12px 16px;background:#f2f4f6;border-left:4px solid #0e4e41;border-radius:4px;white-space:pre-wrap">${escapeHtml(input.quote)}</blockquote>`
    : '';
  const html = layout(
    subject,
    `<p style="font-family:'Courier New',monospace;font-size:12px;color:#3e4947;margin:0 0 8px">${escapeHtml(input.protocol)}</p>
<p style="font-size:16px;font-weight:600;margin:0 0 16px">${escapeHtml(input.ticketSubject)}</p>
<p>Olá, ${escapeHtml(input.name)}.</p>
<p>${escapeHtml(input.intro)}</p>
${quote}
${button(input.link, input.linkLabel)}`,
  );
  return { subject, text, html };
}

export interface ExpiryDigestItem {
  kind: 'Licença' | 'Garantia';
  label: string;
  client: string;
  /** dd/mm/aaaa */
  expiryDate: string;
  daysLeft: number;
  final: boolean;
  link: string;
}

function daysText(days: number): string {
  if (days === 0) return 'vence hoje';
  return days === 1 ? 'vence amanhã' : `vence em ${days} dias`;
}

/** H25: um e-mail por destinatário com a lista do dia (licenças e garantias). */
export function expiryDigestEmail(input: {
  name: string | null;
  items: readonly ExpiryDigestItem[];
  link: string;
}): RenderedEmail {
  const count = input.items.length;
  const subject =
    count === 1
      ? `Vencimento próximo: ${input.items[0]!.kind.toLowerCase()} ${input.items[0]!.label}`
      : `Vencimentos próximos: ${count} itens`;
  const greeting = input.name ? `Olá, ${input.name}.` : 'Olá.';
  const intro =
    'Estes itens estão perto do vencimento. Renove ou providencie a substituição a tempo.';
  const line = (i: ExpiryDigestItem) =>
    `${i.final ? '[Reforço] ' : ''}${i.kind} · ${i.label} · ${i.client} · ${i.expiryDate} (${daysText(i.daysLeft)})`;
  const text = [
    greeting,
    '',
    intro,
    '',
    ...input.items.map((i) => `- ${line(i)}\n  ${i.link}`),
    '',
    `Abrir o Osiris: ${input.link}`,
  ].join('\n');
  const rows = input.items
    .map(
      (i) => `<tr>
<td style="padding:8px 0;border-bottom:1px solid #eceef0;vertical-align:top">
<a href="${escapeHtml(i.link)}" style="color:#0e4e41;font-weight:600;text-decoration:none">${escapeHtml(i.label)}</a><br>
<span style="font-size:12px;color:#3e4947">${escapeHtml(i.kind)} · ${escapeHtml(i.client)}</span></td>
<td style="padding:8px 0 8px 12px;border-bottom:1px solid #eceef0;text-align:right;vertical-align:top;white-space:nowrap">
${escapeHtml(i.expiryDate)}<br><span style="font-size:12px;color:${i.final ? '#ba1a1a' : '#7a5900'};font-weight:600">${escapeHtml(daysText(i.daysLeft))}</span></td>
</tr>`,
    )
    .join('\n');
  const html = layout(
    subject,
    `<p>${escapeHtml(greeting)}</p>
<p>${escapeHtml(intro)}</p>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">${rows}</table>
${button(input.link, 'Abrir o Osiris')}`,
  );
  return { subject, text, html };
}

/** H27: pedido de aprovação de GMUD ao requisitante (link de uso único). */
export function changeApprovalEmail(input: {
  name: string;
  code: string;
  title: string;
  client: string;
  window: string;
  risk: string;
  owner: string;
  link: string;
}): RenderedEmail {
  const subject = `[${input.code}] Aprovação solicitada: ${input.title}`;
  const intro = `${input.owner} pede sua aprovação para uma mudança programada no ambiente de ${input.client}.`;
  const text = [
    `Olá, ${input.name}.`,
    '',
    intro,
    '',
    `Mudança: ${input.title}`,
    `Execução: ${input.window}`,
    `Risco: ${input.risk}`,
    '',
    `Aprovar ou recusar: ${input.link}`,
    'Você também encontra o pedido no portal do Osiris.',
  ].join('\n');
  const html = layout(
    subject,
    `<p style="font-family:'Courier New',monospace;font-size:12px;color:#3e4947;margin:0 0 8px">${escapeHtml(input.code)}</p>
<p style="font-size:16px;font-weight:600;margin:0 0 16px">${escapeHtml(input.title)}</p>
<p>Olá, ${escapeHtml(input.name)}.</p>
<p>${escapeHtml(intro)}</p>
<p style="margin:16px 0"><strong>Execução:</strong> ${escapeHtml(input.window)}<br><strong>Risco:</strong> ${escapeHtml(input.risk)}</p>
${button(input.link, 'Ver e responder')}
<p style="font-size:12px;color:#3e4947">Você também encontra o pedido no portal do Osiris.</p>`,
  );
  return { subject, text, html };
}
