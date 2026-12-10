const WEIGHTS_1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
const WEIGHTS_2 = [6, ...WEIGHTS_1];

function checkDigit(digits: number[], weights: number[]): number {
  const sum = digits.reduce((acc, digit, index) => acc + digit * weights[index]!, 0);
  const rest = sum % 11;
  return rest < 2 ? 0 : 11 - rest;
}

/** Mantém só os dígitos ("12.345.678/0001-95" → "12345678000195"). */
export function normalizeCnpj(value: string): string {
  return value.replace(/\D/g, '');
}

/** Valida tamanho e dígitos verificadores (H06). Recusa sequências repetidas. */
export function isValidCnpj(value: string): boolean {
  const cnpj = normalizeCnpj(value);
  if (!/^\d{14}$/.test(cnpj) || /^(\d)\1{13}$/.test(cnpj)) return false;
  const digits = [...cnpj].map(Number);
  const first = checkDigit(digits.slice(0, 12), WEIGHTS_1);
  const second = checkDigit([...digits.slice(0, 12), first], WEIGHTS_2);
  return digits[12] === first && digits[13] === second;
}

/** Completa 12 dígitos com os verificadores (usado nos dados de exemplo). */
export function withCnpjCheckDigits(base12: string): string {
  if (!/^\d{12}$/.test(base12)) throw new Error('Informe 12 dígitos.');
  const digits = [...base12].map(Number);
  const first = checkDigit(digits, WEIGHTS_1);
  const second = checkDigit([...digits, first], WEIGHTS_2);
  return `${base12}${first}${second}`;
}

export function formatCnpj(value: string): string {
  const c = normalizeCnpj(value);
  return c.length === 14
    ? `${c.slice(0, 2)}.${c.slice(2, 5)}.${c.slice(5, 8)}/${c.slice(8, 12)}-${c.slice(12)}`
    : value;
}
