-- Additive, nullable identification data; no existing record is changed.
ALTER TABLE "Vehicle" ADD COLUMN IF NOT EXISTS "hsn" TEXT,
ADD COLUMN IF NOT EXISTS "tsn" TEXT,
ADD COLUMN IF NOT EXISTS "typeVariant" TEXT,
ADD COLUMN IF NOT EXISTS "firstRegistration" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "powerKw" INTEGER,
ADD COLUMN IF NOT EXISTS "displacementCc" INTEGER;
