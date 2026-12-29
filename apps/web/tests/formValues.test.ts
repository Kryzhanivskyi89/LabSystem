import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toDraft, toData } from '../src/components/RequestForm/formValues.ts';
import type { RequestForm } from '@lab/contracts';
const fixture = (): RequestForm => ({
  customer: { name: 'Вигаданий замовник', address: null, phoneFax: null, email: null },
  sampleList: 'Зразок А, Б',
  sampleCode: '0001-Т(А); 0002-Т(Б)',
  quantity: { value: 0, unit: 'г' },
  acceptanceAct: { number: '0', date: '2027-01-11' },
  packaging: { sealed: false, type: 'plastic' },
  purpose: 'Вигадана мета',
  objectsText: 'Об’єкт А',
  indicators: [
    { indicatorId: 'PA-01', selected: null, inScope: false, outOfScope: true },
    { indicatorId: 'PA-02', selected: true, inScope: null, outOfScope: false },
  ],
  review: {
    equipmentAvailable: false,
    resourcesAvailable: true,
    includeUncertainty: false,
    outsideScopeRequired: true,
    decisionRule: false,
    agreedWithCustomer: false,
    testingDate: null,
    resultsDueDate: '2027-01-12',
  },
  warnings: {
    w1: false,
    w3: true,
    w4: false,
    w2: false,
    w5: true,
    other: 'Перший рядок\nДругий рядок',
  },
  requestDate: '2027-01-12',
});
test('Редагування: нуль, false, null, код та перенесення рядків не губляться', () => {
  const f = fixture();
  assert.deepEqual(toData(toDraft(f)), f);
});
test('Десяткова кома, крапка, відсутній номер та порожні необов’язкові поля', () => {
  const d = toDraft(fixture());
  d.quantity.value = '0,75';
  d.acceptanceAct.number = '';
  d.warnings.other = '   ';
  d.customer.address = '';
  const f = toData(d);
  assert.equal(f.quantity.value, 0.75);
  assert.equal(f.acceptanceAct.number, null);
  assert.equal(f.warnings.other, null);
  assert.equal(f.customer.address, null);
  d.quantity.value = '.125';
  assert.equal(toData(d).quantity.value, 0.125);
});
test('Порожнє число і частково правильний текст не перетворюються на нуль або число', () => {
  const d = toDraft(fixture());
  for (const v of ['', ' ', '12abc', '1,2.3', 'Infinity', '0x12']) {
    d.quantity.value = v;
    assert.ok(Number.isNaN(toData(d).quantity.value), v);
  }
});
test('Номер акта зберігає косу риску, літери та початкові нулі', () => {
  const d = toDraft(fixture());
  for (const number of ['8/9', '08/09', '12abc', '0001']) {
    d.acceptanceAct.number = ' ' + number + ' ';
    const saved = toData(d);
    assert.equal(saved.acceptanceAct.number, number);
    assert.equal(
      toDraft({ ...fixture(), acceptanceAct: saved.acceptanceAct }).acceptanceAct.number,
      number,
    );
  }
  d.acceptanceAct.number = '  ';
  assert.equal(toData(d).acceptanceAct.number, null);
});
test('Малі та великі числа з БД проходять повторне редагування', () => {
  const f = fixture();
  for (const n of [1e-7, -1e-7, 1e21, Number.MIN_VALUE, Number.MAX_VALUE]) {
    f.quantity.value = n;
    f.acceptanceAct.number = String(n);
    assert.deepEqual(toData(toDraft(f)), f);
  }
});

test('Контакти можна заповнити, відкрити повторно та очистити окремо', () => {
  const draft = toDraft(fixture());
  assert.equal(draft.customer.phoneFax, '');
  assert.equal(draft.customer.email, '');
  draft.customer.phoneFax = ' 044 000 00 00 ';
  draft.customer.email = ' lab@example.org ';
  const saved = toData(draft);
  assert.equal(saved.customer.phoneFax, '044 000 00 00');
  assert.equal(saved.customer.email, 'lab@example.org');
  draft.customer.phoneFax = '';
  assert.equal(toData(draft).customer.phoneFax, null);
  assert.equal(toData(draft).customer.email, 'lab@example.org');
  draft.customer.email = '  ';
  assert.equal(toData(draft).customer.email, null);
});
