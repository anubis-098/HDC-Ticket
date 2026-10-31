CREATE TABLE "it_chat_messages" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "message" VARCHAR(1000) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "it_chat_messages_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "it_chat_messages_created_at_idx" ON "it_chat_messages"("created_at");

ALTER TABLE "it_chat_messages" ADD CONSTRAINT "it_chat_messages_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "it_users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
