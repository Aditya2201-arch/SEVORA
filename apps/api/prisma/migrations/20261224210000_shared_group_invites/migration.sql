ALTER TABLE "GroupOrder"
ALTER COLUMN "orderId" DROP NOT NULL;

ALTER TABLE "GroupOrder"
ADD COLUMN "kitchenId" TEXT,
ADD COLUMN "addressId" TEXT,
ADD COLUMN "joinedCount" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN "items" JSONB NOT NULL DEFAULT '[]',
ADD COLUMN "status" TEXT NOT NULL DEFAULT 'COLLECTING',
ADD COLUMN "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

UPDATE "GroupOrder" AS group_order
SET "kitchenId" = existing_order."kitchenId",
    "addressId" = existing_order."addressId",
    "status" = 'ORDERED'
FROM "Order" AS existing_order
WHERE group_order."orderId" = existing_order."id";

UPDATE "GroupOrder" AS group_order
SET "joinedCount" = 1 + (
  SELECT COUNT(*) FROM "GroupParticipant" AS participant
  WHERE participant."groupOrderId" = group_order."id"
);

ALTER TABLE "GroupOrder"
ALTER COLUMN "kitchenId" SET NOT NULL,
ALTER COLUMN "addressId" SET NOT NULL;

ALTER TABLE "GroupOrder"
ADD CONSTRAINT "GroupOrder_kitchenId_fkey"
FOREIGN KEY ("kitchenId") REFERENCES "Kitchen"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "GroupOrder"
ADD CONSTRAINT "GroupOrder_addressId_fkey"
FOREIGN KEY ("addressId") REFERENCES "Address"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "GroupParticipant"
ADD COLUMN "items" JSONB NOT NULL DEFAULT '[]';

CREATE UNIQUE INDEX "GroupParticipant_groupOrderId_userId_key"
ON "GroupParticipant"("groupOrderId", "userId");
