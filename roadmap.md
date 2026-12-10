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
