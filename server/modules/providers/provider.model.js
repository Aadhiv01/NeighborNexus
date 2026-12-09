const mongoose = require('mongoose');

const AvailabilitySchema = new mongoose.Schema(
  {
    day: {
      type: String,
      required: true,
      lowercase: true,
      enum: [
        'sunday',
        'monday',
        'tuesday',
        'wednesday',
        'thursday',
        'friday',
        'saturday',
      ],
    },
    slots: {
      type: [{ start: String, end: String }],
      default: [],
    },
  },
  { _id: false }
);

// Days or hours the provider has blocked, for a holiday, a sick day or anything else. Dates are plain
// calendar days (YYYY-MM-DD, inclusive). With no times it blocks the whole day or run of days.
const TimeOffSchema = new mongoose.Schema({
    startDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    endDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    startTime: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    endTime: { type: String, match: /^([01]\d|2[0-3]):[0-5]\d$/ },
    note: { type: String, default: '', maxlength: 200 }, // private, only the provider sees it
});

const ReviewSchema = new mongoose.Schema(
  {
    customer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    comment: { type: String, required: true, maxlength: 2000 },
    rating: { type: Number, required: true, min: 1, max: 5 },
  },
  { timestamps: true }
);

const ServiceSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  category: { type: String, required: true, trim: true },
  description: { type: String, default: '', maxlength: 2000 },
  price: { type: Number, required: true, min: 0 },
  durationMinutes: { type: Number, default: 60, min: 15 },
});

// GeoJSON Point as [longitude, latitude]. Optional: providers without one are
// simply left out of "near me" results. `default: undefined` matters because an
// empty coordinates array makes the 2dsphere index reject the document.
const PointSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['Point'], required: true },
    coordinates: {
      type: [Number],
      required: true,
      validate: {
        validator: (c) =>
          c.length === 2 && c[0] >= -180 && c[0] <= 180 && c[1] >= -90 && c[1] <= 90,
        message: 'coordinates must be [longitude, latitude]',
      },
    },
  },
  { _id: false }
);

const ServiceProviderSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    name: { type: String, required: true, trim: true },
    profilePicture: {
      type: String,
      default:
        'https://cdn1.iconfinder.com/data/icons/avatars-1-5/136/87-512.png',
    },
    bio: { type: String, default: '', maxlength: 2000 },
    experience: { type: Number, default: 0, min: 0 },
    services: { type: [ServiceSchema], default: [] },
    availability: { type: [AvailabilitySchema], default: [] },
    timeOff: { type: [TimeOffSchema], default: [] },
    rating: { type: Number, default: 0, min: 0, max: 5 },
    reviews: { type: [ReviewSchema], default: [] },
    socialLinks: {
      facebook: String,
      twitter: String,
      linkedin: String,
    },
    contactInfo: {
      phone: String,
      email: String,
    },
    location: { type: String, trim: true },
    geo: { type: PointSchema, default: undefined },
    availableForEmergency: { type: Boolean, default: false },
    // Which bookings are requests the provider accepts or declines (see bookings/approval.js). A request
    // holds its slot meanwhile. Hours only matter for 'short_notice'.
    approvalMode: { type: String, enum: ['off', 'all', 'new_customers', 'short_notice'], default: 'off' },
    shortNoticeHours: { type: Number, default: 48, min: 1, max: 720 },
  },
  { timestamps: true }
);

// Recompute a provider's average rating from its reviews.
ServiceProviderSchema.methods.recalculateRating = function recalculateRating() {
  if (!this.reviews.length) {
    this.rating = 0;
    return this.rating;
  }
  const total = this.reviews.reduce((sum, r) => sum + r.rating, 0);
  this.rating = Math.round((total / this.reviews.length) * 10) / 10;
  return this.rating;
};

ServiceProviderSchema.index({ location: 1 });
ServiceProviderSchema.index({ geo: '2dsphere' });
ServiceProviderSchema.index({ 'services.category': 1 });

module.exports = mongoose.model(
  'ServiceProvider',
  ServiceProviderSchema,
  'serviceprovider'
);
