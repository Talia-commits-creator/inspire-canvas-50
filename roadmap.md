# Final repair and launch readiness
- [x] Verify retained administrator, eight deleted test accounts, and orphan avatar cleanup.
- [x] Repair missing creator-save and booking-cancellation RPCs; enforce booking availability and collaboration organization ownership.
- [ ] Repair collaboration invitation authorization and public-profile visibility safely.
- [ ] Verify and repair private media display, storage limits, and admin access.
- [ ] Exercise core authenticated journeys and security checks.
- [ ] Verify preview health and report production/deployment limitations.

# Selected security repairs
- [x] Enforce database ownership and public visibility before signing creator avatars and organization logos.
- [x] Add and run regression tests for foreign-owner paths and one-hour expiry.
- [x] Update only the two selected security findings.

# Critical security repair and launch readiness
- [ ] Enforce three public services, six portfolio items, and free-tier featured restrictions atomically.
- [ ] Require creator-approved pending bookings and owner/admin-only collaboration invitations.
- [ ] Replace public signed media links with access-checked delivery for avatars, portfolio files, and logos.
- [ ] Add direct API/RPC regression tests and verify legitimate owner/public journeys.
- [ ] Add the supplied Privacy Notice and Terms of Use wording, footer links, and registration acknowledgement (waiting for wording).
- [ ] Run typecheck, production build, and relevant tests; report preview versus production status without deploying.
