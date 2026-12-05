CREATE TABLE "ticket_mail_settings" (
  "id" INTEGER PRIMARY KEY,
  "unclaimed_enabled" BOOLEAN NOT NULL DEFAULT TRUE,
  "unclaimed_minutes" INTEGER NOT NULL DEFAULT 10 CHECK ("unclaimed_minutes" BETWEEN 1 AND 10080),
  "approval_enabled" BOOLEAN NOT NULL DEFAULT TRUE,
  "approval_minutes" INTEGER NOT NULL DEFAULT 0 CHECK ("approval_minutes" BETWEEN 0 AND 10080),
  "approved_enabled" BOOLEAN NOT NULL DEFAULT TRUE,
  "approved_minutes" INTEGER NOT NULL DEFAULT 0 CHECK ("approved_minutes" BETWEEN 0 AND 10080)
);

ALTER TABLE "tickets"
  ADD COLUMN "approval_request_mail_sent_at" TIMESTAMPTZ(3),
  ADD COLUMN "approval_request_mail_next_at" TIMESTAMPTZ(3);

-- Older requests already used the immediate-send path.
UPDATE "tickets" SET "approval_request_mail_sent_at" = "created_at" WHERE "approver_email" IS NOT NULL;
