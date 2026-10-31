CREATE TABLE "employees" (
  "employee_id" VARCHAR(8) NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "phone" VARCHAR(40) NOT NULL,
  "email" VARCHAR(254),
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "employees_pkey" PRIMARY KEY ("employee_id"),
  CONSTRAINT "employees_id_format" CHECK ("employee_id" ~ '^[A-Z0-9]{8}$')
);
ALTER TABLE "tickets" ADD COLUMN "employee_id" VARCHAR(8);
CREATE INDEX "tickets_employee_id_idx" ON "tickets"("employee_id");
ALTER TABLE "tickets" ADD CONSTRAINT "tickets_employee_id_fkey" FOREIGN KEY ("employee_id") REFERENCES "employees"("employee_id") ON DELETE RESTRICT ON UPDATE CASCADE;
