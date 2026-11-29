-- Data fix, no schema change.
--
-- Active energy from the "Sync to Ember" Shortcut arrives in kilojoules on an
-- Australian phone. The first real sync was read before the conversion to
-- kcal existed, so those days were saved about 4.2 times too high
-- (2,017 "kcal" on a 4,725-step day instead of 482).
--
-- Rows saved by that old reading are recognisable: the Shortcut's last receipt
-- has no "_parser" version on it. Once the Shortcut syncs again under the
-- current rules the receipt gains one, and this does nothing.
UPDATE "WearableMetric" m
SET "value" = round((m."value" / 4.184)::numeric, 2)::double precision
WHERE m."metric" = 'activeKcal'
  AND m."provider" = 'apple_health'
  AND m."source" = 'api'
  AND EXISTS (SELECT 1 FROM "WearableRawImport" r WHERE r."fileName" = 'Sync to Ember (core)')
  -- The Health Auto Export app saves under the same provider and already sends kcal: leave those alone.
  AND NOT EXISTS (SELECT 1 FROM "WearableRawImport" r WHERE r."fileName" = 'Health Auto Export')
  AND NOT EXISTS (
    SELECT 1 FROM "WearableRawImport" r
    WHERE r."fileName" = 'Sync to Ember (core)' AND jsonb_exists(r."payload"::jsonb, '_parser')
  );
