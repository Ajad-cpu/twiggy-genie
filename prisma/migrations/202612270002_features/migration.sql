-- AlterTable
ALTER TABLE "GroupOrder" ADD COLUMN     "closedAt" TIMESTAMP(3),
ADD COLUMN     "expiresAt" TIMESTAMP(3),
ADD COLUMN     "inviteDigest" TEXT,
ADD COLUMN     "orderId" TEXT,
ADD COLUMN     "version" INTEGER NOT NULL DEFAULT 1;

-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "events" JSONB NOT NULL DEFAULT '[]';

-- AlterTable
ALTER TABLE "OrderConfirmation" ADD COLUMN     "groupId" TEXT,
ADD COLUMN     "groupVersion" INTEGER,
ADD COLUMN     "participantVersions" JSONB;

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "demo" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "displayName" TEXT NOT NULL DEFAULT 'Twiggy user';

-- AlterTable
ALTER TABLE "UserProfile" ADD COLUMN     "memoryEnabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "preferredCuisine" TEXT,
ADD COLUMN     "preferredSpice" INTEGER;

-- CreateTable
CREATE TABLE "GroupItem" (
    "id" TEXT NOT NULL,
    "groupId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "dishId" TEXT NOT NULL,
    "quantity" INTEGER NOT NULL,
    "shared" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GroupItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "McpCredential" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "digest" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),

    CONSTRAINT "McpCredential_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GroupItem_groupId_userId_dishId_shared_key" ON "GroupItem"("groupId", "userId", "dishId", "shared");

-- CreateIndex
CREATE UNIQUE INDEX "McpCredential_digest_key" ON "McpCredential"("digest");

-- CreateIndex
CREATE INDEX "McpCredential_userId_idx" ON "McpCredential"("userId");

-- CreateIndex
CREATE INDEX "GroupMember_userId_idx" ON "GroupMember"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "GroupOrder_inviteDigest_key" ON "GroupOrder"("inviteDigest");

-- AddForeignKey
ALTER TABLE "OrderConfirmation" ADD CONSTRAINT "OrderConfirmation_groupId_fkey" FOREIGN KEY ("groupId") REFERENCES "GroupOrder"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupItem" ADD CONSTRAINT "GroupItem_groupId_userId_fkey" FOREIGN KEY ("groupId", "userId") REFERENCES "GroupMember"("groupId", "userId") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GroupItem" ADD CONSTRAINT "GroupItem_dishId_fkey" FOREIGN KEY ("dishId") REFERENCES "Dish"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "McpCredential" ADD CONSTRAINT "McpCredential_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "GroupItem" ADD CONSTRAINT "valid_group_quantity" CHECK ("quantity" BETWEEN 1 AND 99);
ALTER TABLE "UserProfile" ADD CONSTRAINT "valid_preference_spice" CHECK ("preferredSpice" BETWEEN 0 AND 5);
ALTER TABLE "McpCredential" ADD CONSTRAINT "valid_scope" CHECK ("scope" IN ('read', 'order'));
