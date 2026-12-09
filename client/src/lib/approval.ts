import type { Provider } from "./types";

/** "48 hours" reads better as "2 days"; 36 stays "36 hours". */
export function hoursText(hours: number) {
  if (hours >= 24 && hours % 24 === 0) {
    const days = hours / 24;
    return `${days} day${days === 1 ? "" : "s"}`;
  }
  return `${hours} hour${hours === 1 ? "" : "s"}`;
}

/** What a member is told on a provider's page about which bookings need approval. Empty when none do. */
export function approvalNote(p: Pick<Provider, "name" | "approvalMode" | "shortNoticeHours">): string {
  const first = p.name.split(" ")[0];
  switch (p.approvalMode) {
    case "all":
      return `${first} approves each booking first. The time is held for you while they decide.`;
    case "new_customers":
      return `${first} approves first-time customers. After a job together, you book instantly.`;
    case "short_notice":
      return `Bookings less than ${hoursText(p.shortNoticeHours ?? 48)} away need ${first}’s approval. Further ahead, they are confirmed at once.`;
    default:
      return "";
  }
}

/** The provider's own one-line summary of their rule. */
export function approvalSummary(p: Pick<Provider, "approvalMode" | "shortNoticeHours">): string {
  switch (p.approvalMode) {
    case "all":
      return "You approve every booking";
    case "new_customers":
      return "You approve first-time customers";
    case "short_notice":
      return `You approve bookings less than ${hoursText(p.shortNoticeHours ?? 48)} away`;
    default:
      return "Booked instantly";
  }
}
