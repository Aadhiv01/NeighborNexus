process.env.JWT_SECRET ||= 'test-secret';
const test = require('node:test');
const assert = require('node:assert/strict');
const { needsApproval } = require('../modules/bookings/approval');

const HOUR = 3600 * 1000;
const now = new Date('2026-12-10T12:00:00Z');
const in_ = (h) => new Date(now.getTime() + h * HOUR);

test('off: nothing needs approval', () => {
  assert.equal(needsApproval({ mode: 'off', start: in_(1), now }), false);
  assert.equal(needsApproval({ start: in_(1), now }), false, 'no mode at all means off');
});

test('all: everything needs approval', () => {
  assert.equal(needsApproval({ mode: 'all', start: in_(500), now, hasCompletedBefore: true }), true);
});

test('new_customers: only people with no completed job with this provider', () => {
  assert.equal(needsApproval({ mode: 'new_customers', start: in_(100), now, hasCompletedBefore: false }), true);
  assert.equal(needsApproval({ mode: 'new_customers', start: in_(1), now, hasCompletedBefore: true }), false);
});

test('short_notice: only bookings that start inside the window', () => {
  assert.equal(needsApproval({ mode: 'short_notice', shortNoticeHours: 48, start: in_(47), now }), true);
  assert.equal(needsApproval({ mode: 'short_notice', shortNoticeHours: 48, start: in_(49), now }), false);
});

test('short_notice: exactly at the window is not short notice', () => {
  assert.equal(needsApproval({ mode: 'short_notice', shortNoticeHours: 48, start: in_(48), now }), false);
});

test('short_notice: the window defaults to 48 hours and can be changed', () => {
  assert.equal(needsApproval({ mode: 'short_notice', start: in_(47), now }), true);
  assert.equal(needsApproval({ mode: 'short_notice', shortNoticeHours: 6, start: in_(47), now }), false);
});

test('an unknown mode is treated as off, so a bad value never blocks bookings', () => {
  assert.equal(needsApproval({ mode: 'surprise', start: in_(1), now }), false);
});
