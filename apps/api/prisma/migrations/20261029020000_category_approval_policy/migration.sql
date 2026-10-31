ALTER TABLE "categories"
ADD COLUMN "approval_policy" VARCHAR(20) NOT NULL DEFAULT 'INHERIT',
ADD COLUMN "approval_method" VARCHAR(20) NOT NULL DEFAULT 'EITHER',
ADD COLUMN "approval_instructions" VARCHAR(1000) NOT NULL DEFAULT '';

ALTER TABLE "categories" ADD CONSTRAINT "categories_approval_policy_check"
CHECK ("approval_policy" IN ('INHERIT', 'REQUIRED', 'NONE'));
ALTER TABLE "categories" ADD CONSTRAINT "categories_approval_method_check"
CHECK ("approval_method" IN ('SYSTEM', 'EVIDENCE', 'EITHER'));
