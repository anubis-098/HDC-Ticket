DO $$
DECLARE
  hdc_site UUID;
  operation_bu UUID;
  support_bu UUID := '7e8f9a01-2345-4678-89ab-cdef01234567';
BEGIN
  SELECT id INTO hdc_site FROM "sites" WHERE name = 'HDC';
  SELECT id INTO operation_bu FROM "business_units" WHERE site_id = hdc_site AND code = '894';

  IF hdc_site IS NULL OR operation_bu IS NULL THEN
    RETURN;
  END IF;

  UPDATE "business_units"
  SET name = 'Operation'
  WHERE id = operation_bu;

  INSERT INTO "business_units" (id, site_id, code, name, sort_order, updated_at)
  SELECT support_bu, hdc_site, '894-SUPPORT', 'Support', 1, CURRENT_TIMESTAMP
  WHERE NOT EXISTS (
    SELECT 1 FROM "business_units" WHERE site_id = hdc_site AND code = '894-SUPPORT'
  );

  SELECT id INTO support_bu FROM "business_units" WHERE site_id = hdc_site AND code = '894-SUPPORT';

  UPDATE "departments"
  SET name = regexp_replace(name, '^Operation / ', '')
  WHERE business_unit_id = operation_bu AND name LIKE 'Operation / %';

  UPDATE "departments"
  SET business_unit_id = support_bu,
      name = regexp_replace(name, '^Support / ', ''),
      sort_order = CASE regexp_replace(name, '^Support / ', '')
        WHEN 'Warehouse Admin' THEN 0
        WHEN 'Security' THEN 1
        WHEN 'SHE' THEN 2
        WHEN 'IT Support' THEN 3
        ELSE sort_order
      END
  WHERE business_unit_id = operation_bu AND name LIKE 'Support / %';

  UPDATE "departments"
  SET is_active = false
  WHERE business_unit_id = operation_bu AND name IN ('Operation', 'Support');
END $$;
