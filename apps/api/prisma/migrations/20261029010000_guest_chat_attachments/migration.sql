ALTER TABLE "ticket_guest_messages"
ADD COLUMN "attachment_id" UUID;

CREATE UNIQUE INDEX "ticket_guest_messages_attachment_id_key"
ON "ticket_guest_messages"("attachment_id");

ALTER TABLE "ticket_guest_messages"
ADD CONSTRAINT "ticket_guest_messages_attachment_id_fkey"
FOREIGN KEY ("attachment_id") REFERENCES "ticket_attachments"("id")
ON DELETE SET NULL ON UPDATE CASCADE;
