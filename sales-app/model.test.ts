import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarEvent, checkVisit, matchClient, customers } from './model.ts';
test('Only on-duty, in-range demo visits pass', () => {
  for (const issue of ['mock', 'far', 'fast']) assert.ok(checkVisit(issue, true));
  assert.ok(checkVisit('ok', false));
  assert.equal(checkVisit('ok', true), '');
});
test('Duplicate review checks both phone and company', () => {
  assert.equal(matchClient(customers, { ...customers[0], name: 'Renamed' }), 0);
  assert.equal(matchClient(customers, { ...customers[0], name: '  KALPATARU PROJECTS  ', phone: '123' }), 0);
  assert.equal(matchClient(customers, { ...customers[0], name: 'New', phone: '123' }), -1);
});
test('Calendar export includes a 15-minute reminder and 30-minute appointment', () => {
  const event = calendarEvent(customers[0], 'Review, quote', '2026-12-25T10:30:00Z');
  assert.match(event, /DTEND:20261225T110000Z/);
  assert.ok(event.includes('Review\\, quote'));
  assert.ok(event.includes('TRIGGER:-PT15M'));
});
