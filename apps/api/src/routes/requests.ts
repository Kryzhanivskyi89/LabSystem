import { Router } from 'express';
import type { Response } from 'express';
import {
  createSchema,
  updateSchema,
  changeStatusSchema,
  searchSchema,
  idSchema,
} from '@lab/contracts';
import { catalog, getCatalog } from '../services/catalog.js';
import { LabRequest } from '../models/LabRequest.js';
import { currentProfile, requirePermission, reject } from '../middleware/auth.js';
import {
  creationHash,
  details,
  validMarks,
  listRequests,
  requestScope,
  changedFields,
  readStoredForm,
} from '../services/requests.js';
import type { ZodError } from 'zod';
function invalid(res: Response, error?: ZodError) {
  const fieldErrors: Record<string, string[]> = {};
  for (const i of error?.issues ?? []) {
    const path = i.path.join('.').replace(/^form\./, '');
    (fieldErrors[path] ??= []).push('Перевірте значення поля.');
  }
  res
    .status(422)
    .json({ code: 'VALIDATION_ERROR', message: 'Перевірте введені дані.', fieldErrors });
}
const missing = (res: Response) => reject(res, 404, 'NOT_FOUND', 'Запит не знайдено.');
const conflict = (res: Response) =>
  reject(res, 409, 'VERSION_CONFLICT', 'Інший працівник уже зберіг зміни. Порівняйте версії.');
export const catalogRouter = Router();
catalogRouter.get('/', requirePermission('requests.read'), (req, res) => {
  const { formVersion, catalogVersion } = req.query;
  if (formVersion === undefined && catalogVersion === undefined) {
    res.json(catalog);
    return;
  }
  const c =
    typeof formVersion === 'string' &&
    typeof catalogVersion === 'string' &&
    getCatalog(formVersion, catalogVersion);
  if (!c) {
    missing(res);
    return;
  }
  res.json(c);
});
export const requestsRouter = Router();
requestsRouter.get('/', requirePermission('requests.read'), async (_req, res) => {
  res.json(await listRequests(currentProfile(res)));
});
requestsRouter.post('/search', requirePermission('requests.read'), async (req, res) => {
  const p = searchSchema.safeParse(req.body);
  if (!p.success) {
    invalid(res, p.error);
    return;
  }
  if (p.data.indicatorId && !catalog.items.some((i) => i.indicatorId === p.data.indicatorId)) {
    invalid(res);
    return;
  }
  res.json(await listRequests(currentProfile(res), p.data));
});
requestsRouter.post('/', requirePermission('requests.create'), async (req, res) => {
  const p = createSchema.safeParse(req.body);
  const key = req.get('Idempotency-Key') ?? '';
  if (!p.success) {
    invalid(res, p.error);
    return;
  }
  if (!/^[a-zA-Z0-9_-]{16,128}$/.test(key)) {
    invalid(res);
    return;
  }
  const actor = currentProfile(res).id;
  const hash = creationHash(p.data);
  const lookup = { ...requestScope(currentProfile(res)), createdBy: actor, idempotencyKey: key };
  const existing = await LabRequest.findOne(lookup).lean();
  const repeat = (r: NonNullable<typeof existing>) => {
    if (r.creationHash !== hash)
      reject(res, 409, 'IDEMPOTENCY_CONFLICT', 'Цей ключ уже використано з іншими даними.');
    else res.json(details(r));
  };
  if (existing) {
    repeat(existing);
    return;
  }
  const { formVersion, catalogVersion, form } = p.data;
  if (formVersion !== catalog.formVersion || catalogVersion !== catalog.catalogVersion) {
    reject(res, 409, 'CATALOG_CHANGED', 'Версію бланка змінено.');
    return;
  }
  if (!validMarks(form, formVersion, catalogVersion)) {
    invalid(res);
    return;
  }
  try {
    const r = await LabRequest.create({
      ...p.data,
      status: 'todo',
      version: 1,
      createdBy: actor,
      updatedBy: actor,
      idempotencyKey: key,
      creationHash: hash,
      events: [{ type: 'created', actor, at: new Date(), version: 1, fields: [] }],
    });
    res.status(201).json(details(r.toObject()));
  } catch (e) {
    if ((e as { code?: number }).code !== 11000) throw e;
    const r = await LabRequest.findOne(lookup).lean();
    if (!r) throw e;
    repeat(r);
  }
});
requestsRouter.get('/:id', requirePermission('requests.read'), async (req, res) => {
  if (!idSchema.safeParse(req.params.id).success) {
    missing(res);
    return;
  }
  const r = await LabRequest.findOne({
    ...requestScope(currentProfile(res)),
    _id: req.params.id,
  }).lean();
  if (!r) {
    missing(res);
    return;
  }
  res.json(details(r));
});
requestsRouter.put('/:id', requirePermission('requests.update'), async (req, res) => {
  const p = updateSchema.safeParse(req.body);
  if (!p.success) {
    invalid(res, p.error);
    return;
  }
  if (!idSchema.safeParse(req.params.id).success) {
    missing(res);
    return;
  }
  const profile = currentProfile(res);
  const filter = { ...requestScope(profile), _id: req.params.id };
  const old = await LabRequest.findOne(filter).lean();
  if (!old) {
    missing(res);
    return;
  }
  if (!validMarks(p.data.form, old.formVersion, old.catalogVersion)) {
    invalid(res);
    return;
  }
  if (old.version !== p.data.expectedVersion) {
    conflict(res);
    return;
  }
  if (old.events.length >= 500) {
    reject(res, 409, 'EVENT_LIMIT', 'Досягнуто межі журналу змін. Зверніться до адміністратора.');
    return;
  }
  const r = await LabRequest.findOneAndUpdate(
    { ...filter, version: p.data.expectedVersion },
    {
      $set: { form: p.data.form, updatedBy: profile.id },
      $inc: { version: 1 },
      $push: {
        events: {
          $each: [
            {
              type: 'updated',
              actor: profile.id,
              at: new Date(),
              version: p.data.expectedVersion + 1,
              fields: changedFields(readStoredForm(old.form), p.data.form),
            },
          ],
        },
      },
    },
    { returnDocument: 'after', runValidators: true },
  ).lean();
  if (!r) {
    conflict(res);
    return;
  }
  res.json(details(r));
});
requestsRouter.patch(
  '/:id/status',
  requirePermission('requests.changeStatus'),
  async (req, res) => {
    const p = changeStatusSchema.safeParse(req.body);
    if (!p.success) {
      invalid(res, p.error);
      return;
    }
    if (!idSchema.safeParse(req.params.id).success) {
      missing(res);
      return;
    }
    const profile = currentProfile(res);
    const filter = { ...requestScope(profile), _id: req.params.id };
    const old = await LabRequest.findOne(filter).lean();
    if (!old) {
      missing(res);
      return;
    }
    if (old.version !== p.data.expectedVersion) {
      conflict(res);
      return;
    }
    if (old.events.length >= 500) {
      reject(res, 409, 'EVENT_LIMIT', 'Досягнуто межі журналу змін. Зверніться до адміністратора.');
      return;
    }
    const r = await LabRequest.findOneAndUpdate(
      { ...filter, version: p.data.expectedVersion },
      {
        $set: { status: p.data.status, updatedBy: profile.id },
        $inc: { version: 1 },
        $push: {
          events: {
            $each: [
              {
                type: 'statusChanged',
                actor: profile.id,
                at: new Date(),
                version: p.data.expectedVersion + 1,
                fields: ['status'],
                previousStatus: old.status,
                newStatus: p.data.status,
              },
            ],
          },
        },
      },
      { returnDocument: 'after', runValidators: true },
    ).lean();
    if (!r) {
      conflict(res);
      return;
    }
    res.json({
      id: String(r._id),
      status: r.status,
      version: r.version,
      updatedAt: r.updatedAt.toISOString(),
    });
  },
);
