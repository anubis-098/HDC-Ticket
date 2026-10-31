CREATE TYPE "TicketStatus" AS ENUM ('OPEN', 'ASSIGNED', 'IN_PROGRESS', 'PENDING', 'RESOLVED', 'CLOSED');
CREATE TYPE "TicketPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');
CREATE TABLE "categories" (
  "id" UUID NOT NULL,
  "key" VARCHAR(40) NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "categories_key_key" ON "categories"("key");
CREATE TABLE "ticket_counters" (
  "year" INTEGER NOT NULL,
  "value" INTEGER NOT NULL,
  CONSTRAINT "ticket_counters_pkey" PRIMARY KEY ("year")
);
CREATE TABLE "tickets" (
  "id" UUID NOT NULL,
  "ticket_number" VARCHAR(30) NOT NULL,
  "idempotency_key" UUID NOT NULL,
  "request_hash" VARCHAR(64) NOT NULL,
  "requester_name" VARCHAR(120) NOT NULL,
  "requester_phone" VARCHAR(40) NOT NULL,
  "requester_email" VARCHAR(254),
  "department_id" UUID NOT NULL,
  "category_id" UUID NOT NULL,
  "title" VARCHAR(160) NOT NULL,
  "description" VARCHAR(5000) NOT NULL,
  "location" VARCHAR(200),
  "status" "TicketStatus" NOT NULL DEFAULT 'OPEN',
  "priority" "TicketPriority" NOT NULL DEFAULT 'MEDIUM',
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "tickets_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "tickets_ticket_number_key" ON "tickets"("ticket_number");
CREATE UNIQUE INDEX "tickets_idempotency_key_key" ON "tickets"("idempotency_key");
CREATE INDEX "tickets_department_id_created_at_idx" ON "tickets"("department_id", "created_at");
CREATE INDEX "tickets_category_id_idx" ON "tickets"("category_id");
CREATE INDEX "tickets_status_created_at_idx" ON "tickets"("status", "created_at");
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_department_id_fkey" FOREIGN KEY ("department_id") REFERENCES "departments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE TABLE "ticket_events" (
  "id" UUID NOT NULL,
  "ticket_id" UUID NOT NULL,
  "event_type" VARCHAR(50) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ticket_events_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "ticket_events_ticket_id_created_at_idx" ON "ticket_events"("ticket_id", "created_at");
ALTER TABLE "ticket_events" ADD CONSTRAINT "ticket_events_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
