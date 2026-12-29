import { createHash } from 'node:crypto';
import type { QueryFilter } from 'mongoose';
import type {
  Profile,
  RequestDetails,
  RequestForm,
  RequestSummary,
  SearchFilter,
} from '@lab/contracts';
import { LabRequest } from '../models/LabRequest.js';
import type { StoredRequest } from '../models/LabRequest.js';
import { getCatalog } from './catalog.js';
// Усі активні працівники однієї лабораторії бачать спільний реєстр. Єдина точка зміни політики.
export function requestScope(_profile: Profile): QueryFilter<StoredRequest> {
  return {};
}
export const validMarks = (f: RequestForm, formVersion: string, catalogVersion: string) => {
  const c = getCatalog(formVersion, catalogVersion);
  return (
    !!c &&
    f.indicators.length === c.items.length &&
    c.items.every((i) => f.indicators.some((m) => m.indicatorId === i.indicatorId))
  );
};
function canonical(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(canonical);
  if (v && typeof v === 'object')
    return Object.fromEntries(
      Object.entries(v)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([k, x]) => [k, canonical(x)]),
    );
  return v;
}
export const creationHash = (v: unknown) =>
  createHash('sha256')
    .update(JSON.stringify(canonical(v)))
    .digest('hex');
export function changedFields(a: unknown, b: unknown, path = ''): string[] {
  if (JSON.stringify(a) === JSON.stringify(b)) return [];
  if (Array.isArray(a) && Array.isArray(b) && a.length === b.length)
    return a.flatMap((x, i) => changedFields(x, b[i], `${path}.${i}`));
  if (
    a &&
    b &&
    typeof a === 'object' &&
    typeof b === 'object' &&
    !Array.isArray(a) &&
    !Array.isArray(b)
  ) {
    const aa = a as Record<string, unknown>,
      bb = b as Record<string, unknown>;
    return [...new Set([...Object.keys(aa), ...Object.keys(bb)])].flatMap((k) =>
      changedFields(aa[k], bb[k], path ? `${path}.${k}` : k),
    );
  }
  return [path];
}
type Row = Pick<
  StoredRequest,
  | 'formVersion'
  | 'catalogVersion'
  | 'form'
  | 'status'
  | 'version'
  | 'createdAt'
  | 'updatedAt'
  | 'createdBy'
  | 'updatedBy'
> & { _id: unknown };

type SummaryRow = Pick<StoredRequest, 'status' | 'version' | 'updatedAt'> & {
  _id: unknown;
  form: Pick<RequestForm, 'requestDate' | 'sampleList' | 'sampleCode' | 'quantity'> & {
    customer: Pick<RequestForm['customer'], 'name'>;
    acceptanceAct: RequestForm['acceptanceAct'];
  };
};
type SelectedRow = Pick<StoredRequest, 'formVersion' | 'catalogVersion'> & {
  _id: unknown;
  form: Pick<RequestForm, 'sampleCode' | 'indicators'> & {
    customer: Pick<RequestForm['customer'], 'name'>;
  };
};
type WithOptional<T, K extends keyof T> = Omit<T, K> & Partial<Pick<T, K>>;

type StoredForm = Omit<RequestForm, 'customer' | 'warnings' | 'indicators'> & {
  customer: WithOptional<RequestForm['customer'], 'phoneFax' | 'email'>;
  warnings: WithOptional<RequestForm['warnings'], 'w1' | 'w3' | 'w4'>;
  indicators: WithOptional<RequestForm['indicators'][number], 'outOfScope'>[];
};

// lean() оминає defaults Mongoose. Доповнюємо лише відсутні поля під час читання,
// не змінюючи запис, його версію або час оновлення. PUT перевіряє повну схему.
export function readStoredForm(form: StoredForm): RequestForm {
  const { customer, warnings, indicators } = form;
  return {
    ...form,
    acceptanceAct: {
      ...form.acceptanceAct,
      number: form.acceptanceAct.number?.toString() ?? null,
    },
    customer: {
      ...customer,
      phoneFax: customer.phoneFax ?? null,
      email: customer.email ?? null,
    },
    warnings: {
      ...warnings,
      w1: warnings.w1 ?? true,
      w3: warnings.w3 ?? true,
      w4: warnings.w4 ?? true,
    },
    indicators: indicators.map((mark) => ({ ...mark, outOfScope: mark.outOfScope ?? null })),
  };
}

export function details(r: Row): RequestDetails {
  return {
    id: String(r._id),
    formVersion: r.formVersion,
    catalogVersion: r.catalogVersion,
    form: readStoredForm(r.form),
    status: r.status,
    version: r.version,
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
    createdBy: r.createdBy,
    updatedBy: r.updatedBy,
  };
}
export function selectedModel(r: SelectedRow) {
  const c = getCatalog(r.formVersion, r.catalogVersion);
  return {
    id: String(r._id),
    customerName: r.form.customer.name,
    sampleCode: r.form.sampleCode,
    indicators:
      c?.items
        .filter((i) =>
          r.form.indicators.some((m) => m.indicatorId === i.indicatorId && m.selected === true),
        )
        .map((i) => ({ indicatorId: i.indicatorId, name: i.name })) ?? [],
  };
}
export async function selectedRequestById(profile: Profile, id: string) {
  const r = await LabRequest.findOne(
    { ...requestScope(profile), _id: id },
    {
      formVersion: 1,
      catalogVersion: 1,
      'form.customer.name': 1,
      'form.sampleCode': 1,
      'form.indicators': 1,
    },
  ).lean();
  return r ? selectedModel(r) : null;
}
export const summaryProjection = {
  'form.requestDate': 1,
  'form.acceptanceAct.number': 1,
  'form.acceptanceAct.date': 1,
  'form.customer.name': 1,
  'form.sampleList': 1,
  'form.sampleCode': 1,
  'form.quantity': 1,
  status: 1,
  version: 1,
  updatedAt: 1,
} as const;
export function summary(r: SummaryRow): RequestSummary {
  return {
    id: String(r._id),
    requestDate: r.form.requestDate,
    acceptanceActNumber: r.form.acceptanceAct.number?.toString() ?? null,
    acceptanceActDate: r.form.acceptanceAct.date,
    customerName: r.form.customer.name,
    sampleSummary: `${r.form.sampleList} · ${r.form.quantity.value} ${r.form.quantity.unit}`.slice(
      0,
      240,
    ),
    sampleCode: r.form.sampleCode,
    status: r.status,
    version: r.version,
    updatedAt: r.updatedAt.toISOString(),
  };
}
export function searchFilter(profile: Profile, f: SearchFilter): QueryFilter<StoredRequest> {
  const clauses: QueryFilter<StoredRequest>[] = [requestScope(profile)];
  if (f.status) clauses.push({ status: f.status });
  if (f.year)
    clauses.push({ 'form.requestDate': { $regex: `^${String(f.year).padStart(4, '0')}-` } });
  if (f.indicatorId)
    clauses.push({
      'form.indicators': { $elemMatch: { indicatorId: f.indicatorId, selected: true } },
    });
  const q = f.q?.trim();
  if (q) {
    const re = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    clauses.push({
      $or: [
        { 'form.customer.name': { $regex: re, $options: 'i' } },
        { 'form.sampleList': { $regex: re, $options: 'i' } },
        { 'form.sampleCode': { $regex: re, $options: 'i' } },
        { $expr: { $regexMatch: { input: { $toString: '$_id' }, regex: re, options: 'i' } } },
        {
          $expr: {
            $regexMatch: {
              input: {
                $convert: {
                  input: '$form.acceptanceAct.number',
                  to: 'string',
                  onNull: '',
                  onError: '',
                },
              },
              regex: re,
              options: 'i',
            },
          },
        },
      ],
    });
  }
  return { $and: clauses };
}
export async function listRequests(p: Profile, f: SearchFilter = {}) {
  const rows = await LabRequest.find(searchFilter(p, f), summaryProjection)
    .sort({ createdAt: -1, _id: -1 })
    .lean();
  return rows.map(summary);
}
