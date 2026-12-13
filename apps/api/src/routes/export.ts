import { Router } from 'express';
import { exportRequestSchema, exportBundleSchema } from '@lab/contracts';
import type { QueryFilter } from 'mongoose';
import type { StoredRequest } from '../models/LabRequest.js';
import type { Catalog } from '@lab/contracts';
import { LabRequest } from '../models/LabRequest.js';
import { catalog, getCatalog } from '../services/catalog.js';
import { details, requestScope, searchFilter } from '../services/requests.js';
import { currentProfile, requirePermission, reject } from '../middleware/auth.js';
export const exportRouter = Router();
exportRouter.post('/', requirePermission('requests.export'), async (req, res) => {
  const parsed = exportRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    reject(res, 422, 'VALIDATION_ERROR', 'Перевірте параметри експорту.');
    return;
  }
  const p = parsed.data,
    profile = currentProfile(res);
  if (
    p.mode === 'filter' &&
    p.filter.indicatorId &&
    !catalog.items.some((i) => i.indicatorId === p.filter.indicatorId)
  ) {
    reject(res, 422, 'VALIDATION_ERROR', 'Невідомий показник.');
    return;
  }
  const filter: QueryFilter<StoredRequest> =
    p.mode === 'filter'
      ? searchFilter(profile, p.filter)
      : p.mode === 'ids'
        ? { $and: [requestScope(profile), { _id: { $in: p.ids } }] }
        : requestScope(profile);
  const rows = await LabRequest.find(filter, {
    _id: 1,
    formVersion: 1,
    catalogVersion: 1,
    form: 1,
    status: 1,
    version: 1,
    createdAt: 1,
    updatedAt: 1,
    createdBy: 1,
    updatedBy: 1,
    events: 1,
  })
    .sort({ _id: 1 })
    .lean();
  if (p.mode === 'ids' && rows.length !== p.ids.length) {
    reject(res, 404, 'NOT_FOUND', 'Один або кілька запитів недоступні.');
    return;
  }
  const catalogs = new Map<string, Catalog>();
  const requests = rows.map((r) => {
    const c = getCatalog(r.formVersion, r.catalogVersion);
    if (!c) throw new Error('Невідома редакція довідника.');
    catalogs.set(JSON.stringify([r.formVersion, r.catalogVersion]), c);
    return {
      ...details(r),
      events: r.events.map((e) => ({
        type: e.type,
        actor: e.actor,
        at: new Date(e.at).toISOString(),
        version: e.version,
        fields: e.fields,
        ...(e.previousStatus ? { previousStatus: e.previousStatus } : {}),
        ...(e.newStatus ? { newStatus: e.newStatus } : {}),
      })),
    };
  });
  const exportedAt = new Date().toISOString();
  const bundle = exportBundleSchema.parse({
    schemaVersion: 2,
    exportedAt,
    count: requests.length,
    catalogs: [...catalogs.values()],
    requests,
  });
  res.set(
    'Content-Disposition',
    `attachment; filename="lab-requests-${exportedAt.slice(0, 10)}.json"`,
  );
  res.type('application/json').send(JSON.stringify(bundle, null, 2));
});
