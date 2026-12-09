const mongoose = require('mongoose');

// 'pending' is a request waiting for the provider to accept or decline. It holds the slot, like 'upcoming'.
const BOOKING_STATUSES = ['pending', 'upcoming', 'completed', 'canceled'];
// The statuses that occupy a slot. Completed and canceled ones do not.
const HOLDING_STATUSES = ['pending', 'upcoming'];

const BookingSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    serviceProviderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ServiceProvider',
      required: true,
    },
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
    },
    // Snapshot of the service at booking time. Providers can rename, reprice,
    // or delete a service later; a booking is a historical record and must
    // not change underneath the member.
    // Defaults (not `required`) so bookings written before these fields
    // existed can still be loaded and cancelled without a validation error.
    serviceName: { type: String, default: 'Service' },
    price: { type: Number, default: 0, min: 0 },
    // Normalised to midnight UTC, so one calendar day == one key.
    date: { type: Date, required: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    status: {
      type: String,
      enum: BOOKING_STATUSES,
      default: 'upcoming',
    },
    timeSpent: { type: Number, min: 0 },
    // Where this booking used to be, oldest first. Kept so nothing is lost when someone moves it.
    reschedules: {
      type: [{ date: Date, startTime: String, endTime: String, at: Date, _id: false }],
      default: [],
    },
    // Recorded when a booking is canceled, so cancellations can be understood later.
    // 'system' is a request that nobody answered in time.
    canceledBy: { type: String, enum: ['member', 'provider', 'system'] },
    canceledAt: { type: Date },
    canceledHoursBefore: { type: Number },
    // True when the provider turned down a request. A decline is an answer, not a cancellation, so it
    // is left out of the provider's cancellation record.
    declined: { type: Boolean },
    // Set once the reminder has gone out. Cleared by a reschedule so a new reminder is sent.
    reminderSentAt: { type: Date },
  },
  // Indexes are created by `ensureSlotIndex` below, in an order that survives an older database. Letting
  // Mongoose create them on load would collide with the old slot index before it has been replaced.
  { timestamps: true, autoIndex: false }
);

// The double-booking guard. Two concurrent requests for the same slot
// cannot both win: the second write fails with a duplicate-key error,
// which the error handler turns into a 409. Only 'pending' and 'upcoming'
// bookings occupy a slot, so canceling or declining frees it again.
const SLOT_INDEX = { serviceProviderId: 1, date: 1, startTime: 1 };
const SLOT_INDEX_OPTIONS = {
  name: 'serviceProviderId_1_date_1_startTime_1',
  unique: true,
  partialFilterExpression: { status: { $in: HOLDING_STATUSES } },
};
BookingSchema.index(SLOT_INDEX, SLOT_INDEX_OPTIONS);

BookingSchema.index({ user: 1, date: -1 });
BookingSchema.index({ serviceProviderId: 1, date: -1 });

const Booking = mongoose.model('Booking', BookingSchema);

/**
 * Databases created before pending requests have this index covering 'upcoming' only. MongoDB will not
 * change an index's filter in place, so replace it. Safe to run on every start: it does nothing when the
 * index is already right. Existing data needs no change, because every upcoming booking is still covered.
 */
Booking.ensureSlotIndex = async function ensureSlotIndex() {
  const collection = Booking.collection;
  const existing = (await collection.indexes().catch(() => [])).find((i) => i.name === SLOT_INDEX_OPTIONS.name);
  const wanted = JSON.stringify(SLOT_INDEX_OPTIONS.partialFilterExpression);
  if (existing && JSON.stringify(existing.partialFilterExpression) !== wanted) {
    await collection.dropIndex(SLOT_INDEX_OPTIONS.name);
  }
  await Booking.createIndexes();
};

module.exports = Booking;
module.exports.BOOKING_STATUSES = BOOKING_STATUSES;
module.exports.HOLDING_STATUSES = HOLDING_STATUSES;
