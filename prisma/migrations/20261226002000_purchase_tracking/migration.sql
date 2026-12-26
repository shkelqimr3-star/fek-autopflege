DO $$ BEGIN CREATE TYPE "PurchaseStatus" AS ENUM ('PLANNED','ORDERED','PARTIAL','RECEIVED','CANCELLED'); EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE TABLE IF NOT EXISTS "Supplier" ("id" TEXT PRIMARY KEY, "name" TEXT NOT NULL, "email" TEXT, "phone" TEXT, "notes" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE UNIQUE INDEX IF NOT EXISTS "Supplier_name_key" ON "Supplier" ("name");
CREATE TABLE IF NOT EXISTS "PurchaseOrder" ("id" TEXT PRIMARY KEY,"supplierId" TEXT NOT NULL REFERENCES "Supplier"("id") ON DELETE RESTRICT ON UPDATE CASCADE,"partId" TEXT NOT NULL REFERENCES "Part"("id") ON DELETE RESTRICT ON UPDATE CASCADE,"partName" TEXT NOT NULL,"partSku" TEXT NOT NULL,"quantity" INTEGER NOT NULL CHECK ("quantity">0),"unitCostCents" INTEGER NOT NULL CHECK ("unitCostCents">=0),"receivedQuantity" INTEGER NOT NULL DEFAULT 0 CHECK ("receivedQuantity">=0 AND "receivedQuantity"<="quantity"),"status" "PurchaseStatus" NOT NULL DEFAULT 'PLANNED',"expectedDate" TEXT,"notes" TEXT,"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,"updatedAt" TIMESTAMP(3) NOT NULL);
CREATE INDEX IF NOT EXISTS "PurchaseOrder_status_createdAt_idx" ON "PurchaseOrder"("status","createdAt");
CREATE INDEX IF NOT EXISTS "PurchaseOrder_partId_idx" ON "PurchaseOrder"("partId");
CREATE INDEX IF NOT EXISTS "PurchaseOrder_supplierId_idx" ON "PurchaseOrder"("supplierId");
CREATE TABLE IF NOT EXISTS "PurchaseReceipt" ("id" TEXT PRIMARY KEY,"purchaseOrderId" TEXT NOT NULL REFERENCES "PurchaseOrder"("id") ON DELETE RESTRICT ON UPDATE CASCADE,"quantity" INTEGER NOT NULL CHECK ("quantity">0),"createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP);
CREATE INDEX IF NOT EXISTS "PurchaseReceipt_purchaseOrderId_idx" ON "PurchaseReceipt"("purchaseOrderId");
