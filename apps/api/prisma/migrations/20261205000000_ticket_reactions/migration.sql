ALTER TABLE "it_users" ADD COLUMN "profile_bio" VARCHAR(180);
CREATE TABLE "ticket_reactions" (
  "ticket_id" UUID NOT NULL,
  "user_id" UUID NOT NULL,
  "kind" VARCHAR(12) NOT NULL CHECK ("kind" IN ('LIKE', 'LOVE', 'HAHA', 'WOW', 'SAD', 'THANKS')),
  PRIMARY KEY ("ticket_id", "user_id"),
  FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE,
  FOREIGN KEY ("user_id") REFERENCES "it_users"("id") ON DELETE CASCADE
);
CREATE INDEX "ticket_reactions_user_id_idx" ON "ticket_reactions" ("user_id");
