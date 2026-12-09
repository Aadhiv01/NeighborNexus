/**
 * Integration check for request expiry against a real database. It creates its own bookings, runs
 * the job with a pinned clock, asserts, and cleans up after itself.
 *
 *   npm run check:expiry        (needs `npm run seed` data and a database)
 */
const config = require('../lib/config');
const mongoose = require('mongoose');
const User = require('../modules/users/user.model');
const ServiceProvider = require('../modules/providers/provider.model');
const Booking = require('../modules/bookings/booking.model');
const Notification = require('../modules/notifications/notification.model');
const { expireStaleRequests } = require('../modules/bookings/expiry');

let passed = 0;
let failed = 0;
const check = (name, ok, detail = '') => {
  if (ok) { passed += 1; console.log(`  ok   ${name}`); }
  else { failed += 1; console.error(`  FAIL ${name}${detail ? ` - ${detail}` : ''}`); }
};
const HOUR = 3600 * 1000;

(async () => {
  await mongoose.connect(config.MONGO_URI);
  const member = await User.findOne({ email: 'alex@example.com' });
  const provider = await ServiceProvider.findOne({ name: 'Maya Chen' });
  if (!member || !provider) throw new Error('Run `npm run seed` first.');

  // Bookings 8 days out, so they cannot collide with anything seeded.
  const start = new Date();
  start.setDate(start.getDate() + 8);
  const date = new Date(Date.UTC(start.getFullYear(), start.getMonth(), start.getDate()));
  const at = (h) => new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate(), h, 0);
  const make = (startTime, endTime, createdAt, status = 'pending') =>
    Booking.create({
      user: member._id, serviceProviderId: provider._id, serviceId: provider.services[0]._id,
      serviceName: 'Expiry check', price: 1, date, startTime, endTime, createdAt, status,
    });

  // Only these bookings should ever be touched, so other pending requests in the database
  // (a real dev database may have some) are expired only if they are genuinely stale.
  const made = [];
  try {
    const sent = new Date(at(6).getTime() - 5 * 24 * HOUR); // sent five days before the 06:00 time it asks for
    const b = await make('06:00', '07:00', sent);
    made.push(b);

    const justBefore = await expireStaleRequests({ now: new Date(sent.getTime() + 24 * HOUR - 60000) });
    check('a request is kept until the 24 hours are up', (await Booking.findById(b._id).lean()).status === 'pending', `expired ${justBefore}`);

    const now = new Date(sent.getTime() + 24 * HOUR);
    await expireStaleRequests({ now });
    const stored = await Booking.findById(b._id).lean();
    check('it lapses at 24 hours', stored.status === 'canceled' && stored.canceledBy === 'system', JSON.stringify(stored));
    check('the lapse is not recorded as anyone\'s cancellation or decline', !stored.declined);
    const notes = await Notification.find({ booking: b._id, type: 'booking_expired' }).lean();
    check('the member and the provider are both told', notes.length === 2 && new Set(notes.map((n) => String(n.user))).size === 2, `${notes.length} notes`);
    const freed = await make('06:00', '07:00', now, 'upcoming').catch((e) => e);
    if (freed._id) made.push(freed);
    check('its time is free again', Boolean(freed._id), freed.message);

    const again = await expireStaleRequests({ now });
    check('running again changes nothing', (await Notification.countDocuments({ booking: b._id, type: 'booking_expired' })) === 2 && again === 0, `expired ${again}`);

    // Short notice: a request for a time under two days away waits only 4 hours.
    const soonSent = new Date(at(8).getTime() - 30 * HOUR);
    const soon = await make('08:00', '09:00', soonSent);
    made.push(soon);
    await expireStaleRequests({ now: new Date(soonSent.getTime() + 4 * HOUR - 60000) });
    check('a short-notice request is kept for 4 hours', (await Booking.findById(soon._id).lean()).status === 'pending');
    await expireStaleRequests({ now: new Date(soonSent.getTime() + 4 * HOUR) });
    check('and lapses at 4 hours', (await Booking.findById(soon._id).lean()).status === 'canceled');

    // A request sent just before its time lapses when that time starts, not 4 hours later.
    const late = await make('09:00', '10:00', new Date(at(9).getTime() - 2 * HOUR));
    made.push(late);
    await expireStaleRequests({ now: new Date(at(9).getTime() - 60000) });
    check('a request is kept until its own start time', (await Booking.findById(late._id).lean()).status === 'pending');
    await expireStaleRequests({ now: at(9) });
    check('it lapses when its start time arrives', (await Booking.findById(late._id).lean()).status === 'canceled');

    // Racing jobs: exactly one may expire a request and send the updates.
    const racing = await make('10:00', '11:00', new Date(at(10).getTime() - 5 * 24 * HOUR));
    made.push(racing);
    const race = await Promise.all([1, 2, 3].map(() => expireStaleRequests({ now: new Date(at(10).getTime() - 4 * 24 * HOUR + 1 * HOUR) })));
    check('concurrent jobs expire it exactly once',
      (await Notification.countDocuments({ booking: racing._id, type: 'booking_expired' })) === 2, `${race.join(',')}`);

    // Answered and confirmed bookings are never touched.
    const upcoming = await make('12:00', '13:00', new Date(at(12).getTime() - 5 * 24 * HOUR), 'upcoming');
    made.push(upcoming);
    await expireStaleRequests({ now: new Date(at(12).getTime() + 48 * HOUR) });
    check('an accepted booking is never expired', (await Booking.findById(upcoming._id).lean()).status === 'upcoming');

    // The number of hours is a setting.
    const shortSent = new Date(at(14).getTime() - 5 * 24 * HOUR);
    const short = await make('14:00', '15:00', shortSent);
    made.push(short);
    await expireStaleRequests({ now: new Date(shortSent.getTime() + 3 * HOUR), hours: 2 });
    check('the general limit can be shorter', (await Booking.findById(short._id).lean()).status === 'canceled');
  } finally {
    const ids = made.map((m) => m._id);
    await Notification.deleteMany({ booking: { $in: ids } });
    await Booking.deleteMany({ _id: { $in: ids } });
    await mongoose.connection.close();
  }

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
})().catch((err) => { console.error(err); process.exit(1); });
