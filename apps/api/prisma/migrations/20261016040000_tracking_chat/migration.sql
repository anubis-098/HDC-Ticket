CREATE TABLE "ticket_guest_messages" (
  "id" UUID NOT NULL,
  "ticket_id" UUID NOT NULL,
  "request_id" UUID NOT NULL,
  "sender_name" VARCHAR(120) NOT NULL,
  "message" VARCHAR(1000) NOT NULL,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ticket_guest_messages_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ticket_guest_messages_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "ticket_guest_messages_request_id_key" ON "ticket_guest_messages"("request_id");
CREATE INDEX "ticket_guest_messages_ticket_id_created_at_idx" ON "ticket_guest_messages"("ticket_id", "created_at");
