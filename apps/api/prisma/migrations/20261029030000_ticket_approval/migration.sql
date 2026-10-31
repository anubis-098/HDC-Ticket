ALTER TYPE "ItRole" ADD VALUE 'MANAGER';
ALTER TABLE "categories" ADD COLUMN "approver_id" UUID;
ALTER TABLE "tickets" ADD COLUMN "approval_status" VARCHAR(30) NOT NULL DEFAULT 'NOT_REQUIRED',
ADD COLUMN "approver_id" UUID,
ADD COLUMN "approver_email" VARCHAR(254),
ADD COLUMN "approval_method" VARCHAR(20);
CREATE INDEX "tickets_approver_status_idx" ON "tickets" ("approver_id", "approval_status");
