-- Add optional catalogue identifiers; existing inventory remains unchanged.
ALTER TABLE "Part"
  ADD COLUMN IF NOT EXISTS "ean" TEXT,
  ADD COLUMN IF NOT EXISTS "oeNumber" TEXT,
  ADD COLUMN IF NOT EXISTS "manufacturerNumber" TEXT,
  ADD COLUMN IF NOT EXISTS "manufacturer" TEXT;
