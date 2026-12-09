export type UserType = "Community Member" | "Service Provider";

export interface User {
  id: string;
  name: string;
  email: string;
  type: UserType;
}

export interface Service {
  _id: string;
  name: string;
  category: string;
  description?: string;
  price: number;
  durationMinutes?: number;
}

export interface Slot {
  start: string;
  end: string;
}

export type Weekday =
  | "monday"
  | "tuesday"
  | "wednesday"
  | "thursday"
  | "friday"
  | "saturday"
  | "sunday";

export interface DayAvailability {
  day: Weekday;
  slots: Slot[];
}

export interface Review {
  _id: string;
  customer?: { name?: string };
  comment: string;
  rating: number;
  createdAt: string;
}

export interface Provider {
  _id: string;
  userId: string;
  name: string;
  profilePicture?: string;
  bio?: string;
  experience?: number;
  services: Service[];
  availability?: DayAvailability[];
  rating?: number;
  reviews?: Review[];
  contactInfo?: { phone?: string; email?: string };
  location?: string;
  availableForEmergency?: boolean;
  /** Which bookings are requests the provider must accept. */
  approvalMode?: ApprovalMode;
  /** For "short_notice": bookings starting sooner than this many hours need approval. */
  shortNoticeHours?: number;
  /** GeoJSON point as [longitude, latitude], rounded to about 1 km. */
  geo?: { type: "Point"; coordinates: [number, number] };
  /** Only present on discovery results. */
  nextAvailable?: NextAvailable | null;
  distanceMeters?: number;
}

export interface NextAvailable {
  date: string; // YYYY-MM-DD
  start: string;
  end: string;
}

export type ApprovalMode = "off" | "all" | "new_customers" | "short_notice";

export type BookingStatus = "pending" | "upcoming" | "completed" | "canceled";

/** Populated references arrive as small objects, unpopulated ones as an id string. */
export interface Person {
  _id?: string;
  name?: string;
  email?: string;
  location?: string;
  /** On a booking's provider: the id the provider's public page uses. */
  userId?: string;
}

export interface Booking {
  _id: string;
  user?: Person | string;
  serviceProviderId?: Person | string;
  serviceId: string;
  serviceName?: string;
  price?: number;
  date: string;
  startTime: string;
  endTime: string;
  status: BookingStatus;
  /** Earlier times for this booking, oldest first. */
  reschedules?: { date: string; startTime: string; endTime: string; at: string }[];
  /** Members only: after this moment rescheduling is closed (cancelling is not). */
  rescheduleDeadline?: string;
  canceledBy?: "member" | "provider" | "system";
  canceledHoursBefore?: number;
  /** True when the provider turned down a request (not counted as a cancellation). */
  declined?: boolean;
}

export interface SlotsResponse {
  date: string;
  service: Service;
  slots: Slot[];
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface ProfileUpdate {
  name?: string;
  bio?: string;
  location?: string;
  experience?: number;
  availableForEmergency?: boolean;
  /** Which bookings are requests the provider must accept. */
  approvalMode?: ApprovalMode;
  /** For "short_notice": bookings starting sooner than this many hours need approval. */
  shortNoticeHours?: number;
  contactInfo?: { phone?: string; email?: string };
  /** null removes the saved location. */
  geo?: { lat: number; lng: number } | null;
}

export interface ServiceInput {
  name: string;
  category: string;
  description: string;
  price: number;
  durationMinutes: number;
}

export interface TimeOff {
  _id: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;
  startTime?: string;
  endTime?: string;
  /** Private: only the provider ever receives this. */
  note?: string;
}

export interface TimeOffConflict {
  _id: string;
  date: string;
  startTime: string;
  endTime: string;
  serviceName?: string;
  member: string;
}

export interface Stats {
  providers: number;
  categories: { name: string; providers: number; minPrice: number; avgPrice: number; maxPrice: number }[];
  openings: { date: string; slots: number; providers: number }[];
}

export type NotificationType =
  | "booking_created"
  | "booking_requested"
  | "booking_accepted"
  | "booking_declined"
  | "booking_expired"
  | "booking_canceled"
  | "booking_rescheduled"
  | "booking_completed"
  | "reminder";

export interface AppNotification {
  _id: string;
  type: NotificationType;
  title: string;
  body: string;
  link: string;
  readAt?: string;
  createdAt: string;
}

export interface NotificationsResponse {
  items: AppNotification[];
  unread: number;
}
