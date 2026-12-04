ALTER TABLE "tickets"
  ADD COLUMN "unclaimed_mail_sent_at" TIMESTAMPTZ(3),
  ADD COLUMN "unclaimed_mail_next_at" TIMESTAMPTZ(3),
  ADD COLUMN "approved_mail_sent_at" TIMESTAMPTZ(3),
  ADD COLUMN "approved_mail_next_at" TIMESTAMPTZ(3);

CREATE INDEX "tickets_pending_approved_mail_idx"
  ON "tickets" ("approved_mail_next_at")
  WHERE "approved_mail_sent_at" IS NULL AND "approved_mail_next_at" IS NOT NULL;
