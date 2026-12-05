-- DRAFT ONLY: add the status before the ordered cancellation RPC migration.
ALTER TYPE public.booking_status ADD VALUE IF NOT EXISTS 'cancelled' AFTER 'rejected';
