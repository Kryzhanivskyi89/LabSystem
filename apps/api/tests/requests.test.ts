import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import type { Server } from 'node:http';
import mongoose from 'mongoose';
import {
  catalogSchema,
  formSchema,
  initialForm,
  requestTitle,
  summarySchema,
  exportBundleSchema,
} from '@lab/contracts';
import { catalog, getCatalog } from '../src/services/catalog.js';
import {
  creationHash,
  validMarks,
  selectedModel,
  selectedRequestById,
  readStoredForm,
  changedFields,
} from '../src/services/requests.js';
import { createApp } from '../src/app.js';
import { User } from '../src/models/User.js';
import { Session } from '../src/models/Session.js';
import { LoginAttempt } from '../src/models/LoginAttempt.js';
import { LabRequest } from '../src/models/LabRequest.js';
import { initialUsers, initializeUsers } from '../src/services/users.js';
const makeForm = () => ({
  ...initialForm(catalog),
  customer: { name: 'Тестовий замовник А', address: null, phoneFax: null, email: null },
  sampleList: 'Зразок А, зразок Б',
  quantity: { value: 0.75, unit: 'л' as const },
  acceptanceAct: { number: null, date: '2027-01-11' },
  purpose: 'Тестове визначення',
  objectsText: 'Об’єкт А',
  sampleCode: '001-Т(А), 002-Т(Б)',
  requestDate: '2027-01-12',
});
test('Довідник, QR, повна форма, null/false та відмова невідомим полям', () => {
  assert.ok(catalogSchema.safeParse(catalog).success);
  assert.deepEqual(
    catalog.groups.map((g) => g.items.length),
    [16, 1, 12, 9],
  );
  assert.equal(new Set(catalog.items.map((i) => i.indicatorId)).size, 38);
  assert.equal(
    createHash('sha256')
      .update(Buffer.from(catalog.template.qr.split(',')[1]!, 'base64'))
      .digest('hex'),
    '4e87d6835afb5c03711f4de5c59e35606a6d84bd3341d205b71af2d7626d5bf7',
  );
  const f = makeForm();
  assert.equal(
    f.indicators.flatMap((i) => [i.selected, i.inScope, i.outOfScope]).filter((v) => v === null)
      .length,
    114,
  );
  assert.ok(formSchema.safeParse(f).success);
  assert.ok(!formSchema.safeParse({ ...f, sampleCode: undefined }).success);
  assert.equal(formSchema.parse(f).sampleCode, '001-Т(А), 002-Т(Б)');
  f.indicators[0]!.selected = false;
  assert.ok(formSchema.safeParse(f).success);
  assert.ok(!formSchema.safeParse({ ...f, requestDate: '2027-02-30' }).success);
  assert.ok(
    !formSchema.safeParse({ ...f, review: { ...f.review, includeUncertainty: 'false' } }).success,
  );
  assert.ok(!formSchema.safeParse({ ...f, status: 'todo' }).success);
  assert.ok(!formSchema.safeParse({ ...f, customer: { ...f.customer, name: '   ' } }).success);
  assert.ok(validMarks(f, catalog.formVersion, catalog.catalogVersion));
  f.indicators[0]!.indicatorId = 'PA-99';
  assert.ok(!validMarks(f, catalog.formVersion, catalog.catalogVersion));
  assert.equal(creationHash({ b: 1, a: 2 }), creationHash({ a: 2, b: 1 }));
});
test('Серверний мапер вибраних показників', () => {
  const f = makeForm();
  f.indicators[0]!.selected = true;
  f.indicators[1]!.selected = false;
  const row = {
    _id: '000000000000000000000001',
    form: f,
    formVersion: catalog.formVersion,
    catalogVersion: catalog.catalogVersion,
    status: 'todo' as const,
    version: 1,
    createdAt: new Date(),
    updatedAt: new Date(),
    createdBy: '000000000000000000000002',
    updatedBy: '000000000000000000000002',
    events: [],
    idempotencyKey: 'test',
    creationHash: 'test',
  };
  assert.deepEqual(Object.keys(selectedModel(row)), [
    'id',
    'customerName',
    'sampleCode',
    'indicators',
  ]);
  assert.equal(selectedModel(row).indicators.length, 1);
});
test('Заголовок відображає тільки номер акта, зокрема нуль і порожнє поле', () => {
  for (const version of ['f711-v2', 'f711-v3']) {
    const template = getCatalog(version, 'f711-c1')!.template;
    for (const [value, expected] of [
      ['', '—'],
      ['0', '0'],
      ['27', '27'],
      ['08/09', '08/09'],
    ] as const) {
      assert.equal(
        requestTitle(template.title, value).split('\n')[0],
        'ЗАПИТ НА ПРОВЕДЕННЯ ВИПРОБУВАНЬ реєстр. № ' + expected,
      );
    }
    assert.ok(!('staticWarningAnswers' in template));
  }
  assert.equal(getCatalog('f711-unknown', 'f711-c1'), null);
  assert.equal(getCatalog('f711-v2', 'unknown'), null);
});

test('Номери зі старих форм та нові текстові номери зберігаються без втрат', () => {
  const f = makeForm();
  const parse = (number: unknown) =>
    formSchema.parse({ ...f, acceptanceAct: { ...f.acceptanceAct, number } });
  for (const value of [0, 27, '08/09', '8/9', '0007']) {
    const form = parse(value);
    assert.equal(form.acceptanceAct.number, String(value));
    assert.equal(new LabRequest({ form }).form.acceptanceAct.number, String(value));
  }
  assert.equal(parse(null).acceptanceAct.number, null);
  for (const value of ['   ', '<div>', false, {}]) assert.throws(() => parse(value));
});

test('Контакти, відповіді й третя позначка мають окремі перевірки типів', () => {
  const form = makeForm();
  const { customer, warnings, indicators } = form;
  assert.deepEqual(warnings, { w1: true, w2: true, w3: true, w4: true, w5: true, other: null });
  for (const update of [{ email: 'test@example.org' }, { phoneFax: '+380 (44) 000-00-00' }]) {
    assert.ok(formSchema.safeParse({ ...form, customer: { ...customer, ...update } }).success);
  }
  for (const update of [
    { email: 'пошта' },
    { email: 'test@@example.org' },
    { phoneFax: 123 },
    { phoneFax: '<div>' },
  ]) {
    assert.equal(
      formSchema.safeParse({ ...form, customer: { ...customer, ...update } }).success,
      false,
    );
  }
  for (const key of ['w1', 'w3', 'w4']) {
    for (const invalid of [undefined, 'false', null]) {
      assert.equal(
        formSchema.safeParse({ ...form, warnings: { ...warnings, [key]: invalid } }).success,
        false,
      );
    }
  }
  assert.equal(
    formSchema.safeParse({
      ...form,
      indicators: indicators.map((i) => ({ ...i, outOfScope: 'true' })),
    }).success,
    false,
  );
  assert.equal(formSchema.safeParse({ ...form, requestNumber: 27 }).success, false);
});

function withoutNewFields(form: ReturnType<typeof makeForm>) {
  const { name, address } = form.customer;
  const { w2, w5, other } = form.warnings;
  return {
    ...form,
    customer: { name, address },
    warnings: { w2, w5, other },
    indicators: form.indicators.map(({ indicatorId, selected, inScope }) => ({
      indicatorId,
      selected,
      inScope,
    })),
  };
}

test('Сумісність старого запису без вигаданих змін у журналі', () => {
  const form = makeForm();
  form.warnings.w2 = false;
  form.indicators[0]!.inScope = false;
  const old = withoutNewFields(form);
  const restored = readStoredForm(old);
  assert.deepEqual(restored, form);
  assert.ok(!('email' in old.customer));
  assert.deepEqual(changedFields(restored, form), []);
  const changed = { ...form, warnings: { ...form.warnings, w1: false, w3: false, w4: false } };
  assert.deepEqual(readStoredForm(changed), changed);
  assert.deepEqual(changedFields(restored, changed), ['warnings.w1', 'warnings.w3', 'warnings.w4']);
});

const uri = process.env.AUTH_TEST_MONGODB_URI;
test(
  'MongoDB: створення, повтор, читання, права, пошук, конфлікт і журнал',
  { skip: !uri, timeout: 120000 },
  async () => {
    const dbName = `lab_requests_test_${randomBytes(10).toString('hex')}`;
    let server: Server | undefined;
    try {
      await mongoose.connect(uri!, { dbName, serverSelectionTimeoutMS: 10000 });
      await Promise.all([User.init(), Session.init(), LoginAttempt.init(), LabRequest.init()]);
      const passwords = new Map(
        initialUsers.map((u) => [u.login, randomBytes(24).toString('hex')]),
      );
      await initializeUsers(passwords);
      const origin = 'http://127.0.0.1:5173';
      server = createApp(() => true, {
        origin,
        secret: randomBytes(32).toString('hex'),
        secure: false,
      }).listen(0, '127.0.0.1');
      await once(server, 'listening');
      const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}/api`;
      function client() {
        const cookies = new Map<string, string>();
        async function call(
          path: string,
          method: string,
          body?: unknown,
          csrf?: string,
          key?: string,
        ) {
          const headers: Record<string, string> = {
            Origin: origin,
            Cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join('; '),
          };
          if (csrf) headers['X-CSRF-Token'] = csrf;
          if (key) headers['Idempotency-Key'] = key;
          if (body !== undefined) headers['Content-Type'] = 'application/json';
          const r = await fetch(base + path, {
            method,
            headers,
            body: body === undefined ? undefined : JSON.stringify(body),
          });
          for (const line of r.headers.getSetCookie()) {
            const pair = line.split(';')[0]!,
              at = pair.indexOf('='),
              k = pair.slice(0, at),
              v = pair.slice(at + 1);
            if (v) cookies.set(k, v);
            else cookies.delete(k);
          }
          return r;
        }
        return async (path: string, method = 'GET', body?: unknown, key?: string) => {
          if (method === 'GET') return call(path, method);
          const csrf = await call('/auth/csrf', 'GET');
          const { csrfToken } = (await csrf.json()) as { csrfToken: string };
          return call(path, method, body, csrfToken, key);
        };
      }
      const admin = client(),
        worker = client(),
        viewer = client();
      for (const [c, u] of [
        [admin, initialUsers[0]],
        [worker, initialUsers[1]],
        [viewer, initialUsers[2]],
      ] as const)
        assert.equal(
          (await c('/auth/login', 'POST', { login: u.login, password: passwords.get(u.login) }))
            .status,
          200,
        );
      const f = makeForm();
      const payload = {
        formVersion: catalog.formVersion,
        catalogVersion: catalog.catalogVersion,
        form: f,
      };
      const key = randomBytes(20).toString('hex');
      assert.equal((await viewer('/requests', 'POST', payload, key)).status, 403);
      const created = await worker('/requests', 'POST', payload, key);
      assert.equal(created.status, 201);
      const d = (await created.json()) as { id: string; version: number };
      assert.equal((await worker('/requests', 'POST', payload, key)).status, 200);
      assert.equal(await LabRequest.countDocuments(), 1);
      assert.equal(
        (
          await worker(
            '/requests',
            'POST',
            { ...payload, form: { ...f, sampleCode: 'інший' } },
            key,
          )
        ).status,
        409,
      );
      const edit = {
        ...structuredClone(f),
        customer: { ...f.customer, phoneFax: '+380 44 000 00 00', email: 'lab@example.org' },
        acceptanceAct: { ...f.acceptanceAct, number: '08/09' },
        warnings: { ...f.warnings, w1: false, w3: false, w4: false },
        sampleCode: '0001-Т(А)',
        packaging: { ...f.packaging, sealed: false },
      };
      edit.indicators[0]!.inScope = true;
      edit.indicators[0]!.outOfScope = true;
      edit.indicators[1]!.outOfScope = false;
      const invalidEdit = { ...edit, customer: { ...edit.customer, email: 'broken-email' } };
      assert.equal(
        (await worker(`/requests/${d.id}`, 'PUT', { expectedVersion: 1, form: invalidEdit }))
          .status,
        422,
      );
      edit.indicators[0]!.selected = true;
      edit.indicators[1]!.selected = false;
      const upd = await worker(`/requests/${d.id}`, 'PUT', { expectedVersion: 1, form: edit });
      assert.equal(upd.status, 200);
      const saved = await viewer(`/requests/${d.id}`);
      const result = (await saved.json()) as { form: typeof edit };
      assert.deepEqual(result.form, edit);
      assert.equal(
        (await worker(`/requests/${d.id}`, 'PUT', { expectedVersion: 1, form: edit })).status,
        409,
      );
      const matches = await worker('/requests/search', 'POST', {
        q: '0001-т(а)',
        indicatorId: edit.indicators[0]!.indicatorId,
      });
      assert.equal(((await matches.json()) as unknown[]).length, 1);
      const miss = await worker('/requests/search', 'POST', {
        indicatorId: edit.indicators[1]!.indicatorId,
      });
      assert.equal(((await miss.json()) as unknown[]).length, 0);
      const list = await viewer('/requests');
      assert.equal(list.status, 200);
      const summaries = (await list.json()) as {
        id: string;
        status: string;
        version: number;
        form?: unknown;
      }[];
      assert.equal(summaries.length, 1);
      assert.equal(summaries[0]?.id, d.id);
      assert.equal(summaries[0]?.form, undefined);
      const card = summarySchema.parse(summaries[0]);
      assert.equal(card.acceptanceActNumber, '08/09');
      const byAct = await viewer('/requests/search', 'POST', { q: '08/09' });
      assert.deepEqual(await byAct.json(), summaries);
      assert.equal(card.acceptanceActDate, '2027-01-11');
      assert.equal(card.requestDate, '2027-01-12');
      assert.ok(!JSON.stringify(summaries).includes(edit.customer.email));
      assert.equal(
        (await viewer(`/requests/${d.id}/status`, 'PATCH', { expectedVersion: 2, status: 'done' }))
          .status,
        403,
      );
      assert.equal(
        (await worker(`/requests/${d.id}/status`, 'PATCH', { expectedVersion: 2, status: 'done' }))
          .status,
        200,
      );
      assert.equal(
        (await admin(`/requests/${d.id}/status`, 'PATCH', { expectedVersion: 2, status: 'todo' }))
          .status,
        409,
      );
      const after = (await (await viewer('/requests')).json()) as {
        id: string;
        status: string;
        version: number;
      }[];
      assert.equal(after[0]?.status, 'done');
      assert.equal(after[0]?.version, 3);
      const filtered = (await (
        await viewer('/requests/search', 'POST', { status: 'done', year: 2027, q: '0001-т(а)' })
      ).json()) as unknown[];
      assert.equal(filtered.length, 1);
      const reset = (await (await viewer('/requests')).json()) as unknown[];
      assert.equal(reset.length, 1);
      const workerUser = await User.findOne({ login: 'lab_worker' });
      assert.ok(workerUser);
      const projection = await selectedRequestById(
        { id: String(workerUser._id), login: 'lab_worker', role: 'worker', permissions: [] },
        d.id,
      );
      assert.equal(projection?.id, d.id);
      assert.equal(projection?.sampleCode, edit.sampleCode);
      assert.equal(projection?.indicators.length, 1);
      assert.equal((await LabRequest.findById(d.id))?.events.length, 3);
      const exportPath = '/admin/requests/export';
      assert.equal((await worker(exportPath, 'POST', { mode: 'all' })).status, 403);
      assert.equal((await viewer(exportPath, 'POST', { mode: 'all' })).status, 403);
      const exported = await admin(exportPath, 'POST', { mode: 'all' });
      assert.equal(exported.status, 200);
      assert.match(exported.headers.get('content-disposition') ?? '', /attachment/);
      const bundle = (await exported.json()) as {
        count: number;
        requests: Array<{
          form: typeof edit;
          events: unknown[];
          idempotencyKey?: unknown;
          creationHash?: unknown;
        }>;
      };
      const parsed = exportBundleSchema.parse(bundle);
      assert.equal(parsed.schemaVersion, 2);
      const changes = parsed.requests[0]!.events[1]!.fields;
      for (const path of [
        'customer.email',
        'customer.phoneFax',
        'warnings.w1',
        'warnings.w3',
        'warnings.w4',
        'indicators.0.outOfScope',
        'indicators.1.outOfScope',
      ]) {
        assert.ok(changes.includes(path), path);
      }
      assert.equal(bundle.count, 1);
      assert.deepEqual(bundle.requests[0]?.form, edit);
      assert.equal(bundle.requests[0]?.events.length, 3);
      assert.equal(bundle.requests[0]?.idempotencyKey, undefined);
      assert.equal(bundle.requests[0]?.creationHash, undefined);
      assert.equal((await admin(exportPath, 'POST', { mode: 'ids', ids: [d.id] })).status, 200);
      assert.equal(
        (await admin(exportPath, 'POST', { mode: 'all', projection: { passwordHash: 1 } })).status,
        422,
      );
      // Запис попереднього випуску без нових полів. Вставка напряму обходить defaults Mongoose.
      const original = await LabRequest.findById(d.id).lean().orFail();
      const { _id, ...metadata } = original;
      const legacyForm = withoutNewFields(f);
      const restored = { ...f, acceptanceAct: { ...f.acceptanceAct, number: '27' } };
      const legacy = {
        ...metadata,
        formVersion: 'f711-v2',
        form: { ...legacyForm, acceptanceAct: { ...f.acceptanceAct, number: 27 } },
        idempotencyKey: randomBytes(20).toString('hex'),
      };
      const collection = mongoose.connection.db!.collection(LabRequest.collection.name);
      const { insertedId } = await collection.insertOne(legacy);
      const path = `/requests/${insertedId}`;
      const oldDetails = (await (await viewer(path)).json()) as {
        form: typeof restored;
        version: number;
      };
      assert.deepEqual(oldDetails.form, restored);
      const legacyCards = (await (await viewer('/requests')).json()) as unknown[];
      const cards = legacyCards.map((item) => summarySchema.parse(item));
      assert.equal(cards.find((item) => item.id === String(insertedId))?.acceptanceActNumber, '27');
      const mixed = exportBundleSchema.parse(
        await (await admin(exportPath, 'POST', { mode: 'all' })).json(),
      );
      assert.equal(mixed.count, 2);
      assert.equal(mixed.catalogs.length, 2);
      assert.deepEqual(mixed.requests.find((r) => r.id === String(insertedId))?.form, restored);
      assert.equal(
        await collection.countDocuments({
          _id: insertedId,
          'form.acceptanceAct.number': 27,
          'form.warnings.w1': { $exists: false },
        }),
        1,
      );
      const touched = { ...oldDetails.form, warnings: { ...f.warnings, w3: false } };
      assert.equal(
        (await worker(path, 'PUT', { expectedVersion: oldDetails.version, form: touched })).status,
        200,
      );
      const persisted = await LabRequest.findById(insertedId).lean().orFail();
      assert.deepEqual(persisted.form, touched);
      assert.deepEqual(persisted.events.at(-1)?.fields, ['warnings.w3']);
      assert.equal(persisted.formVersion, 'f711-v2');
      assert.equal(
        (await worker(path, 'PUT', { expectedVersion: persisted.version, form: legacy.form }))
          .status,
        422,
      );
    } finally {
      try {
        if (server)
          await new Promise<void>((resolve, reject) =>
            server!.close((e) => (e ? reject(e) : resolve())),
          );
        if (mongoose.connection.name === dbName) await mongoose.connection.dropDatabase();
      } finally {
        await mongoose.disconnect();
      }
    }
  },
);
