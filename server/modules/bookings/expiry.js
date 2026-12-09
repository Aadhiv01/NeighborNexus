const config = require('../../lib/config');
const logger = require('../../lib/logger');
const Booking = require('./booking.model');
const { bookingStart, cancelInfo } = require('./slots');
const { notifyBooking } = require('../notifications/notify');
const live = require('../../lib/live');

const HOUR = 3600 * 1000;

// A request sent less than this long before its time counts as short notice and waits less.
const SHORT_NOTICE_LEAD_HOURS = 48;

/**
 * When a pending request lapses: a set number of hours after it was sent, or when the booked time
 * itself arrives, whichever is first. Accepting a request after its time has started would be
 * pointless, so it never outlives its start. A request for a time under two days away waits only
 * `shortNoticeHours`, because someone booking at short notice has usually moved on within hours.
 */
function requestExpiresAt(
  b,
  hours = config.REQUEST_EXPIRY_HOURS,
  shortNoticeHours = config.REQUEST_EXPIRY_SHORT_NOTICE_HOURS
) {
  const sent = new Date(b.createdAt).getTime();
  const start = bookingStart(b).getTime();
  const isShortNotice = start - sent < SHORT_NOTICE_LEAD_HOURS * HOUR;
  const wait = isShortNotice ? Math.min(hours, shortNoticeHours) : hours;
  return new Date(Math.min(sent + wait * HOUR, start));
}

/**
 * Cancels every pending request that has lapsed, frees its time, and tells both sides. Safe to run
 * from many instances at once: each request is claimed with one atomic update, so only one caller
 * can win and notify.
 */
async function expireStaleRequests({
  now = new Date(),
  hours = config.REQUEST_EXPIRY_HOURS,
  shortNoticeHours = config.REQUEST_EXPIRY_SHORT_NOTICE_HOURS,
} = {}) {
  const pending = await Booking.find({ status: 'pending' }).lean();
  let expired = 0;
  for (const b of pending) {
    if (requestExpiresAt(b, hours, shortNoticeHours) > now) continue;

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

module.exports = { requestExpiresAt, expireStaleRequests, SHORT_NOTICE_LEAD_HOURS };
