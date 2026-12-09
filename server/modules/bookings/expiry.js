const config = require('../../lib/config');
const logger = require('../../lib/logger');
const Booking = require('./booking.model');
const { bookingStart, cancelInfo } = require('./slots');
const { notifyBooking } = require('../notifications/notify');
const live = require('../../lib/live');

const HOUR = 3600 * 1000;

/**
 * When a pending request lapses: a set number of hours after it was sent, or when the booked time
 * itself arrives, whichever is first. Accepting a request after its time has started would be
 * pointless, so it never outlives its start.
 */
function requestExpiresAt(b, hours = config.REQUEST_EXPIRY_HOURS) {
  return new Date(Math.min(new Date(b.createdAt).getTime() + hours * HOUR, bookingStart(b).getTime()));
}

/**
 * Cancels every pending request that has lapsed, frees its time, and tells both sides. Safe to run
 * from many instances at once: each request is claimed with one atomic update, so only one caller
 * can win and notify.
 */
async function expireStaleRequests({ now = new Date(), hours = config.REQUEST_EXPIRY_HOURS } = {}) {
  const pending = await Booking.find({ status: 'pending' }).lean();
  let expired = 0;
  for (const b of pending) {
    if (requestExpiresAt(b, hours) > now) continue;

    const claimed = await Booking.findOneAndUpdate(
      { _id: b._id, status: 'pending' },
      { $set: cancelInfo(b, 'system', now) },
      { new: true }
    ).lean();
    if (!claimed) continue; // someone else got there first, or it was just answered

    live.publish(claimed.serviceProviderId, {});
    await notifyBooking(claimed, 'expired');
    expired += 1;
  }
  if (expired) logger.info({ expired }, 'requests expired');
  return expired;
}

module.exports = { requestExpiresAt, expireStaleRequests };
