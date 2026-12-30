-- Adds an optional applicant-declared business type to joining requests.
-- Nullable-safe default keeps existing rows and the idempotency/dedup behaviour unchanged;
-- a blank value serialises identically to a request submitted before this column existed.
ALTER TABLE joining_requests ADD COLUMN business_type TEXT NOT NULL DEFAULT '';
