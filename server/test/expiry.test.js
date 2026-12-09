process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { requestExpiresAt } = require('../modules/bookings/expiry');
const { bookingStart } = require('../modules/bookings/slots');

const HOUR = 3600 * 1000;
const booking = (over = {}) => ({ date: new Date('2026-12-20T00:00:00Z'), startTime: '09:00', ...over });
const hoursBefore = (b, h) => new Date(bookingStart(b).getTime() - h * HOUR);
const sentAt = (b) => new Date(b.createdAt).getTime();

test('a request for a time days away waits the full number of hours', () => {
  const b = booking();
  b.createdAt = hoursBefore(b, 96);
  assert.equal(requestExpiresAt(b, 24, 4).getTime(), sentAt(b) + 24 * HOUR);
});

test('a request for a time under two days away waits the short-notice hours', () => {
  const b = booking();
  b.createdAt = hoursBefore(b, 30);
  assert.equal(requestExpiresAt(b, 24, 4).getTime(), sentAt(b) + 4 * HOUR);
});

test('exactly two days ahead is not short notice; just under is', () => {
  const far = booking();
  far.createdAt = hoursBefore(far, 48);
  assert.equal(requestExpiresAt(far, 24, 4).getTime(), sentAt(far) + 24 * HOUR);
  const near = booking();
  near.createdAt = hoursBefore(near, 47.9);
  assert.equal(requestExpiresAt(near, 24, 4).getTime(), sentAt(near) + 4 * HOUR);
});

test('a request never outlives the time it asks for', () => {
  const b = booking();
  b.createdAt = hoursBefore(b, 2);
  assert.equal(requestExpiresAt(b, 24, 4).getTime(), bookingStart(b).getTime());
});

test('both waits are settings', () => {
  const far = booking();
  far.createdAt = hoursBefore(far, 96);
  assert.equal(requestExpiresAt(far, 48, 4).getTime(), sentAt(far) + 48 * HOUR);
  const near = booking();
  near.createdAt = hoursBefore(near, 30);
  assert.equal(requestExpiresAt(near, 24, 1).getTime(), sentAt(near) + 1 * HOUR);
});

test('the short-notice wait is never longer than the general one', () => {
  const b = booking();
  b.createdAt = hoursBefore(b, 30);
  assert.equal(requestExpiresAt(b, 2, 4).getTime(), sentAt(b) + 2 * HOUR);
});
