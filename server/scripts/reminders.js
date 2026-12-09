/**
 * Sends any reminders that are due and expires unanswered booking requests, then exits. Handy from cron or a scheduler when the web
 * process runs with REMINDERS=off:
 *
 *   npm run reminders
 */
require('../lib/config');
const mongoose = require('mongoose');
const config = require('../lib/config');
const { sendDueReminders } = require('../modules/notifications/reminders');
const { expireStaleRequests } = require('../modules/bookings/expiry');

(async () => {
  await mongoose.connect(config.MONGO_URI);
  const sent = await sendDueReminders();
  const expired = await expireStaleRequests();
  console.log(`Sent ${sent} reminder${sent === 1 ? '' : 's'}, expired ${expired} request${expired === 1 ? '' : 's'}`);
  await mongoose.connection.close();
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
