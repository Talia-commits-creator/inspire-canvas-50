import { Link } from "@tanstack/react-router";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { Booking, BookingStatus } from "@/lib/booking";
import type { Collaboration } from "@/lib/collaboration";
import { BOOKING_STATUS_LABELS } from "@/lib/booking";

const STATUS_VARIANT: Record<BookingStatus, "success" | "gold" | "muted"> = {
  pending: "gold",
  accepted: "success",
  rejected: "muted",
  cancelled: "muted",
};

export function BookingCard({
  booking,
  mode,
  busy,
  cancelBusy,
  onDecision,
  onCancelRequest,
  onStartCollaboration,
  collaboration,
  collaborationLookupStatus,
}: {
  booking: Booking;
  mode: "requester" | "creator";
  busy?: boolean;
  cancelBusy?: boolean;
  onDecision?: (status: "accepted" | "rejected") => void;
  onCancelRequest?: () => void;
  onStartCollaboration?: () => void;
  collaboration: Collaboration | null;
  collaborationLookupStatus: "loading" | "error" | "ready";
}) {
  return (
    <li className="creative-card rounded-2xl border border-border bg-card p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted-foreground">
            {mode === "creator" ? "Incoming request" : "Your request"}
          </p>
          <h2 className="mt-2 font-display text-lg font-semibold">
            {booking.service?.title ?? "Creator service"}
          </h2>
        </div>
        <Badge variant={STATUS_VARIANT[booking.status]}>
          {BOOKING_STATUS_LABELS[booking.status]}
        </Badge>
      </div>

      <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
        {booking.message}
      </p>
      <p className="mt-4 text-xs text-muted-foreground">
        Requested {new Date(booking.created_at).toLocaleDateString()}
      </p>

      <div
        className="mt-4 flex items-center gap-2"
        aria-label={`Request status: ${BOOKING_STATUS_LABELS[booking.status]}`}
      >
        {(["pending", "accepted"] as const).map((stage, index) => {
          const reached =
            booking.status === "accepted" || (booking.status === "pending" && index === 0);
          return (
            <span
              key={stage}
              className={`h-1.5 flex-1 rounded-full ${reached ? (stage === "accepted" ? "bg-success" : "bg-gold") : "bg-muted"}`}
            />
          );
        })}
        {booking.status === "rejected" || booking.status === "cancelled" ? (
          <span className="text-xs font-medium text-muted-foreground">
            {booking.status === "cancelled" ? "Request cancelled" : "Request closed"}
          </span>
        ) : null}
      </div>

      {mode === "requester" && booking.status === "pending" && onCancelRequest ? (
        <div className="mt-5 border-t border-border pt-4">
          <Button variant="outline" disabled={cancelBusy} onClick={onCancelRequest}>
            Cancel request
          </Button>
        </div>
      ) : null}

      {booking.status === "accepted" ? (
        <div className="mt-5 border-t border-border pt-4">
          {collaborationLookupStatus === "loading" ? (
            <Button variant="outline" disabled>
              Checking collaboration…
            </Button>
          ) : collaborationLookupStatus === "error" ? (
            <p className="text-sm text-destructive" role="status">
              Could not check for an existing collaboration.
            </p>
          ) : collaboration ? (
            <Link to="/settings/collaborations">
              <Button variant="outline">View collaboration</Button>
            </Link>
          ) : onStartCollaboration ? (
            <Button variant="outline" disabled={busy} onClick={onStartCollaboration}>
              Start collaboration
            </Button>
          ) : null}
        </div>
      ) : null}

      {mode === "creator" && booking.status === "pending" && onDecision ? (
        <div className="mt-5 flex flex-col gap-2 border-t border-border pt-4 sm:flex-row">
          <Button disabled={busy} onClick={() => onDecision("accepted")}>
            Accept request
          </Button>
          <Button variant="outline" disabled={busy} onClick={() => onDecision("rejected")}>
            Reject request
          </Button>
        </div>
      ) : null}
    </li>
  );
}
