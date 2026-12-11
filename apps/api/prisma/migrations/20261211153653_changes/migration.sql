-- CreateEnum
CREATE TYPE "ChangeRisk" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL');

-- CreateEnum
CREATE TYPE "ChangeStatus" AS ENUM ('PLANNED', 'AWAITING_APPROVAL', 'APPROVED', 'EXECUTED', 'CANCELED');

-- CreateTable
CREATE TABLE "changes" (
    "id" UUID NOT NULL,
    "number" SERIAL NOT NULL,
    "client_id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "approver_id" UUID,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT NOT NULL,
    "risk" "ChangeRisk" NOT NULL,
    "status" "ChangeStatus" NOT NULL DEFAULT 'PLANNED',
    "approval_required" BOOLEAN NOT NULL DEFAULT false,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "approved_at" TIMESTAMPTZ(3),
    "approval_token_hash" TEXT,
    "approval_token_expires_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "changes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "change_tickets" (
    "change_id" UUID NOT NULL,
    "ticket_id" UUID NOT NULL,

    CONSTRAINT "change_tickets_pkey" PRIMARY KEY ("change_id","ticket_id")
);

-- CreateTable
CREATE TABLE "change_events" (
    "id" UUID NOT NULL,
    "change_id" UUID NOT NULL,
    "author_id" UUID,
    "action" VARCHAR(40) NOT NULL,
    "body" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "change_events_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "changes_number_key" ON "changes"("number");

-- CreateIndex
CREATE UNIQUE INDEX "changes_approval_token_hash_key" ON "changes"("approval_token_hash");

-- CreateIndex
CREATE INDEX "changes_client_id_idx" ON "changes"("client_id");

-- CreateIndex
CREATE INDEX "changes_status_starts_at_idx" ON "changes"("status", "starts_at");

-- CreateIndex
CREATE INDEX "change_tickets_ticket_id_idx" ON "change_tickets"("ticket_id");

-- CreateIndex
CREATE INDEX "change_events_change_id_created_at_idx" ON "change_events"("change_id", "created_at");

-- AddForeignKey
ALTER TABLE "changes" ADD CONSTRAINT "changes_client_id_fkey" FOREIGN KEY ("client_id") REFERENCES "clients"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "changes" ADD CONSTRAINT "changes_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "changes" ADD CONSTRAINT "changes_approver_id_fkey" FOREIGN KEY ("approver_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "change_tickets" ADD CONSTRAINT "change_tickets_change_id_fkey" FOREIGN KEY ("change_id") REFERENCES "changes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "change_tickets" ADD CONSTRAINT "change_tickets_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "change_events" ADD CONSTRAINT "change_events_change_id_fkey" FOREIGN KEY ("change_id") REFERENCES "changes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "change_events" ADD CONSTRAINT "change_events_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
