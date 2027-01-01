-- Keep absent information distinct from a measured zero. Leave existing values untouched.
ALTER TABLE "Vehicle"
  ALTER COLUMN "mileage" DROP NOT NULL,
  ALTER COLUMN "year" DROP NOT NULL,
  ALTER COLUMN "tuvDate" DROP NOT NULL;
ALTER TABLE "PortalRequest"
  ALTER COLUMN "mileage" DROP DEFAULT,
  ALTER COLUMN "mileage" DROP NOT NULL;
