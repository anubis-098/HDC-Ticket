ALTER TABLE "ticket_guest_messages" ADD COLUMN "sender_id" UUID;
ALTER TABLE "ticket_guest_messages" ADD CONSTRAINT "ticket_guest_messages_sender_id_fkey"
  FOREIGN KEY ("sender_id") REFERENCES "it_users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "ticket_guest_messages_sender_id_ticket_id_idx" ON "ticket_guest_messages" ("sender_id", "ticket_id");
