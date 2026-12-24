BEGIN;

CREATE TABLE "WorkOrderAcceptance" (
    "workOrderId" TEXT NOT NULL,
    "notes" TEXT NOT NULL DEFAULT '',
    "signerName" TEXT,
    "signatureData" TEXT,
    "signedAt" TIMESTAMP(3),
    "signedByUserId" TEXT,
    "statement" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "WorkOrderAcceptance_pkey" PRIMARY KEY ("workOrderId"),
    CONSTRAINT "WorkOrderAcceptance_signature_consistent" CHECK (
      ("signedAt" IS NULL AND "signerName" IS NULL AND "signatureData" IS NULL AND "signedByUserId" IS NULL AND "statement" IS NULL)
      OR ("signedAt" IS NOT NULL AND "signerName" IS NOT NULL AND "signatureData" IS NOT NULL AND "signedByUserId" IS NOT NULL AND "statement" IS NOT NULL)
    )
);

CREATE TABLE "WorkOrderPhoto" (
    "id" TEXT NOT NULL,
    "workOrderId" TEXT NOT NULL,
    "phase" TEXT NOT NULL,
    "imageData" TEXT NOT NULL,
    "createdByUserId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "WorkOrderPhoto_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "WorkOrderPhoto_phase_check" CHECK ("phase" IN ('BEFORE','AFTER'))
);

CREATE INDEX "WorkOrderPhoto_workOrderId_phase_idx" ON "WorkOrderPhoto"("workOrderId", "phase");
ALTER TABLE "WorkOrderAcceptance" ADD CONSTRAINT "WorkOrderAcceptance_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkOrderPhoto" ADD CONSTRAINT "WorkOrderPhoto_workOrderId_fkey" FOREIGN KEY ("workOrderId") REFERENCES "WorkOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
