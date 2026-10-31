CREATE TABLE "sites" (
  "id" UUID NOT NULL,
  "name" VARCHAR(100) NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "sites_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "business_units" (
  "id" UUID NOT NULL,
  "site_id" UUID NOT NULL,
  "code" VARCHAR(20) NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "business_units_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "departments" (
  "id" UUID NOT NULL,
  "business_unit_id" UUID NOT NULL,
  "name" VARCHAR(150) NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "sort_order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL,
  CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "sites_name_key" ON "sites"("name");
CREATE UNIQUE INDEX "business_units_site_id_code_key" ON "business_units"("site_id", "code");
CREATE INDEX "business_units_site_id_is_active_sort_order_idx" ON "business_units"("site_id", "is_active", "sort_order");
CREATE UNIQUE INDEX "departments_business_unit_id_name_key" ON "departments"("business_unit_id", "name");
CREATE INDEX "departments_business_unit_id_is_active_sort_order_idx" ON "departments"("business_unit_id", "is_active", "sort_order");
ALTER TABLE "business_units" ADD CONSTRAINT "business_units_site_id_fkey" FOREIGN KEY ("site_id") REFERENCES "sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "departments" ADD CONSTRAINT "departments_business_unit_id_fkey" FOREIGN KEY ("business_unit_id") REFERENCES "business_units"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
