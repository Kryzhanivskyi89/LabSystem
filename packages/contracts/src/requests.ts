import { z } from 'zod';
import { idSchema } from './auth.js';
export const statuses = ['todo', 'inProgress', 'done'] as const;
export const statusSchema = z.enum(statuses);
export type Status = z.infer<typeof statusSchema>;
export const statusLabels: Record<Status, string> = {
  todo: 'Заплановано',
  inProgress: 'В процесі',
  done: 'Завершено',
};
export const units = ['кг', 'г', 'мл', 'л', 'шт'] as const;
export const packagingTypes = [
  'paper',
  'polyethylene',
  'fabric',
  'vacuum',
  'plastic',
  'glass',
  'other',
] as const;
export const packagingLabels: Record<(typeof packagingTypes)[number], string> = {
  paper: 'паперовий',
  polyethylene: 'поліетиленовий',
  fabric: 'тканинний',
  vacuum: 'вакуумний',
  plastic: 'пластикова',
  glass: 'скляна тара',
  other: 'інший',
};
export const reviewLabels = {
  equipmentAvailable: 'Наявність обладнання',
  resourcesAvailable:
    'Наявність ресурсів (фізичні, інформаційні, людські ресурси, необхідна кваліфікація)',
  includeUncertainty: 'Вказувати в протоколі невизначеність',
  outsideScopeRequired: 'Потреба у визначенні показників, які не входять до СА',
  decisionRule: 'Правило прийняття рішення',
  agreedWithCustomer: 'Узгодження робіт із замовником',
} as const;
const text = (max = 10000) =>
  z
    .string()
    .max(max, `Максимум ${max} символів`)
    .refine((v) => v.trim().length > 0, 'Заповніть поле')
    .refine((v) => !/<\/?[a-zA-Z][^>]*>/.test(v), 'HTML не дозволено');
export const dateSchema = z
  .string()
  .refine(
    (s) =>
      /^\d{4}-\d{2}-\d{2}$/.test(s) &&
      !s.startsWith('0000') &&
      Number.isFinite(Date.parse(s + 'T00:00:00Z')) &&
      new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s,
    'Некоректна дата',
  );
const mark = z
  .object({
    indicatorId: z.string().regex(/^(PA|BP|SO|PL)-\d{2}$/),
    selected: z.boolean().nullable(),
    inScope: z.boolean().nullable(),
    outOfScope: z.boolean().nullable(),
  })
  .strict();
// Старі записи містять числа. Нові номери можуть містити косу риску та початкові нулі.
const actNumberSchema = z
  .union([text(), z.number().finite()])
  .transform((v) => String(v).trim())
  .nullable();
export const formSchema = z
  .object({
    customer: z.strictObject({
      name: text(500),
      address: text(2000).nullable(),
      phoneFax: text(100).nullable(),
      email: z
        .email('Введіть коректну адресу електронної пошти.')
        .max(254, 'Максимум 254 символи')
        .nullable(),
    }),
    sampleList: text(),
    quantity: z.object({ value: z.number().finite(), unit: z.enum(units) }).strict(),
    acceptanceAct: z.object({ number: actNumberSchema, date: dateSchema }).strict(),
    packaging: z.object({ sealed: z.boolean(), type: z.enum(packagingTypes) }).strict(),
    purpose: text(),
    objectsText: text(),
    sampleCode: text(),
    indicators: z
      .array(mark)
      .length(38)
      .refine((a) => new Set(a.map((x) => x.indicatorId)).size === a.length, 'Повтор ID показника'),
    review: z
      .object({
        equipmentAvailable: z.boolean(),
        resourcesAvailable: z.boolean(),
        includeUncertainty: z.boolean(),
        outsideScopeRequired: z.boolean(),
        decisionRule: z.boolean(),
        testingDate: dateSchema.nullable(),
        resultsDueDate: dateSchema.nullable(),
        agreedWithCustomer: z.boolean(),
      })
      .strict(),
    warnings: z
      .object({
        w1: z.boolean(),
        w2: z.boolean(),
        w3: z.boolean(),
        w4: z.boolean(),
        w5: z.boolean(),
        other: z
          .string()
          .max(10000)
          .refine((v) => v.trim().length > 0 && !/<\/?[a-zA-Z][^>]*>/.test(v), 'Некоректний текст')
          .nullable(),
      })
      .strict(),
    requestDate: dateSchema,
  })
  .strict();
export type RequestForm = z.infer<typeof formSchema>;
export const createSchema = z
  .object({ formVersion: z.string(), catalogVersion: z.string(), form: formSchema })
  .strict();
export const versionSchema = z.number().int().min(1);
export const updateSchema = z.object({ expectedVersion: versionSchema, form: formSchema }).strict();
export const changeStatusSchema = z
  .object({ expectedVersion: versionSchema, status: statusSchema })
  .strict();
export const searchSchema = z
  .object({
    q: z.string().max(200).optional(),
    status: statusSchema.optional(),
    year: z.number().int().min(1).max(9999).optional(),
    indicatorId: z
      .string()
      .regex(/^(PA|BP|SO|PL)-\d{2}$/)
      .optional(),
  })
  .strict();
export type SearchFilter = z.infer<typeof searchSchema>;
export const summarySchema = z
  .object({
    id: idSchema,
    requestDate: dateSchema,
    acceptanceActNumber: actNumberSchema,
    acceptanceActDate: dateSchema,
    customerName: z.string(),
    sampleSummary: z.string(),
    sampleCode: z.string(),
    status: statusSchema,
    version: versionSchema,
    updatedAt: z.string(),
  })
  .strict();
export type RequestSummary = z.infer<typeof summarySchema>;
export const detailsSchema = z
  .object({
    id: idSchema,
    formVersion: z.string(),
    catalogVersion: z.string(),
    form: formSchema,
    status: statusSchema,
    version: versionSchema,
    createdAt: z.string(),
    updatedAt: z.string(),
    createdBy: idSchema,
    updatedBy: idSchema,
  })
  .strict();
export type RequestDetails = z.infer<typeof detailsSchema>;
export const statusResultSchema = z
  .object({ id: idSchema, status: statusSchema, version: versionSchema, updatedAt: z.string() })
  .strict();
export const summaryListSchema = z.array(summarySchema);
const itemSchema = z
  .object({
    indicatorId: z.string(),
    row: z.number(),
    name: z.string(),
    method: z.string(),
    outside: z.string(),
    unit: z.string(),
  })
  .strict();
export const catalogSchema = z
  .object({
    formVersion: z.string(),
    catalogVersion: z.string(),
    template: z
      .object({
        code: z.string(),
        title: z.string(),
        subtitle: z.string(),
        indicatorHeading: z.string(),
        reviewHeading: z.string(),
        warningsHeading: z.string(),
        otherLabel: z.string(),
        signatures: z.tuple([z.string(), z.string()]),
        columns: z.array(z.string()).length(6),
        packaging: z
          .array(z.object({ value: z.enum(packagingTypes), label: z.string() }).strict())
          .length(7),
        quantityUnits: z.array(z.enum(units)).length(5),
        note: z.string(),
        warnings: z.record(z.string(), z.string()),
        qr: z.string(),
      })
      .strict(),
    groups: z.array(z.object({ name: z.string(), items: z.array(itemSchema) }).strict()),
    items: z.array(itemSchema),
  })
  .strict();
export type Catalog = z.infer<typeof catalogSchema>;
export function initialForm(c: Catalog): RequestForm {
  return {
    customer: { name: '', address: null, phoneFax: null, email: null },
    sampleList: '',
    quantity: { value: NaN, unit: '' as RequestForm['quantity']['unit'] },
    acceptanceAct: { number: null, date: '' },
    packaging: { sealed: true, type: 'plastic' },
    purpose: '',
    objectsText: '',
    sampleCode: '',
    indicators: c.items.map((i) => ({
      indicatorId: i.indicatorId,
      selected: null,
      inScope: null,
      outOfScope: null,
    })),
    review: {
      equipmentAvailable: true,
      resourcesAvailable: true,
      includeUncertainty: false,
      outsideScopeRequired: true,
      decisionRule: false,
      testingDate: null,
      resultsDueDate: null,
      agreedWithCustomer: true,
    },
    warnings: { w1: true, w2: true, w3: true, w4: true, w5: true, other: null },
    requestDate: '',
  };
}
// Номер реєстрації виводимо з акта, щоб у документа не було двох незалежних номерів.
export function requestTitle(template: string, actNumber: string): string {
  return template.replace('{actNumber}', () => actNumber.trim() || '—');
}

export const formatDate = (s: string | null) => (s ? s.split('-').reverse().join('.') : '');

// Експорт усіх записів, явно вибраних ID або результатів чинного фільтра.
export const exportRequestSchema = z.union([
  z.object({ mode: z.literal('all') }).strict(),
  z
    .object({
      mode: z.literal('ids'),
      ids: z
        .array(idSchema)
        .min(1)
        .max(10000)
        .refine((a) => new Set(a).size === a.length),
    })
    .strict(),
  z.object({ mode: z.literal('filter'), filter: searchSchema }).strict(),
]);
export type ExportRequest = z.infer<typeof exportRequestSchema>;
export const exportEventSchema = z
  .object({
    type: z.enum(['created', 'updated', 'statusChanged']),
    actor: idSchema,
    at: z.string(),
    version: versionSchema,
    fields: z.array(z.string()),
    previousStatus: statusSchema.optional(),
    newStatus: statusSchema.optional(),
  })
  .strict();
export const exportBundleSchema = z
  .object({
    schemaVersion: z.literal(2),
    exportedAt: z.string(),
    count: z.number().int().nonnegative(),
    catalogs: z.array(catalogSchema),
    requests: z.array(detailsSchema.extend({ events: z.array(exportEventSchema) })),
  })
  .strict()
  .refine((v) => v.count === v.requests.length);
