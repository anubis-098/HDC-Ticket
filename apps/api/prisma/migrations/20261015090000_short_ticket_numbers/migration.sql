-- Preserve all previously issued references; seed the global sequence above
-- previous annual usage and any short references imported into this database.
INSERT INTO ticket_counters (year, value)
SELECT 0, GREATEST(
  COALESCE((SELECT SUM(value) FROM ticket_counters WHERE year <> 0), 0),
  COALESCE((SELECT MAX(SUBSTRING(ticket_number FROM 5)::bigint)
            FROM tickets WHERE ticket_number ~ '^CJL-[0-9]{1,9}$'), 0)
)::integer
ON CONFLICT (year) DO UPDATE SET value = GREATEST(ticket_counters.value, EXCLUDED.value);
