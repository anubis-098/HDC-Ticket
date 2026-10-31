CREATE TABLE "ticket_guest_reads" (
  "message_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "read_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ticket_guest_reads_pkey" PRIMARY KEY ("message_id", "user_id"),
  CONSTRAINT "ticket_guest_reads_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "ticket_guest_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "ticket_guest_reads_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "it_users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
