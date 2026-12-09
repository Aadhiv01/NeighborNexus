const Booking = require('./booking.model');
const { bookingStart } = require('./slots');

const HOUR = 3600 * 1000;

/**
 * How a provider decides which bookings need their approval:
 *  - off: none, every booking is confirmed at once.
 *  - all: every booking is a request.
 *  - new_customers: only a member who has not yet completed a job with this provider.
 *  - short_notice: only a booking that starts within `shortNoticeHours` of now.
 */
const APPROVAL_MODES = ['off', 'all', 'new_customers', 'short_notice'];

/** The rule itself, with no database. `hasCompletedBefore` matters only for new_customers. */
function needsApproval({ mode = 'off', shortNoticeHours = 48, start, now = new Date(), hasCompletedBefore = false }) {
  switch (mode) {
    case 'all':
      return true;
    case 'new_customers':
      return !hasCompletedBefore;
    case 'short_notice':
      return start.getTime() - now.getTime() < shortNoticeHours * HOUR;
    default:
      return false;
  }
}

/** Applies the rule to a real booking about to be made. */
async function approvalFor(provider, { userId, date, startTime, now = new Date() }) {
  const mode = provider.approvalMode || 'off';
  const hasCompletedBefore =
    mode === 'new_customers'
      ? Boolean(await Booking.exists({ user: userId, serviceProviderId: provider._id, status: 'completed' }))
      : false;
  return needsApproval({
    mode,
    shortNoticeHours: provider.shortNoticeHours,
    start: bookingStart({ date, startTime }),
    now,
    hasCompletedBefore,
  });
}

module.exports = { APPROVAL_MODES, needsApproval, approvalFor };
