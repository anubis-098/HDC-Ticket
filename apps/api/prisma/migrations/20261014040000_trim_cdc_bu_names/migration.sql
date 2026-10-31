UPDATE "business_units" bu
SET name = CASE bu.code
  WHEN '920' THEN 'Fresh Food'
  WHEN '890' THEN 'Dry Food'
  WHEN '995' THEN 'Support'
END
FROM "sites" s
WHERE bu.site_id = s.id
  AND s.name = 'CDC'
  AND bu.code IN ('920', '890', '995');
