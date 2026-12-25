ALTER TABLE "RefreshSession"
ADD COLUMN "activeRole" "RoleType" NOT NULL DEFAULT 'CUSTOMER';

UPDATE "RefreshSession" AS session
SET "activeRole" = "User"."activeRole"
FROM "User"
WHERE "User"."id" = session."userId";

CREATE INDEX "RefreshSession_userId_activeRole_revokedAt_expiresAt_idx"
ON "RefreshSession"("userId", "activeRole", "revokedAt", "expiresAt");
