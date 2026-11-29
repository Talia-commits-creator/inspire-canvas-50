import { createFileRoute, Link } from "@tanstack/react-router";
import { BookingCard } from "@/components/bookings/booking-card";
import { EmptyState } from "@/components/common/empty-state";
import { PageHeader } from "@/components/common/page-header";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { SiteLayout } from "@/components/layout/site-layout";
import { useCancelBooking, useMyBookings } from "@/hooks/use-bookings";
import { bookingErrorMessage, type Booking } from "@/lib/booking";
import { useCreateCollaborationFromBooking, useMyCollaborations } from "@/hooks/use-collaborations";
import type { Collaboration } from "@/lib/collaboration";
import { CollaborationStartForm } from "@/components/collaborations/collaboration-start-form";
import { collaborationErrorMessage } from "@/lib/collaboration";
import { useState } from "react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

export const Route = createFileRoute("/_authenticated/settings/bookings")({
  head: () => ({
    meta: [
      { title: "My booking requests — DAREY CREATIVES" },
      { name: "description", content: "Track your requests to creators on DAREY CREATIVES." },
    ],
  }),
  component: MyBookingsPage,
});

function MyBookingsPage() {
  const bookingsQuery = useMyBookings();
  const cancelBooking = useCancelBooking();
  const collaborationsQuery = useMyCollaborations();
  const createCollaboration = useCreateCollaborationFromBooking();
  const [selectedBooking, setSelectedBooking] = useState<Booking | null>(null);
  const [bookingToCancel, setBookingToCancel] = useState<Booking | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const bookings = bookingsQuery.data ?? [];
  const collaborationsByBooking = new Map<string, Collaboration>();
  for (const collaboration of collaborationsQuery.data ?? []) {
    if (collaboration.source_booking_id) {
      collaborationsByBooking.set(collaboration.source_booking_id, collaboration);
    }
  }
  const collaborationLookupStatus = collaborationsQuery.isError
    ? "error"
    : collaborationsQuery.isFetching
      ? "loading"
      : "ready";

  async function startCollaboration(values: { title: string; description: string }) {
    if (!selectedBooking) return;
    try {
      await createCollaboration.mutateAsync({
        bookingId: selectedBooking.id,
        title: values.title,
        description: values.description,
      });
      setSelectedBooking(null);
      toast.success("Collaboration started.");
    } catch (error) {
      setFormError(collaborationErrorMessage(error instanceof Error ? error.message : undefined));
    }
  }

  async function handleCancelBooking() {
    if (!bookingToCancel) return;
    try {
      await cancelBooking.mutateAsync(bookingToCancel.id);
      toast.success("Booking request cancelled.");
    } catch (error) {
      toast.error(bookingErrorMessage(error instanceof Error ? error.message : undefined));
    } finally {
      setBookingToCancel(null);
    }
  }

  return (
    <SiteLayout>
      <PageHeader
        eyebrow="Bookings"
        title="My booking requests"
        description="See the requests you have sent and their current status."
      />
      <div className="mx-auto w-full max-w-3xl px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        {collaborationsQuery.isError ? (
          <Alert variant="destructive">
            <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span>We couldn't check for existing collaborations.</span>
              <Button
                size="sm"
                variant="outline"
                onClick={() => void collaborationsQuery.refetch()}
              >
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        ) : null}
        {bookingsQuery.isLoading ? (
          <div className="space-y-4">
            <Skeleton className="h-48 w-full rounded-xl" />
            <Skeleton className="h-48 w-full rounded-xl" />
          </div>
        ) : bookingsQuery.isError ? (
          <Alert variant="destructive">
            <AlertDescription className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <span>We couldn't load your booking requests.</span>
              <Button size="sm" variant="outline" onClick={() => void bookingsQuery.refetch()}>
                Try again
              </Button>
            </AlertDescription>
          </Alert>
        ) : bookings.length === 0 ? (
          <EmptyState
            title="No current bookings"
            description="Browse creator profiles and request a service to get started. Your requests will appear here."
            action={
              <Link to="/creators">
                <Button>Browse creators</Button>
              </Link>
            }
          />
        ) : (
          <ul className="space-y-4">
            {bookings.map((booking) => (
              <BookingCard
                key={booking.id}
                booking={booking}
                mode="requester"
                busy={createCollaboration.isPending}
                cancelBusy={cancelBooking.isPending}
                collaboration={collaborationsByBooking.get(booking.id) ?? null}
                collaborationLookupStatus={collaborationLookupStatus}
                onCancelRequest={() => setBookingToCancel(booking)}
                onStartCollaboration={() => {
                  setFormError(null);
                  setSelectedBooking(booking);
                }}
              />
            ))}
          </ul>
        )}
      </div>
      <Dialog
        open={selectedBooking !== null}
        onOpenChange={(open) => !open && setSelectedBooking(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Start a collaboration</DialogTitle>
            <DialogDescription>
              Create a shared workspace for this accepted request.
            </DialogDescription>
          </DialogHeader>
          {selectedBooking ? (
            <CollaborationStartForm
              serviceTitle={selectedBooking.service?.title ?? "accepted service"}
              saving={createCollaboration.isPending}
              formError={formError}
              onCancel={() => setSelectedBooking(null)}
              onSubmit={(values) => void startCollaboration(values)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
      <AlertDialog
        open={bookingToCancel !== null}
        onOpenChange={(open) => {
          if (!open) setBookingToCancel(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Cancel this booking request?</AlertDialogTitle>
            <AlertDialogDescription>
              Only pending requests can be cancelled. This request will remain visible in your
              booking history.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={cancelBooking.isPending}>Keep request</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={() => void handleCancelBooking()}
              disabled={cancelBooking.isPending}
            >
              {cancelBooking.isPending ? "Cancelling…" : "Cancel request"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </SiteLayout>
  );
}
