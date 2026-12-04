CREATE TABLE "smtp_settings" (
    "id" INTEGER NOT NULL,
    "active" BOOLEAN NOT NULL,
    "host" VARCHAR(253) NOT NULL,
    "port" INTEGER NOT NULL,
    "sender" VARCHAR(254) NOT NULL,
    CONSTRAINT "smtp_settings_pkey" PRIMARY KEY ("id")
);
