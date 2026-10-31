CREATE TYPE "ItRole" AS ENUM ('SUPPORT', 'ADMIN');
CREATE TABLE "it_users" (
  "id" UUID NOT NULL,
  "username" VARCHAR(50) NOT NULL,
  "password_hash" VARCHAR(255) NOT NULL,
  "full_name" VARCHAR(120) NOT NULL,
  "role" "ItRole" NOT NULL DEFAULT 'SUPPORT',
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "it_users_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "it_users_username_key" ON "it_users"("username");
CREATE TABLE "it_sessions" (
  "id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "token_hash" VARCHAR(64) NOT NULL,
  "expires_at" TIMESTAMPTZ(3) NOT NULL,
  "revoked_at" TIMESTAMPTZ(3),
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "it_sessions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "it_sessions_token_hash_key" ON "it_sessions"("token_hash");
CREATE INDEX "it_sessions_user_id_expires_at_idx" ON "it_sessions"("user_id", "expires_at");
ALTER TABLE "it_sessions" ADD CONSTRAINT "it_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "it_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tickets" ALTER COLUMN "status" DROP DEFAULT;
CREATE TYPE "TicketStatus_next" AS ENUM ('NEW_TASK', 'IN_PROGRESS', 'PENDING', 'SUCCESS', 'CLOSED');
ALTER TABLE "tickets" ALTER COLUMN "status" TYPE "TicketStatus_next"
  USING (CASE "status"::text
    WHEN 'OPEN' THEN 'NEW_TASK'
    WHEN 'ASSIGNED' THEN 'NEW_TASK'
    WHEN 'RESOLVED' THEN 'SUCCESS'
    ELSE "status"::text
  END)::"TicketStatus_next";
DROP TYPE "TicketStatus";
ALTER TYPE "TicketStatus_next" RENAME TO "TicketStatus";
ALTER TABLE "tickets" ALTER COLUMN "status" SET DEFAULT 'NEW_TASK';
ALTER TABLE "tickets" ADD COLUMN "assignee_id" UUID;
ALTER TABLE "tickets" ADD COLUMN "pending_reason" VARCHAR(1000);
ALTER TABLE "tickets" ADD COLUMN "resolution" VARCHAR(5000);
ALTER TABLE "tickets" ADD COLUMN "resolved_at" TIMESTAMPTZ(3);
ALTER TABLE "tickets" ADD COLUMN "closed_at" TIMESTAMPTZ(3);
ALTER TABLE "tickets" ADD COLUMN "closed_by_id" UUID;
CREATE INDEX "tickets_assignee_id_status_created_at_idx" ON "tickets"("assignee_id", "status", "created_at");
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "it_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_closed_by_id_fkey" FOREIGN KEY ("closed_by_id") REFERENCES "it_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "ticket_events" ADD COLUMN "actor_user_id" UUID;
ALTER TABLE "ticket_events" ADD COLUMN "details" VARCHAR(5000);
ALTER TABLE "ticket_events" ADD CONSTRAINT "ticket_events_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "it_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
