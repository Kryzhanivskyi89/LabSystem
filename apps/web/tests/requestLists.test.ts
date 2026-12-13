import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  boardRows,
  emptyFilters,
  toSearchFilter,
  withConfirmedStatus,
} from '../src/services/requestLists.ts';
import type { RequestSummary } from '@lab/contracts';
const row = (id: string): RequestSummary => ({
  id,
  requestDate: '2027-01-12',
  acceptanceActNumber: null,
  acceptanceActDate: '2027-01-11',
  customerName: 'Тест',
  sampleSummary: 'Зразок А, Б',
  sampleCode: '0001-Т(А), 0002-Т(Б)',
  status: 'todo',
  version: 1,
  updatedAt: '2027-01-12T10:00:00Z',
});
test('Порожні фільтри означають GET; текстові коди, кирилиця і символи не губляться', () => {
  assert.deepEqual(toSearchFilter(emptyFilters()), {});
  assert.deepEqual(
    toSearchFilter({
      ...emptyFilters(),
      q: ' 0001-Т(А) ',
      year: '2027',
      indicatorId: 'PA-01',
      status: 'done',
    }),
    { q: '0001-Т(А)', year: 2027, indicatorId: 'PA-01', status: 'done' },
  );
  assert.deepEqual(toSearchFilter({ ...emptyFilters(), year: '0000', q: '   ' }), {});
});
test('Перетягування: одна картка в одній колонці, незмінний порядок, відкат', () => {
  const a = row('a'),
    b = row('b');
  assert.deepEqual(boardRows([a, b], 'todo', { a: 'done' }, {}), [b]);
  assert.deepEqual(boardRows([a, b], 'done', { a: 'done' }, {}), [a]);
  assert.deepEqual(boardRows([a, b], 'todo', {}, {}), [a, b]);
});
test('Підтверджений статус не втрачається через старішу відповідь опитування', () => {
  const a = row('a');
  const saved = { id: 'a', status: 'done' as const, version: 2, updatedAt: '2027-01-12T11:00:00Z' };
  assert.equal(withConfirmedStatus(a, saved).status, 'done');
  assert.equal(boardRows([a], 'done', {}, { a: saved }).length, 1);
  const newer = { ...a, status: 'inProgress' as const, version: 3 };
  assert.equal(withConfirmedStatus(newer, saved), newer);
  assert.equal(withConfirmedStatus(a, { ...saved, id: 'b' }), a);
});
