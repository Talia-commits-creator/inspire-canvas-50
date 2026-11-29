import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { useState } from "react";
import { Clock, Globe, MapPin } from "lucide-react";
import { toast } from "sonner";
import { SiteLayout } from "@/components/layout/site-layout";
import { PageHeader } from "@/components/common/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getPublicCreatorProfile } from "@/lib/creator.functions";
import { getPublicPortfolio } from "@/lib/portfolio.functions";
import { getPublicServices } from "@/lib/service.functions";
import type { PublicPortfolioItem } from "@/lib/portfolio";
import { formatServicePrice, formatTurnaround, type PublicServiceItem } from "@/lib/service";

import { PortfolioShowcase } from "@/components/portfolio/portfolio-showcase";
import { BookingRequestForm } from "@/components/bookings/booking-request-form";
import { initialsFrom } from "@/lib/profile";
import { useAuth } from "@/hooks/use-auth";
import { useProfile } from "@/hooks/use-profile";
import { useCreateBooking } from "@/hooks/use-bookings";
import { bookingErrorMessage } from "@/lib/booking";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

import {
  AVAILABILITY_LABELS,
  EXPERIENCE_LABELS,
  LINK_PLATFORMS,
  creatorDisplayName,
  type CreatorAvailability,
  type LinkPlatform,
  type PublicCreatorProfile,
} from "@/lib/creator";

const AVAILABILITY_VARIANT: Record<CreatorAvailability, "success" | "gold" | "muted"> = {
  available: "success",
  limited: "gold",
  unavailable: "muted",
};

export const Route = createFileRoute("/creators/$username")({
  loader: async ({ params }) => {
    const profile = (await getPublicCreatorProfile({
      data: { username: params.username },
    })) as PublicCreatorProfile | null;
    if (!profile) throw notFound();
    const portfolio = await getPublicPortfolio({ data: { username: params.username } });
    const services = await getPublicServices({ data: { username: params.username } });
    return { profile, portfolio, services };
  },

  head: ({ loaderData }) => {
    if (!loaderData) {
      return {
        meta: [
          { title: "Creator not found — DAREY CREATIVES" },
          { name: "robots", content: "noindex" },
        ],
      };
    }
    const { profile } = loaderData;
    const name = creatorDisplayName(
      profile.creator.creator_name,
      profile.display_name,
      profile.username,
    );
    const description = profile.creator.headline;
    return {
      meta: [
        { title: `${name} — Creator on DAREY CREATIVES` },
        { name: "description", content: description },
        { property: "og:title", content: `${name} on DAREY CREATIVES` },
        { property: "og:description", content: description },
        { property: "og:type", content: "profile" },
        { name: "twitter:card", content: "summary" },
      ],
    };
  },
  errorComponent: () => (
    <SiteLayout>
      <PageHeader
        eyebrow="Creator"
        title="Something went wrong"
        description="We couldn't load this creator profile."
      />
    </SiteLayout>
  ),
  notFoundComponent: () => (
    <SiteLayout>
      <PageHeader
        eyebrow="Creator"
        title="Creator profile not available"
        description="This creator profile doesn't exist, or the creator has kept it private."
        actions={
          <Link to="/creators">
            <Button variant="outline">Browse creators</Button>
          </Link>
        }
      />
    </SiteLayout>
  ),
  component: PublicCreatorPage,
});

function PublicCreatorPage() {
  const { profile, portfolio, services } = Route.useLoaderData() as {
    profile: PublicCreatorProfile;
    portfolio: PublicPortfolioItem[];
    services: PublicServiceItem[];
  };

  const creator = profile.creator;
  const { user } = useAuth();
  const profileQuery = useProfile();
  const createBooking = useCreateBooking();
  const [bookingService, setBookingService] = useState<PublicServiceItem | null>(null);
  const [bookingError, setBookingError] = useState<string | null>(null);
  const name = creatorDisplayName(creator.creator_name, profile.display_name, profile.username);
  const location = creator.location ?? profile.profile_location;
  const website = creator.website ?? profile.profile_website;
  const links = LINK_PLATFORMS.map((platform) => ({
    label: platform.label,
    href: creator.links?.[platform.key as LinkPlatform],
  })).filter((link) => Boolean(link.href)) as { label: string; href: string }[];
  const isOwner = Boolean(user && profileQuery.data?.username === profile.username);
  const creatorUnavailable = creator.availability === "unavailable";
  const canRequest = Boolean(user && profileQuery.data && !isOwner && !creatorUnavailable);

  async function submitBooking(message: string) {
    if (!bookingService) return;
    if (!canRequest) {
      setBookingError(
        creatorUnavailable
          ? "This creator is currently unavailable."
          : "You can't request this service right now.",
      );
      return;
    }
    setBookingError(null);
    try {
      await createBooking.mutateAsync({ serviceId: bookingService.id, message });
      setBookingService(null);
      toast.success("Booking request sent.");
    } catch (error) {
      setBookingError(bookingErrorMessage(error instanceof Error ? error.message : undefined));
    }
  }

  return (
    <SiteLayout>
      <PageHeader eyebrow="Creator" title={name} description={creator.headline} />

      <div className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6 sm:py-12 lg:px-8">
        <Card className="overflow-hidden border-primary/15 shadow-[var(--shadow-soft)]">
          <div
            aria-hidden
            className="h-28 bg-[radial-gradient(ellipse_at_78%_20%,color-mix(in_oklab,var(--color-coral)_42%,transparent),transparent_30%),linear-gradient(120deg,var(--surface-warm),var(--surface-teal))] sm:h-36"
          />
          <CardContent className="space-y-6 pt-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
              <div className="-mt-16 h-24 w-24 shrink-0 overflow-hidden rounded-2xl border-4 border-card bg-secondary shadow-sm sm:-mt-20 sm:h-28 sm:w-28">
                {profile.avatar_url ? (
                  <img
                    src={profile.avatar_url}
                    alt={`${name} profile photo`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="grid h-full w-full place-items-center font-display text-2xl font-semibold text-muted-foreground">
                    {initialsFrom(profile.display_name, profile.username)}
                  </div>
                )}
              </div>

              <div className="min-w-0 space-y-2">
                <p className="font-display text-2xl font-semibold tracking-tight">{name}</p>
                <Link
                  to="/profile/$username"
                  params={{ username: profile.username }}
                  className="block text-sm text-muted-foreground underline underline-offset-4 hover:text-foreground"
                >
                  @{profile.username}
                </Link>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Badge variant={AVAILABILITY_VARIANT[creator.availability]}>
                    {AVAILABILITY_LABELS[creator.availability]}
                  </Badge>
                  <Badge variant="secondary">{EXPERIENCE_LABELS[creator.experience_level]}</Badge>
                  {creator.years_experience !== null ? (
                    <Badge variant="outline">{creator.years_experience} years</Badge>
                  ) : null}
                </div>
                <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1 text-sm text-muted-foreground">
                  {location ? (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="size-4" aria-hidden />
                      {location}
                    </span>
                  ) : null}
                  {website ? (
                    <a
                      className="inline-flex items-center gap-1.5 underline underline-offset-4 hover:text-foreground"
                      href={website}
                      target="_blank"
                      rel="noopener noreferrer nofollow"
                    >
                      <Globe className="size-4" aria-hidden />
                      {website.replace(/^https?:\/\//, "")}
                    </a>
                  ) : null}
                </div>
              </div>
            </div>

            {creator.primary_category || creator.categories.length > 0 ? (
              <div className="space-y-2">
                <h2 className="text-sm font-medium">Disciplines</h2>
                <div className="flex flex-wrap gap-2">
                  {creator.primary_category ? <Badge>{creator.primary_category.name}</Badge> : null}
                  {creator.categories.map((category) => (
                    <Badge key={category.slug} variant="secondary">
                      {category.name}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}

            {creator.about ? (
              <div className="space-y-2">
                <h2 className="text-sm font-medium">About</h2>
                <p className="whitespace-pre-line text-sm leading-relaxed text-muted-foreground">
                  {creator.about}
                </p>
              </div>
            ) : null}

            {creator.skills.length > 0 ? (
              <div className="space-y-2">
                <h2 className="text-sm font-medium">Skills</h2>
                <div className="flex flex-wrap gap-2">
                  {creator.skills.map((skill) => (
                    <Badge key={skill.slug} variant="outline">
                      {skill.name}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}

            {links.length > 0 ? (
              <div className="space-y-2">
                <h2 className="text-sm font-medium">Elsewhere</h2>
                <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
                  {links.map((link) => (
                    <li key={link.label}>
                      <a
                        className="underline underline-offset-4 hover:text-foreground"
                        href={link.href}
                        target="_blank"
                        rel="noopener noreferrer nofollow"
                      >
                        {link.label}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card className="border-border/80">
          <CardHeader>
            <CardTitle className="font-display text-xl">Portfolio</CardTitle>
          </CardHeader>
          <CardContent>
            <PortfolioShowcase items={portfolio} creatorName={name} />
          </CardContent>
        </Card>

        {services && services.length > 0 ? (
          <Card>
            <CardHeader>
              <CardTitle className="font-display text-xl">Services</CardTitle>
            </CardHeader>
            <CardContent>
              {creatorUnavailable ? (
                <p className="mb-4 text-sm text-muted-foreground" role="status">
                  This creator is currently unavailable. You can still browse their services.
                </p>
              ) : null}
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {services.map((service) => {
                  const turnaroundText = formatTurnaround(service.turnaround_days);
                  const priceText = formatServicePrice(
                    service.pricing_type,
                    service.price,
                    service.currency,
                  );
                  return (
                    <div
                      key={service.id}
                      className="creative-card flex flex-col justify-between rounded-2xl border border-border bg-card p-5"
                    >
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center gap-2">
                          {service.category ? (
                            <Badge variant="secondary">{service.category.name}</Badge>
                          ) : null}
                          {turnaroundText ? (
                            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                              <Clock className="size-3.5" aria-hidden />
                              {turnaroundText}
                            </span>
                          ) : null}
                        </div>
                        <div className="space-y-1">
                          <h3 className="font-display text-base font-semibold leading-snug">
                            {service.title}
                          </h3>
                          {service.description ? (
                            <p className="whitespace-pre-line text-sm text-muted-foreground line-clamp-3">
                              {service.description}
                            </p>
                          ) : null}
                        </div>
                      </div>
                      <div className="mt-4 flex items-center justify-between border-t border-border pt-3">
                        <span className="font-display text-lg font-semibold text-foreground">
                          {priceText}
                        </span>
                        {canRequest ? (
                          <Button size="sm" onClick={() => setBookingService(service)}>
                            Request service
                          </Button>
                        ) : !creatorUnavailable && !user ? (
                          <Link to="/login" search={{ redirect: `/creators/${profile.username}` }}>
                            <Button size="sm" variant="outline">
                              Log in to request
                            </Button>
                          </Link>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>
        ) : null}
      </div>
      <Dialog
        open={bookingService !== null}
        onOpenChange={(open) => {
          if (!open && !createBooking.isPending) {
            setBookingService(null);
            setBookingError(null);
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Request this service</DialogTitle>
            <DialogDescription>
              The creator will review your request and update its status.
            </DialogDescription>
          </DialogHeader>
          {bookingService && creatorUnavailable ? (
            <p className="text-sm text-muted-foreground" role="status">
              This creator is currently unavailable.
            </p>
          ) : bookingService ? (
            <BookingRequestForm
              serviceTitle={bookingService.title}
              saving={createBooking.isPending}
              formError={bookingError}
              onCancel={() => setBookingService(null)}
              onSubmit={(message) => void submitBooking(message)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </SiteLayout>
  );
}
