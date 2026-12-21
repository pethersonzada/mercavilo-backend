export function normalizeSearch(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().trim().replace(/\s+/g, ' ');
}

export function normalizeGtin(value: string): string | null {
  const gtin = value.trim();
  if (!/^(?:\d{8}|\d{12}|\d{13}|\d{14})$/.test(gtin) || /^0+$/.test(gtin)) {
    return null;
  }
  const digits = gtin.split('').map(Number);
  const check = digits.pop();
  let sum = 0;
  for (const [index, digit] of digits.reverse().entries()) {
    sum += digit * (index % 2 === 0 ? 3 : 1);
  }
  return (10 - (sum % 10)) % 10 === check ? gtin.padStart(14, '0') : null;
}
