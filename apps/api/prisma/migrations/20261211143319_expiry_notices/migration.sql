-- CreateEnum
CREATE TYPE "ExpiryItemType" AS ENUM ('ASSET', 'LICENSE');

-- CreateEnum
CREATE TYPE "ExpiryMark" AS ENUM ('FIRST', 'FINAL');

-- CreateTable
CREATE TABLE "expiry_notices" (
    "id" UUID NOT NULL,
    "item_type" "ExpiryItemType" NOT NULL,
    "item_id" UUID NOT NULL,
    "mark" "ExpiryMark" NOT NULL,
    "expiry_date" DATE NOT NULL,
    "recipients" INTEGER NOT NULL,
    "sent_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "expiry_notices_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "expiry_notices_item_type_item_id_mark_expiry_date_key" ON "expiry_notices"("item_type", "item_id", "mark", "expiry_date");
