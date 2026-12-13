import type { RequestForm as Data } from '@lab/contracts';
export type Draft = Omit<
  Data,
  'quantity' | 'acceptanceAct' | 'review' | 'warnings' | 'customer'
> & {
  quantity: { value: string; unit: string };
  acceptanceAct: { number: string; date: string };
  review: Omit<Data['review'], 'testingDate' | 'resultsDueDate'> & {
    testingDate: string;
    resultsDueDate: string;
  };
  warnings: Omit<Data['warnings'], 'other'> & { other: string };
  customer: Record<keyof Data['customer'], string>;
};
// Збережені скінченні числа можуть бути представлені JS в експоненційному вигляді.
// Розгортаємо їх у десятковий запис, щоб повторне збереження не змінило значення.
function decimal(n: number): string {
  if (!Number.isFinite(n)) return '';
  const str = String(n);
  if (!/[eE]/.test(str)) return str;
  const [mantissa, exp] = str.split('e');
  const negative = mantissa!.startsWith('-');
  const [integer, fraction = ''] = mantissa!.replace(/^-/, '').split('.');
  const digits = integer! + fraction;
  const offset = integer!.length + Number(exp);
  const magnitude =
    offset <= 0
      ? '0.' + '0'.repeat(-offset) + digits
      : offset >= digits.length
        ? digits + '0'.repeat(offset - digits.length)
        : digits.slice(0, offset) + '.' + digits.slice(offset);
  return (negative ? '-' : '') + magnitude;
}
export function toDraft(f: Data): Draft {
  return {
    ...f,
    quantity: { value: decimal(f.quantity.value), unit: f.quantity.unit },
    acceptanceAct: {
      number: f.acceptanceAct.number === null ? '' : decimal(f.acceptanceAct.number),
      date: f.acceptanceAct.date,
    },
    customer: {
      name: f.customer.name,
      address: f.customer.address ?? '',
      phoneFax: f.customer.phoneFax ?? '',
      email: f.customer.email ?? '',
    },
    review: {
      ...f.review,
      testingDate: f.review.testingDate ?? '',
      resultsDueDate: f.review.resultsDueDate ?? '',
    },
    warnings: { ...f.warnings, other: f.warnings.other ?? '' },
  };
}
const nullable = (s: string) => (s.trim() ? s : null);
const num = (s: string) =>
  /^[+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+)$/.test(s.trim()) ? Number(s.trim().replace(',', '.')) : NaN;
export function toData(f: Draft) {
  return {
    ...f,
    quantity: { value: num(f.quantity.value), unit: f.quantity.unit },
    acceptanceAct: {
      number: f.acceptanceAct.number.trim() ? num(f.acceptanceAct.number) : null,
      date: f.acceptanceAct.date,
    },
    customer: {
      name: f.customer.name,
      address: nullable(f.customer.address),
      phoneFax: nullable(f.customer.phoneFax.trim()),
      email: nullable(f.customer.email.trim()),
    },
    review: {
      ...f.review,
      testingDate: nullable(f.review.testingDate),
      resultsDueDate: nullable(f.review.resultsDueDate),
    },
    warnings: { ...f.warnings, other: nullable(f.warnings.other) },
  };
}
