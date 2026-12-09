process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { requestExpiresAt } = require('../modules/bookings/expiry');
const { bookingStart } = require('../modules/bookings/slots');

const HOUR = 3600 * 1000;
const booking = (over = {}) => ({ date: new Date('2026-12-20T00:00:00Z'), startTime: '09:00', ...over });
const hoursBefore = (b, h) => new Date(bookingStart(b).getTime() - h * HOUR);

test('a request sent days ahead lapses after the set number of hours', () => {
  const b = booking();
  b.createdAt = hoursBefore(b, 96);
  assert.equal(requestExpiresAt(b, 24).getTime(), new Date(b.createdAt).getTime() + 24 * HOUR);
});

test('a request for a time that arrives sooner lapses when that time starts', () => {
  const b = booking();
  b.createdAt = hoursBefore(b, 5);
  assert.equal(requestExpiresAt(b, 24).getTime(), bookingStart(b).getTime());
});

test('the number of hours is configurable', () => {
  const b = booking();
  b.createdAt = hoursBefore(b, 96);
  assert.equal(requestExpiresAt(b, 48).getTime(), new Date(b.createdAt).getTime() + 48 * HOUR);
});
